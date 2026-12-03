const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { promisify } = require('node:util');
const { DatabaseSync } = require('node:sqlite');
const { meetsPasswordPolicy } = require('./password-policy');

const scrypt = promisify(crypto.scrypt);
const PASSWORD_KEY_LENGTH = 64;
const PASSWORD_SCRYPT_OPTIONS = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000;
const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const DUMMY_SALT = Buffer.alloc(16, 0x5a);

class AuthStoreError extends Error {
  constructor(code) {
    super(code);
    this.name = 'AuthStoreError';
    this.code = code;
  }
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    username: row.username,
    role: row.role || 'user',
    status: row.status || 'active',
  };
}

function normalizeEmail(value) {
  if (typeof value !== 'string') throw new AuthStoreError('INVALID_EMAIL');
  const email = value.trim().toLowerCase();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AuthStoreError('INVALID_EMAIL');
  }
  return email;
}

function normalizeUsername(value) {
  if (typeof value !== 'string') throw new AuthStoreError('INVALID_USERNAME');
  const username = value.trim();
  if (
    username.length < 1
    || username.length > 30
    || /[\u0000-\u001f\u007f]/.test(username)
  ) {
    throw new AuthStoreError('INVALID_USERNAME');
  }
  return username;
}

function validatePassword(value) {
  if (!meetsPasswordPolicy(value)) {
    throw new AuthStoreError('INVALID_PASSWORD');
  }
  return value;
}

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password, salt, PASSWORD_KEY_LENGTH, PASSWORD_SCRYPT_OPTIONS);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function verifyPassword(password, encodedHash) {
  const [algorithm, saltHex, hashHex] = encodedHash.split('$');
  if (
    algorithm !== 'scrypt'
    || !/^[0-9a-f]{32}$/i.test(saltHex)
    || !/^[0-9a-f]{128}$/i.test(hashHex)
  ) {
    await scrypt(password, DUMMY_SALT, PASSWORD_KEY_LENGTH, PASSWORD_SCRYPT_OPTIONS);
    return false;
  }
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(
    password,
    Buffer.from(saltHex, 'hex'),
    PASSWORD_KEY_LENGTH,
    PASSWORD_SCRYPT_OPTIONS
  );
  return crypto.timingSafeEqual(expected, actual);
}

class AuthStore {
  constructor(databasePath = process.env.DATABASE_PATH) {
    this.provider = 'sqlite';
    const configuredPath = databasePath || path.join(__dirname, '..', 'data', 'realtime-lab.sqlite');
    if (configuredPath !== ':memory:') {
      const absolutePath = path.resolve(configuredPath);
      fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
      this.databasePath = absolutePath;
    } else {
      this.databasePath = configuredPath;
    }

    this.db = new DatabaseSync(this.databasePath);
    this.db.exec(`
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;

      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL COLLATE NOCASE UNIQUE,
        username TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user', 'admin')),
        status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended'))
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);

      CREATE TABLE IF NOT EXISTS password_reset_tokens (
        token_hash TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS password_reset_expiry ON password_reset_tokens(expires_at);

      CREATE TABLE IF NOT EXISTS contact_invitations (
        id TEXT PRIMARY KEY,
        inviter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        invitee_email TEXT NOT NULL COLLATE NOCASE,
        invitee_id TEXT REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
        created_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS invitations_recipient
        ON contact_invitations(invitee_email, status, expires_at);
      CREATE INDEX IF NOT EXISTS invitations_inviter
        ON contact_invitations(inviter_id, status, expires_at);

      CREATE TABLE IF NOT EXISTS contacts (
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        contact_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at INTEGER NOT NULL,
        PRIMARY KEY(user_id, contact_id),
        CHECK(user_id <> contact_id)
      );

      CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        conversation_id TEXT NOT NULL,
        sender_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        recipient_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        text TEXT NOT NULL,
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS messages_conversation_created
        ON messages(conversation_id, created_at DESC, id DESC);
      CREATE INDEX IF NOT EXISTS messages_created
        ON messages(created_at DESC, id DESC);

      CREATE TABLE IF NOT EXISTS audit_events (
        id TEXT PRIMARY KEY,
        actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        target_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        event TEXT NOT NULL,
        details TEXT NOT NULL DEFAULT '{}',
        created_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS audit_events_created ON audit_events(created_at DESC);
    `);

    const invitationTable = this.db.prepare(
      "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'contact_invitations'"
    ).get();
    if (invitationTable && !String(invitationTable.sql).includes("'cancelled'")) {
      this.db.exec('PRAGMA foreign_keys = OFF');
      try {
        this.db.exec('BEGIN IMMEDIATE');
        this.db.exec(`
          CREATE TABLE contact_invitations_migrated (
            id TEXT PRIMARY KEY,
            inviter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            invitee_email TEXT NOT NULL COLLATE NOCASE,
            invitee_id TEXT REFERENCES users(id) ON DELETE CASCADE,
            token_hash TEXT NOT NULL UNIQUE,
            status TEXT NOT NULL CHECK(status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
            created_at INTEGER NOT NULL,
            expires_at INTEGER NOT NULL
          );
          INSERT INTO contact_invitations_migrated
            (id, inviter_id, invitee_email, invitee_id, token_hash, status, created_at, expires_at)
          SELECT id, inviter_id, invitee_email, invitee_id, token_hash, status, created_at, expires_at
          FROM contact_invitations;
          DROP TABLE contact_invitations;
          ALTER TABLE contact_invitations_migrated RENAME TO contact_invitations;
          CREATE INDEX IF NOT EXISTS invitations_recipient
            ON contact_invitations(invitee_email, status, expires_at);
          CREATE INDEX IF NOT EXISTS invitations_inviter
            ON contact_invitations(inviter_id, status, expires_at);
        `);
        this.db.exec('COMMIT');
      } catch (error) {
        this.db.exec('ROLLBACK');
        throw error;
      } finally {
        this.db.exec('PRAGMA foreign_keys = ON');
      }
    }

    const userColumns = new Set(this.db.prepare('PRAGMA table_info(users)').all().map((column) => column.name));
    if (!userColumns.has('role')) {
      this.db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
    }
    if (!userColumns.has('status')) {
      this.db.exec("ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'");
    }
  }

  async createUser({ email: emailValue, username: usernameValue, password: passwordValue, invitationToken }) {
    const email = normalizeEmail(emailValue);
    const username = normalizeUsername(usernameValue);
    const password = validatePassword(passwordValue);
    if (this.getUserByEmail(email)) throw new AuthStoreError('EMAIL_EXISTS');

    let invitation = null;
    if (invitationToken !== undefined && invitationToken !== null && invitationToken !== '') {
      invitation = this.getInvitationByToken(invitationToken);
      if (!invitation || invitation.expires_at <= Date.now()) {
        throw new AuthStoreError('INVALID_INVITATION');
      }
      if (invitation.invitee_email !== email) {
        throw new AuthStoreError('INVITATION_EMAIL_MISMATCH');
      }
      if (invitation.invitee_id) throw new AuthStoreError('INVITATION_ALREADY_CLAIMED');
    }

    const passwordHash = await this.hashPassword(password);
    const user = {
      id: crypto.randomUUID(),
      email,
      username,
      createdAt: new Date().toISOString(),
    };

    this.db.exec('BEGIN IMMEDIATE');
    try {
      if (invitationToken) {
        invitation = this.getInvitationByToken(invitationToken);
        if (!invitation || invitation.expires_at <= Date.now()) {
          throw new AuthStoreError('INVALID_INVITATION');
        }
        if (invitation.invitee_email !== email) {
          throw new AuthStoreError('INVITATION_EMAIL_MISMATCH');
        }
        if (invitation.invitee_id) throw new AuthStoreError('INVITATION_ALREADY_CLAIMED');
      }

      this.db.prepare(`
        INSERT INTO users (id, email, username, password_hash, created_at)
          VALUES (?, ?, ?, ?, ?)
        `).run(user.id, user.email, user.username, passwordHash, user.createdAt);

      if (invitation) {
        const result = this.db.prepare(`
          UPDATE contact_invitations
          SET invitee_id = ?, status = 'accepted'
          WHERE id = ? AND status = 'pending' AND expires_at > ?
        `).run(user.id, invitation.id, Date.now());
        if (Number(result.changes) !== 1) throw new AuthStoreError('INVALID_INVITATION');
        this.insertContactPair(invitation.inviter_id, user.id, Date.now());
      }
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      if (String(error.message).includes('UNIQUE constraint failed: users.email')) {
        throw new AuthStoreError('EMAIL_EXISTS');
      }
      throw error;
    }

    return {
      user: publicUser(user),
      acceptedInviteFrom: invitation ? invitation.inviter_id : null,
    };
  }

  async verifyCredentials(emailValue, passwordValue) {
    const email = normalizeEmail(emailValue);
    if (typeof passwordValue !== 'string' || passwordValue.length > 128) {
      await this.derivePassword(String(passwordValue || ''), DUMMY_SALT);
      return null;
    }

    const row = this.db.prepare(`
      SELECT id, email, username, password_hash, role, status
      FROM users
      WHERE email = ?
    `).get(email);

    if (!row || row.status !== 'active') {
      await this.derivePassword(passwordValue, DUMMY_SALT);
      return null;
    }

    return await this.verifyPassword(passwordValue, row.password_hash)
      ? publicUser(row)
      : null;
  }

  createPasswordResetToken(emailValue) {
    const email = normalizeEmail(emailValue);
    const token = crypto.randomBytes(32).toString('base64url');
    const createdAt = Date.now();
    const expiresAt = createdAt + PASSWORD_RESET_TTL_MS;
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const user = this.db.prepare(`
        SELECT id
        FROM users
        WHERE email = ? AND status = 'active'
      `).get(email);
      if (!user) {
        this.db.exec('COMMIT');
        return null;
      }

      this.db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(user.id);
      this.db.prepare('DELETE FROM password_reset_tokens WHERE expires_at <= ?').run(createdAt);
      this.db.prepare(`
        INSERT INTO password_reset_tokens (token_hash, user_id, expires_at, created_at)
        VALUES (?, ?, ?, ?)
      `).run(hashToken(token), user.id, expiresAt, createdAt);
      this.db.exec('COMMIT');
      return { token, expiresAt };
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  async resetPassword(token, passwordValue) {
    const password = validatePassword(passwordValue);
    if (typeof token !== 'string' || token.length !== 43) {
      throw new AuthStoreError('INVALID_RESET_TOKEN');
    }
    const passwordHash = await hashPassword(password);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const reset = this.db.prepare(`
        SELECT t.user_id
        FROM password_reset_tokens t
        JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = ? AND t.expires_at > ? AND u.status = 'active'
      `).get(hashToken(token), Date.now());
      if (!reset) throw new AuthStoreError('INVALID_RESET_TOKEN');

      this.db.prepare('UPDATE users SET password_hash = ? WHERE id = ?')
        .run(passwordHash, reset.user_id);
      this.db.prepare('DELETE FROM password_reset_tokens WHERE user_id = ?').run(reset.user_id);
      this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(reset.user_id);
      this.db.exec('COMMIT');
      return reset.user_id;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  getUserByEmail(emailValue) {
    const email = normalizeEmail(emailValue);
    return publicUser(this.db.prepare(`
      SELECT id, email, username, role, status
      FROM users
      WHERE email = ?
    `).get(email));
  }

  createSession(userId) {
    const token = crypto.randomBytes(32).toString('base64url');
    const createdAt = Date.now();
    const expiresAt = createdAt + SESSION_TTL_MS;
    this.db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(createdAt);
    this.db.prepare(`
      INSERT INTO sessions (token_hash, user_id, expires_at, created_at)
      VALUES (?, ?, ?, ?)
    `).run(hashToken(token), userId, expiresAt, createdAt);
    return { token, expiresAt };
  }

  getSession(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) return null;
    const tokenHash = hashToken(token);
    const row = this.db.prepare(`
      SELECT u.id, u.email, u.username, u.role, u.status
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ? AND s.expires_at > ? AND u.status = 'active'
    `).get(tokenHash, Date.now());
    if (!row) {
      this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
      return null;
    }
    return publicUser(row);
  }

  deleteSession(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) return;
    this.db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
  }

  createInvitation(inviter, emailValue) {
    const inviteeEmail = normalizeEmail(emailValue);
    if (inviteeEmail === inviter.email) throw new AuthStoreError('INVITE_SELF');

    const invitee = this.getUserByEmail(inviteeEmail);
    if (invitee && this.areContacts(inviter.id, invitee.id)) {
      throw new AuthStoreError('ALREADY_CONTACTS');
    }

    const now = Date.now();
    const existing = this.db.prepare(`
      SELECT id
      FROM contact_invitations
      WHERE inviter_id = ? AND invitee_email = ? AND status = 'pending' AND expires_at > ?
    `).get(inviter.id, inviteeEmail, now);
    const id = existing ? existing.id : crypto.randomUUID();
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = now + INVITATION_TTL_MS;
    const inviteeId = invitee ? invitee.id : null;

    if (existing) {
      this.db.prepare(`
        UPDATE contact_invitations
        SET invitee_id = ?, token_hash = ?, created_at = ?, expires_at = ?
        WHERE id = ?
      `).run(inviteeId, hashToken(token), now, expiresAt, id);
    } else {
      this.db.prepare(`
        INSERT INTO contact_invitations
          (id, inviter_id, invitee_email, invitee_id, token_hash, status, created_at, expires_at)
        VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)
      `).run(id, inviter.id, inviteeEmail, inviteeId, hashToken(token), now, expiresAt);
    }

    return {
      id,
      email: inviteeEmail,
      username: invitee ? invitee.username : null,
      token,
      expiresAt,
    };
  }

  listInvitations(user) {
    const now = Date.now();
    return this.db.prepare(`
      SELECT
        i.id, i.inviter_id, i.invitee_email, i.invitee_id, i.created_at, i.expires_at,
        inviter.username AS inviter_username,
        invitee.username AS invitee_username
      FROM contact_invitations i
      JOIN users inviter ON inviter.id = i.inviter_id
      LEFT JOIN users invitee ON invitee.id = i.invitee_id
      WHERE i.status = 'pending'
        AND i.expires_at > ?
        AND (i.inviter_id = ? OR i.invitee_email = ?)
      ORDER BY i.created_at DESC
    `).all(now, user.id, user.email).map((row) => ({
      id: row.id,
      direction: row.inviter_id === user.id ? 'outgoing' : 'incoming',
      email: row.invitee_email,
      inviterName: row.inviter_username,
      inviteeName: row.invitee_username,
      createdAt: row.created_at,
      expiresAt: row.expires_at,
    }));
  }

  acceptInvitation(id, user) {
    const invitation = this.db.prepare(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at
      FROM contact_invitations
      WHERE id = ? AND status = 'pending'
    `).get(id);
    return this.acceptInvitationRecord(invitation, user);
  }

  acceptInvitationToken(token, user) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) {
      throw new AuthStoreError('INVALID_INVITATION');
    }
    const invitation = this.db.prepare(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at, status
      FROM contact_invitations
      WHERE token_hash = ?
    `).get(hashToken(token));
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

  declineInvitation(id, user) {
    const invitation = this.db.prepare(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at
      FROM contact_invitations
      WHERE id = ? AND status = 'pending'
    `).get(id);
    this.assertInvitationRecipient(invitation, user);
    this.db.prepare(`
      UPDATE contact_invitations
      SET status = 'declined'
      WHERE id = ? AND status = 'pending'
    `).run(invitation.id);
    return { inviterId: invitation.inviter_id };
  }

  cancelInvitation(id, user) {
    const invitation = this.db.prepare(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at
      FROM contact_invitations
      WHERE id = ? AND status = 'pending'
    `).get(id);
    if (!invitation || invitation.expires_at <= Date.now()) {
      throw new AuthStoreError('INVALID_INVITATION');
    }
    if (invitation.inviter_id !== user.id) {
      throw new AuthStoreError('INVITATION_NOT_FOR_USER');
    }
    this.db.prepare(`
      UPDATE contact_invitations
      SET status = 'cancelled'
      WHERE id = ? AND status = 'pending'
    `).run(invitation.id);
    return { inviteeId: invitation.invitee_id };
  }

  getContacts(userId) {
    return this.db.prepare(`
      SELECT u.id, u.username
      FROM contacts c
      JOIN users u ON u.id = c.contact_id
      WHERE c.user_id = ?
      ORDER BY u.username COLLATE NOCASE, u.id
    `).all(userId);
  }

  areContacts(firstUserId, secondUserId) {
    if (typeof secondUserId !== 'string' || firstUserId === secondUserId) return false;
    return Boolean(this.db.prepare(`
      SELECT 1
      FROM contacts
      WHERE user_id = ? AND contact_id = ?
    `).get(firstUserId, secondUserId));
  }

  saveMessage(message) {
    const createdAt = Date.parse(message.timestamp);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare(`
        INSERT INTO messages (id, conversation_id, sender_id, recipient_id, text, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        message.id,
        message.conversationId,
        message.userId,
        message.recipientId,
        message.text,
        createdAt
      );
      this.recordAudit({
        actorId: message.userId,
        targetId: message.recipientId,
        event: 'message_sent',
        details: { conversationId: message.conversationId },
      });
      this.db.exec('COMMIT');
      return message;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  listConversationMessages(conversationId, limit = 500) {
    const boundedLimit = Math.max(1, Math.min(500, Math.trunc(limit) || 500));
    const rows = this.db.prepare(`
      SELECT m.id, m.conversation_id AS conversationId, m.sender_id AS userId,
        COALESCE(u.username, 'Deleted account') AS username,
        m.recipient_id AS recipientId, m.text, m.created_at AS createdAt
      FROM messages m
      LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.conversation_id = ?
      ORDER BY m.created_at DESC, m.id DESC
      ${limit === null ? '' : 'LIMIT ?'}
    `).all(...(limit === null ? [conversationId] : [conversationId, boundedLimit]));
    return rows.reverse().map((row) => ({
      ...row,
      timestamp: new Date(row.createdAt).toISOString(),
      status: 'sent',
    }));
  }

  listMessages(limit = 50, offset = 0, search = '') {
    const boundedLimit = Math.max(1, Math.min(100, Math.trunc(limit) || 50));
    const boundedOffset = Math.max(0, Math.trunc(offset) || 0);
    const query = typeof search === 'string' ? search.trim().slice(0, 100) : '';
    const searchClause = query
      ? `WHERE LOWER(COALESCE(sender.username, '')) LIKE LOWER(?)
          OR LOWER(COALESCE(recipient.username, '')) LIKE LOWER(?)
          OR LOWER(m.text) LIKE LOWER(?)`
      : '';
    const searchValues = query ? [`%${query}%`, `%${query}%`, `%${query}%`] : [];
    const total = this.db.prepare(`
      SELECT COUNT(*) AS count
      FROM messages m
      LEFT JOIN users sender ON sender.id = m.sender_id
      LEFT JOIN users recipient ON recipient.id = m.recipient_id
      ${searchClause}
    `).get(...searchValues).count;
    const rows = this.db.prepare(`
      SELECT m.id, m.conversation_id AS conversationId, m.sender_id AS senderId,
        COALESCE(sender.username, 'Deleted account') AS senderName,
        m.recipient_id AS recipientId,
        COALESCE(recipient.username, 'Deleted account') AS recipientName,
        m.text, m.created_at AS createdAt
      FROM messages m
      LEFT JOIN users sender ON sender.id = m.sender_id
      LEFT JOIN users recipient ON recipient.id = m.recipient_id
      ${searchClause}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT ? OFFSET ?
    `).all(...searchValues, boundedLimit, boundedOffset);
    return {
      total,
      messages: rows.map((row) => ({
        ...row,
        timestamp: new Date(row.createdAt).toISOString(),
      })),
    };
  }

  countMessages() {
    return this.db.prepare('SELECT COUNT(*) AS count FROM messages').get().count;
  }

  listUsers() {
    return this.db.prepare(`
      SELECT id, email, username, role, status, created_at AS createdAt
      FROM users
      ORDER BY created_at DESC, id
    `).all();
  }

  setUserRole(userId, role, actorId = null) {
    if (!['user', 'admin'].includes(role)) throw new AuthStoreError('INVALID_ROLE');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const current = this.db.prepare(`
        SELECT email, role, status
        FROM users
        WHERE id = ?
      `).get(userId);
      if (!current) {
        this.db.exec('COMMIT');
        return null;
      }
      if (role === 'user' && current.status === 'active' && this.isAdminAccount(current)) {
        const activeAdmins = this.db.prepare(`
          SELECT email, role
          FROM users
          WHERE status = 'active'
        `).all().filter((account) => this.isAdminAccount(account));
        if (activeAdmins.length <= 1) throw new AuthStoreError('LAST_ADMIN');
      }
      this.db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, userId);
      if (actorId) {
        this.recordAudit({
          actorId,
          targetId: userId,
          event: 'admin_user_role_changed',
          details: { role },
        });
      }
      this.db.exec('COMMIT');
      return this.db.prepare(`
        SELECT id, email, username, role, status, created_at AS createdAt
        FROM users
        WHERE id = ?
      `).get(userId);
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  setUserStatus(userId, status, actorId = null) {
    if (!['active', 'suspended'].includes(status)) throw new AuthStoreError('INVALID_STATUS');
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const current = this.db.prepare(`
        SELECT email, role, status
        FROM users
        WHERE id = ?
      `).get(userId);
      if (!current) {
        this.db.exec('COMMIT');
        return null;
      }

      if (status === 'suspended' && current.status === 'active' && this.isAdminAccount(current)) {
        const activeAdmins = this.db.prepare(`
          SELECT email, role
          FROM users
          WHERE status = 'active'
        `).all().filter((account) => this.isAdminAccount(account));
        if (activeAdmins.length <= 1) throw new AuthStoreError('LAST_ADMIN');
      }
      this.db.prepare('UPDATE users SET status = ? WHERE id = ?').run(status, userId);
      if (status === 'suspended') {
        this.db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
      }
      if (actorId) {
        this.recordAudit({
          actorId,
          targetId: userId,
          event: 'admin_user_status_changed',
          details: { status },
        });
      }
      this.db.exec('COMMIT');
      return this.db.prepare(`
        SELECT id, email, username, role, status, created_at AS createdAt
        FROM users
        WHERE id = ?
      `).get(userId);
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  deleteUser(userId, actorId) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const account = this.db.prepare(`
        SELECT id, email, role, status
        FROM users
        WHERE id = ?
      `).get(userId);
      if (!account) {
        this.db.exec('COMMIT');
        return false;
      }
      if (account.status === 'active' && this.isAdminAccount(account)) {
        const activeAdmins = this.db.prepare(`
          SELECT email, role
          FROM users
          WHERE status = 'active'
        `).all().filter((user) => this.isAdminAccount(user));
        if (activeAdmins.length <= 1) throw new AuthStoreError('LAST_ADMIN');
      }
      this.recordAudit({
        actorId,
        targetId: userId,
        event: 'admin_user_deleted',
        details: { email: account.email },
      });
      this.db.prepare('DELETE FROM users WHERE id = ?').run(userId);
      this.db.exec('COMMIT');
      return true;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  isAdminAccount(account) {
    const bootstrapEmails = (process.env.ADMIN_EMAILS || '')
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean);
    return account.role === 'admin' || bootstrapEmails.includes(account.email.toLowerCase());
  }

  recordAudit({ actorId = null, targetId = null, event, details = {} }) {
    this.db.prepare(`
      INSERT INTO audit_events (id, actor_id, target_id, event, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(crypto.randomUUID(), actorId, targetId, event, JSON.stringify(details), Date.now());
  }

  listAuditEvents(limit = 100) {
    const boundedLimit = Math.max(1, Math.min(200, Math.trunc(limit) || 100));
    return this.db.prepare(`
      SELECT
        a.id,
        a.event,
        a.details,
        a.created_at AS createdAt,
        actor.username AS actorName,
        target.username AS targetName
      FROM audit_events a
      LEFT JOIN users actor ON actor.id = a.actor_id
      LEFT JOIN users target ON target.id = a.target_id
      ORDER BY a.created_at DESC, a.id DESC
      LIMIT ?
    `).all(boundedLimit).map((row) => ({
      ...row,
      details: JSON.parse(row.details),
    }));
  }

  isReady() {
    return true;
  }

  close() {
    this.db.close();
  }

  getInvitationByToken(token) {
    if (typeof token !== 'string' || token.length < 32 || token.length > 128) return null;
    return this.db.prepare(`
      SELECT id, inviter_id, invitee_email, invitee_id, expires_at
      FROM contact_invitations
      WHERE token_hash = ? AND status = 'pending'
    `).get(hashToken(token));
  }

  assertInvitationRecipient(invitation, user) {
    if (!invitation || invitation.expires_at <= Date.now()) {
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

  acceptInvitationRecord(invitation, user) {
    this.assertInvitationRecipient(invitation, user);
    const now = Date.now();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = this.db.prepare(`
        UPDATE contact_invitations
        SET invitee_id = ?, status = 'accepted'
        WHERE id = ? AND status = 'pending' AND expires_at > ?
      `).run(user.id, invitation.id, now);
      if (Number(result.changes) !== 1) throw new AuthStoreError('INVALID_INVITATION');
      this.insertContactPair(invitation.inviter_id, user.id, now);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return { inviterId: invitation.inviter_id };
  }

  insertContactPair(firstUserId, secondUserId, createdAt) {
    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO contacts (user_id, contact_id, created_at)
      VALUES (?, ?, ?)
    `);
    insert.run(firstUserId, secondUserId, createdAt);
    insert.run(secondUserId, firstUserId, createdAt);
  }

  async hashPassword(password) {
    return hashPassword(password);
  }

  async verifyPassword(password, encodedHash) {
    return verifyPassword(password, encodedHash);
  }

  async derivePassword(password, salt) {
    return scrypt(password, salt, PASSWORD_KEY_LENGTH, PASSWORD_SCRYPT_OPTIONS);
  }
}

module.exports = {
  AuthStore,
  AuthStoreError,
  INVITATION_TTL_MS,
  PASSWORD_RESET_TTL_MS,
  SESSION_TTL_MS,
  hashToken,
  hashPassword,
  normalizeEmail,
  normalizeUsername,
  publicUser,
  validatePassword,
  verifyPassword,
};
