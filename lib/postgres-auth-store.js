const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Pool } = require('pg');
const {
  AuthStoreError,
  INVITATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  SESSION_TTL_MS,
  hashPassword,
  hashToken,
  normalizeEmail,
  normalizeUsername,
  publicUser,
  validatePassword,
  verifyPassword,
} = require('./auth-store');

class PostgresAuthStore {
  constructor(connectionString = process.env.DATABASE_URL) {
    if (typeof connectionString !== 'string' || !connectionString.trim()) {
      throw new Error('DATABASE_URL is required for PostgreSQL storage');
    }
    this.provider = 'postgres';
    this.pool = new Pool({
      connectionString,
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    this.pool.on('error', (error) => {
      process.stderr.write(`${JSON.stringify({
        timestamp: new Date().toISOString(),
        level: 'error',
        event: 'database_pool_error',
        error: error.name,
      })}\n`);
    });
  }

  async migrate() {
    const migrationsPath = path.join(__dirname, '..', 'supabase', 'migrations');
    const migrations = fs.readdirSync(migrationsPath)
      .filter((name) => /^\d+_.+\.sql$/.test(name))
      .sort();
    const client = await this.pool.connect();
    try {
      await client.query('SELECT pg_advisory_lock(73014219)');
      await client.query(`
        CREATE TABLE IF NOT EXISTS public.schema_migrations (
          version text PRIMARY KEY,
          applied_at timestamptz NOT NULL DEFAULT now()
        )
      `);
      for (const migration of migrations) {
        const applied = await client.query(
          'SELECT 1 FROM public.schema_migrations WHERE version = $1',
          [migration]
        );
        if (applied.rowCount) continue;

        await client.query('BEGIN');
        try {
          await client.query(fs.readFileSync(path.join(migrationsPath, migration), 'utf8'));
          await client.query(
            'INSERT INTO public.schema_migrations (version) VALUES ($1)',
            [migration]
          );
          await client.query('COMMIT');
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        }
      }
    } finally {
      try {
        await client.query('SELECT pg_advisory_unlock(73014219)');
      } finally {
        client.release();
      }
    }
  }

  async isReady() {
    await this.pool.query('SELECT 1 FROM public.users, public.messages LIMIT 0');
    return true;
  }

  async createUser({ email: emailValue, username: usernameValue, password: passwordValue, invitationToken }) {
    const email = normalizeEmail(emailValue);
    const username = normalizeUsername(usernameValue);
    const password = validatePassword(passwordValue);
    const passwordHash = await hashPassword(password);
    const user = {
      id: crypto.randomUUID(),
      email,
      username,
      role: 'user',
      status: 'active',
      createdAt: new Date().toISOString(),
    };
    const client = await this.pool.connect();
    let invitation = null;
    try {
      await client.query('BEGIN');
      if (invitationToken) {
        invitation = await this.getInvitationByToken(invitationToken, client, true);
        if (!invitation || Number(invitation.expires_at) <= Date.now()) {
          throw new AuthStoreError('INVALID_INVITATION');
        }
        if (invitation.invitee_email !== email) {
          throw new AuthStoreError('INVITATION_EMAIL_MISMATCH');
        }
        if (invitation.invitee_id) throw new AuthStoreError('INVITATION_ALREADY_CLAIMED');
      }

      await client.query(`
        INSERT INTO users (id, email, username, password_hash, created_at, role, status)
        VALUES ($1, $2, $3, $4, $5, 'user', 'active')
      `, [user.id, user.email, user.username, passwordHash, user.createdAt]);

      if (invitation) {
        const result = await client.query(`
          UPDATE contact_invitations
          SET invitee_id = $1, status = 'accepted'
          WHERE id = $2 AND status = 'pending' AND expires_at > $3
        `, [user.id, invitation.id, Date.now()]);
        if (result.rowCount !== 1) throw new AuthStoreError('INVALID_INVITATION');
        await this.insertContactPair(invitation.inviter_id, user.id, Date.now(), client);
      }
      await client.query('COMMIT');
      return {
        user: publicUser(user),
        acceptedInviteFrom: invitation ? invitation.inviter_id : null,
      };
    } catch (error) {
      await client.query('ROLLBACK');
      if (error.code === '23505' && error.constraint === 'users_email_key') {
        throw new AuthStoreError('EMAIL_EXISTS');
      }
      throw error;
    } finally {
      client.release();
    }
  }

  async verifyCredentials(emailValue, passwordValue) {
    const email = normalizeEmail(emailValue);
    if (typeof passwordValue !== 'string' || passwordValue.length > 128) {
      await verifyPassword(String(passwordValue || ''), 'invalid');
      return null;
    }
    const result = await this.pool.query(`
      SELECT id, email, username, password_hash, role, status
      FROM users
      WHERE email = $1
    `, [email]);
    const row = result.rows[0];
    if (!row || row.status !== 'active') {
      await verifyPassword(passwordValue, 'invalid');
      return null;
    }
    return await verifyPassword(passwordValue, row.password_hash) ? publicUser(row) : null;
  }

  async createPasswordResetToken(emailValue) {
    const email = normalizeEmail(emailValue);
    const token = crypto.randomBytes(32).toString('base64url');
    const createdAt = Date.now();
    const expiresAt = createdAt + PASSWORD_RESET_TTL_MS;
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const userResult = await client.query(`
        SELECT id
        FROM users
        WHERE email = $1 AND status = 'active'
        FOR UPDATE
      `, [email]);
      const user = userResult.rows[0];
      if (!user) {
        await client.query('COMMIT');
        return null;
      }

      await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [user.id]);
      await client.query('DELETE FROM password_reset_tokens WHERE expires_at <= $1', [createdAt]);
      await client.query(`
        INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at)
        VALUES ($1, $2, $3, $4)
      `, [hashToken(token), user.id, expiresAt, createdAt]);
      await client.query('COMMIT');
      return { token, expiresAt };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async resetPassword(token, passwordValue) {
    const password = validatePassword(passwordValue);
    if (typeof token !== 'string' || token.length !== 43) {
      throw new AuthStoreError('INVALID_RESET_TOKEN');
    }
    const passwordHash = await hashPassword(password);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const resetResult = await client.query(`
        SELECT t.user_id
        FROM password_reset_tokens t
        JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = $1 AND t.expires_at > $2 AND u.status = 'active'
        FOR UPDATE OF t, u
      `, [hashToken(token), Date.now()]);
      const reset = resetResult.rows[0];
      if (!reset) throw new AuthStoreError('INVALID_RESET_TOKEN');

      await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [
        passwordHash,
        reset.user_id,
      ]);
      await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [reset.user_id]);
      await client.query('DELETE FROM sessions WHERE user_id = $1', [reset.user_id]);
      await client.query('COMMIT');
      return reset.user_id;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getUserByEmail(emailValue) {
    const email = normalizeEmail(emailValue);
    const result = await this.pool.query(`
      SELECT id, email, username, role, status
      FROM users
      WHERE email = $1
    `, [email]);
    return publicUser(result.rows[0]);
  }

  async createSession(userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const createdAt = Date.now();
    const expiresAt = createdAt + SESSION_TTL_MS;
    await this.pool.query('DELETE FROM sessions WHERE expires_at <= $1', [createdAt]);
    await this.pool.query(`
      INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
      VALUES ($1, $2, $3, $4)
    `, [hashToken(token), userId, expiresAt, createdAt]);
    return { token, expiresAt };
  }

  async getSession(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) return null;
    const tokenHash = hashToken(token);
    const result = await this.pool.query(`
      SELECT u.id, u.email, u.username, u.role, u.status
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > $2 AND u.status = 'active'
    `, [tokenHash, Date.now()]);
    if (!result.rows[0]) {
      await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
      return null;
    }
    return publicUser(result.rows[0]);
  }

  async deleteSession(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) return;
    await this.pool.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)]);
  }

  async createInvitation(inviter, emailValue) {
    const inviteeEmail = normalizeEmail(emailValue);
    if (inviteeEmail === inviter.email) throw new AuthStoreError('INVITE_SELF');
    const invitee = await this.getUserByEmail(inviteeEmail);
    if (invitee && await this.areContacts(inviter.id, invitee.id)) {
      throw new AuthStoreError('ALREADY_CONTACTS');
    }

    const now = Date.now();
    const existing = await this.pool.query(`
      SELECT id
      FROM contact_invitations
      WHERE inviter_id = $1 AND invitee_email = $2 AND status = 'pending' AND expires_at > $3
    `, [inviter.id, inviteeEmail, now]);
    const id = existing.rows[0] ? existing.rows[0].id : crypto.randomUUID();
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = now + INVITATION_TTL_MS;
    const inviteeId = invitee ? invitee.id : null;

    if (existing.rows[0]) {
      await this.pool.query(`
        UPDATE contact_invitations
        SET invitee_id = $1, token_hash = $2, created_at = $3, expires_at = $4
        WHERE id = $5
      `, [inviteeId, hashToken(token), now, expiresAt, id]);
    } else {
      await this.pool.query(`
        INSERT INTO contact_invitations
          (id, inviter_id, invitee_email, invitee_id, token_hash, status, created_at, expires_at)
        VALUES ($1, $2, $3, $4, $5, 'pending', $6, $7)
      `, [id, inviter.id, inviteeEmail, inviteeId, hashToken(token), now, expiresAt]);
    }
    return {
      id,
      email: inviteeEmail,
      username: invitee ? invitee.username : null,
      token,
      expiresAt,
    };
  }

  async listInvitations(user) {
    const now = Date.now();
    const result = await this.pool.query(`
      SELECT
        i.id, i.inviter_id, i.invitee_email, i.invitee_id, i.created_at, i.expires_at,
        inviter.username AS inviter_username,
        invitee.username AS invitee_username
      FROM contact_invitations i
      JOIN users inviter ON inviter.id = i.inviter_id
      LEFT JOIN users invitee ON invitee.id = i.invitee_id
      WHERE i.status = 'pending'
        AND i.expires_at > $1
        AND (i.inviter_id = $2 OR i.invitee_email = $3)
      ORDER BY i.created_at DESC
    `, [now, user.id, user.email]);
    return result.rows.map((row) => ({
      id: row.id,
      direction: row.inviter_id === user.id ? 'outgoing' : 'incoming',
      email: row.invitee_email,
      inviterName: row.inviter_username,
      inviteeName: row.invitee_username,
      createdAt: Number(row.created_at),
      expiresAt: Number(row.expires_at),
    }));
  }

  async acceptInvitation(id, user) {
    const result = await this.pool.query(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at
      FROM contact_invitations
      WHERE id = $1 AND status = 'pending'
    `, [id]);
    return this.acceptInvitationRecord(result.rows[0], user);
  }

  async acceptInvitationToken(token, user) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) {
      throw new AuthStoreError('INVALID_INVITATION');
    }
    const result = await this.pool.query(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at, status
      FROM contact_invitations
      WHERE token_hash = $1
    `, [hashToken(token)]);
    const invitation = result.rows[0];
    if (
      invitation
      && invitation.status === 'accepted'
      && invitation.invitee_id === user.id
      && invitation.invitee_email === user.email
    ) {
      return { inviterId: invitation.inviter_id, alreadyAccepted: true };
    }
    return this.acceptInvitationRecord(invitation, user);
  }

  async declineInvitation(id, user) {
    const result = await this.pool.query(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at
      FROM contact_invitations
      WHERE id = $1 AND status = 'pending'
    `, [id]);
    const invitation = result.rows[0];
    this.assertInvitationRecipient(invitation, user);
    await this.pool.query(`
      UPDATE contact_invitations
      SET status = 'declined'
      WHERE id = $1 AND status = 'pending'
    `, [invitation.id]);
    return { inviterId: invitation.inviter_id };
  }

  async getContacts(userId) {
    const result = await this.pool.query(`
      SELECT u.id, u.username
      FROM contacts c
      JOIN users u ON u.id = c.contact_id
      WHERE c.user_id = $1
      ORDER BY u.username, u.id
    `, [userId]);
    return result.rows;
  }

  async areContacts(firstUserId, secondUserId) {
    if (typeof secondUserId !== 'string' || firstUserId === secondUserId) return false;
    const result = await this.pool.query(`
      SELECT 1
      FROM contacts
      WHERE user_id = $1 AND contact_id = $2
    `, [firstUserId, secondUserId]);
    return result.rowCount > 0;
  }

  async saveMessage(message) {
    const createdAt = Date.parse(message.timestamp);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`
        INSERT INTO public.messages (id, conversation_id, sender_id, recipient_id, text, created_at)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [
        message.id,
        message.conversationId,
        message.userId,
        message.recipientId,
        message.text,
        createdAt,
      ]);
      await client.query(`
        INSERT INTO public.audit_events (id, actor_id, target_id, event, details, created_at)
        VALUES ($1, $2, $3, 'message_sent', $4::jsonb, $5)
      `, [
        crypto.randomUUID(),
        message.userId,
        message.recipientId,
        JSON.stringify({ conversationId: message.conversationId }),
        createdAt,
      ]);
      await client.query('COMMIT');
      return message;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listConversationMessages(conversationId, limit = 500) {
    const boundedLimit = Math.max(1, Math.min(500, Math.trunc(limit) || 500));
    const result = await this.pool.query(`
      SELECT m.id, m.conversation_id AS "conversationId", m.sender_id AS "userId",
        COALESCE(u.username, 'Deleted account') AS username,
        m.recipient_id AS "recipientId", m.text, m.created_at AS "createdAt",
        m.edited_at AS "editedAt"
      FROM public.messages m
      LEFT JOIN public.users u ON u.id = m.sender_id
      WHERE m.conversation_id = $1
      ORDER BY m.created_at DESC, m.id DESC
      ${limit === null ? '' : 'LIMIT $2'}
    `, limit === null ? [conversationId] : [conversationId, boundedLimit]);
    return result.rows.reverse().map((row) => ({
      ...row,
      timestamp: new Date(Number(row.createdAt)).toISOString(),
      editedAt: row.editedAt === null ? null : new Date(Number(row.editedAt)).toISOString(),
      status: 'sent',
    }));
  }

  async updateMessage(messageId, userId, text) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`
        UPDATE public.messages
        SET text = $1, edited_at = $2
        WHERE id = $3 AND sender_id = $4
        RETURNING id, conversation_id AS "conversationId", sender_id AS "userId",
          recipient_id AS "recipientId", text, created_at AS "createdAt", edited_at AS "editedAt"
      `, [text, Date.now(), messageId, userId]);
      const row = result.rows[0];
      if (!row) {
        await client.query('COMMIT');
        return null;
      }
      const userResult = await client.query(
        'SELECT username FROM public.users WHERE id = $1',
        [userId]
      );
      row.username = userResult.rows[0]?.username || 'Deleted account';
      await client.query(`
        INSERT INTO public.audit_events (id, actor_id, target_id, event, details, created_at)
        VALUES ($1, $2, $3, 'message_edited', $4::jsonb, $5)
      `, [
        crypto.randomUUID(),
        userId,
        row.recipientId,
        JSON.stringify({ conversationId: row.conversationId, messageId }),
        Number(row.editedAt),
      ]);
      await client.query('COMMIT');
      return {
        ...row,
        timestamp: new Date(Number(row.createdAt)).toISOString(),
        editedAt: new Date(Number(row.editedAt)).toISOString(),
        status: 'sent',
      };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async listMessages(limit = 50, offset = 0, search = '') {
    const boundedLimit = Math.max(1, Math.min(100, Math.trunc(limit) || 50));
    const boundedOffset = Math.max(0, Math.trunc(offset) || 0);
    const query = typeof search === 'string' ? search.trim().slice(0, 100) : '';
    const searchClause = query
      ? `WHERE LOWER(COALESCE(sender.username, '')) LIKE LOWER($1)
          OR LOWER(COALESCE(recipient.username, '')) LIKE LOWER($1)
          OR LOWER(m.text) LIKE LOWER($1)`
      : '';
    const searchValues = query ? [`%${query}%`] : [];
    const limitParameter = searchValues.length + 1;
    const offsetParameter = searchValues.length + 2;
    const [countResult, messageResult] = await Promise.all([
      this.pool.query(`
        SELECT COUNT(*) AS count
        FROM public.messages m
        LEFT JOIN public.users sender ON sender.id = m.sender_id
        LEFT JOIN public.users recipient ON recipient.id = m.recipient_id
        ${searchClause}
      `, searchValues),
      this.pool.query(`
        SELECT m.id, m.conversation_id AS "conversationId", m.sender_id AS "senderId",
          COALESCE(sender.username, 'Deleted account') AS "senderName",
          m.recipient_id AS "recipientId",
          COALESCE(recipient.username, 'Deleted account') AS "recipientName",
          m.text, m.created_at AS "createdAt"
        FROM public.messages m
        LEFT JOIN public.users sender ON sender.id = m.sender_id
        LEFT JOIN public.users recipient ON recipient.id = m.recipient_id
        ${searchClause}
        ORDER BY m.created_at DESC, m.id DESC
        LIMIT $${limitParameter} OFFSET $${offsetParameter}
      `, [...searchValues, boundedLimit, boundedOffset]),
    ]);
    return {
      total: Number(countResult.rows[0].count),
      messages: messageResult.rows.map((row) => ({
        ...row,
        timestamp: new Date(Number(row.createdAt)).toISOString(),
      })),
    };
  }

  async countMessages() {
    const result = await this.pool.query('SELECT COUNT(*) AS count FROM public.messages');
    return Number(result.rows[0].count);
  }

  async listUsers() {
    const result = await this.pool.query(`
      SELECT id, email, username, role, status, created_at AS "createdAt"
      FROM users
      ORDER BY created_at DESC, id
    `);
    return result.rows;
  }

  async setUserRole(userId, role, actorId = null) {
    if (!['user', 'admin'].includes(role)) throw new AuthStoreError('INVALID_ROLE');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
      const currentResult = await client.query(`
        SELECT email, role, status
        FROM users
        WHERE id = $1
        FOR UPDATE
      `, [userId]);
      const current = currentResult.rows[0];
      if (!current) {
        await client.query('COMMIT');
        return null;
      }
      if (role === 'user' && current.status === 'active' && this.isAdminAccount(current)) {
        await this.assertAnotherActiveAdmin(client);
      }
      const result = await client.query(`
        UPDATE users
        SET role = $1
        WHERE id = $2
        RETURNING id, email, username, role, status, created_at AS "createdAt"
      `, [role, userId]);
      if (actorId) {
        await client.query(`
          INSERT INTO audit_events (id, actor_id, target_id, event, details, created_at)
          VALUES ($1, $2, $3, 'admin_user_role_changed', $4::jsonb, $5)
        `, [crypto.randomUUID(), actorId, userId, JSON.stringify({ role }), Date.now()]);
      }
      await client.query('COMMIT');
      return result.rows[0] || null;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async setUserStatus(userId, status, actorId = null) {
    if (!['active', 'suspended'].includes(status)) throw new AuthStoreError('INVALID_STATUS');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE');
      const currentResult = await client.query(`
        SELECT email, role, status
        FROM users
        WHERE id = $1
        FOR UPDATE
      `, [userId]);
      const current = currentResult.rows[0];
      if (!current) {
        await client.query('COMMIT');
        return null;
      }

      if (status === 'suspended' && current.status === 'active' && this.isAdminAccount(current)) {
        await this.assertAnotherActiveAdmin(client);
      }
      const result = await client.query(`
        UPDATE users
        SET status = $1
        WHERE id = $2
        RETURNING id, email, username, role, status, created_at AS "createdAt"
      `, [status, userId]);
      if (status === 'suspended' && result.rowCount === 1) {
        await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
      }
      if (actorId && result.rowCount === 1) {
        await client.query(`
          INSERT INTO audit_events (id, actor_id, target_id, event, details, created_at)
          VALUES ($1, $2, $3, 'admin_user_status_changed', $4::jsonb, $5)
        `, [crypto.randomUUID(), actorId, userId, JSON.stringify({ status }), Date.now()]);
      }
      await client.query('COMMIT');
      return result.rows[0] || null;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async deleteUser(userId, actorId) {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('LOCK TABLE public.users IN SHARE ROW EXCLUSIVE MODE');
      const accountResult = await client.query(`
        SELECT id, email, role, status
        FROM public.users
        WHERE id = $1
        FOR UPDATE
      `, [userId]);
      const account = accountResult.rows[0];
      if (!account) {
        await client.query('COMMIT');
        return false;
      }
      if (account.status === 'active' && this.isAdminAccount(account)) {
        await this.assertAnotherActiveAdmin(client);
      }
      await client.query(`
        INSERT INTO public.audit_events (id, actor_id, target_id, event, details, created_at)
        VALUES ($1, $2, $3, 'admin_user_deleted', $4::jsonb, $5)
      `, [
        crypto.randomUUID(),
        actorId,
        userId,
        JSON.stringify({ email: account.email }),
        Date.now(),
      ]);
      await client.query('DELETE FROM public.users WHERE id = $1', [userId]);
      await client.query('COMMIT');
      return true;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  isAdminAccount(account) {
    const bootstrapEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    return account.role === 'admin' || bootstrapEmails.includes(account.email.toLowerCase());
  }

  async assertAnotherActiveAdmin(client) {
    const bootstrapEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    const result = await client.query(`
      SELECT COUNT(*) AS count
      FROM users
      WHERE status = 'active'
        AND (role = 'admin' OR email = ANY($1::text[]))
    `, [bootstrapEmails]);
    if (Number(result.rows[0].count) <= 1) throw new AuthStoreError('LAST_ADMIN');
  }

  async recordAudit({ actorId = null, targetId = null, event, details = {} }) {
    await this.pool.query(`
      INSERT INTO audit_events (id, actor_id, target_id, event, details, created_at)
      VALUES ($1, $2, $3, $4, $5::jsonb, $6)
    `, [crypto.randomUUID(), actorId, targetId, event, JSON.stringify(details), Date.now()]);
  }

  async listAuditEvents(limit = 100) {
    const boundedLimit = Math.max(1, Math.min(200, Math.trunc(limit) || 100));
    const result = await this.pool.query(`
      SELECT
        a.id,
        a.event,
        a.details,
        a.created_at AS "createdAt",
        actor.username AS "actorName",
        target.username AS "targetName"
      FROM audit_events a
      LEFT JOIN users actor ON actor.id = a.actor_id
      LEFT JOIN users target ON target.id = a.target_id
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT $1
    `, [boundedLimit]);
    return result.rows.map((row) => ({
      ...row,
      createdAt: new Date(Number(row.createdAt)).toISOString(),
    }));
  }

  async close() {
    await this.pool.end();
  }

  async getInvitationByToken(token, executor = this.pool, forUpdate = false) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) return null;
    const result = await executor.query(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at
      FROM contact_invitations
      WHERE token_hash = $1 AND status = 'pending'
      ${forUpdate ? 'FOR UPDATE' : ''}
    `, [hashToken(token)]);
    return result.rows[0] || null;
  }

  assertInvitationRecipient(invitation, user) {
    if (!invitation || Number(invitation.expires_at) <= Date.now()) {
      throw new AuthStoreError('INVALID_INVITATION');
    }
    if (
      invitation.invitee_email !== user.email
      || (invitation.invitee_id && invitation.invitee_id !== user.id)
      || invitation.inviter_id === user.id
    ) {
      throw new AuthStoreError('INVITATION_NOT_FOR_USER');
    }
  }

  async acceptInvitationRecord(invitation, user) {
    this.assertInvitationRecipient(invitation, user);
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await client.query(`
        UPDATE contact_invitations
        SET invitee_id = $1, status = 'accepted'
        WHERE id = $2 AND status = 'pending' AND expires_at > $3
      `, [user.id, invitation.id, Date.now()]);
      if (result.rowCount !== 1) throw new AuthStoreError('INVALID_INVITATION');
      await this.insertContactPair(invitation.inviter_id, user.id, Date.now(), client);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    return { inviterId: invitation.inviter_id };
  }

  async insertContactPair(firstUserId, secondUserId, createdAt, executor = this.pool) {
    await executor.query(`
      INSERT INTO contacts (user_id, contact_id, created_at)
      VALUES ($1, $2, $3), ($2, $1, $3)
      ON CONFLICT (user_id, contact_id) DO NOTHING
    `, [firstUserId, secondUserId, createdAt]);
  }
}

module.exports = { PostgresAuthStore };
