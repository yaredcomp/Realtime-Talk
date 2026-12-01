const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { AuthStore } = require('../lib/auth-store');

test('accounts, sessions, and accepted contacts survive reopening SQLite', async (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'realtime-lab-store-'));
  const databasePath = path.join(directory, 'accounts.sqlite');
  let store = new AuthStore(databasePath);
  t.after(() => {
    if (store) store.close();
    fs.rmSync(directory, { recursive: true, force: true });
  });

  const firstEmail = `${crypto.randomUUID()}@example.test`;
  const secondEmail = `${crypto.randomUUID()}@example.test`;
  const first = await store.createUser({
    email: firstEmail,
    username: 'First Account',
    password: 'Garden-Map-Call-2026',
  });
  const second = await store.createUser({
    email: secondEmail,
    username: 'Second Account',
    password: 'Garden-Map-Call-2026',
  });
  const invitation = store.createInvitation(first.user, secondEmail);
  const accepted = store.acceptInvitation(invitation.id, second.user);
  const session = store.createSession(first.user.id);
  const message = {
    id: crypto.randomUUID(),
    conversationId: [first.user.id, second.user.id].sort().join(':'),
    userId: first.user.id,
    username: first.user.username,
    recipientId: second.user.id,
    text: 'A saved message',
    type: 'user',
    timestamp: new Date().toISOString(),
    status: 'sent',
  };
  store.saveMessage(message);
  store.close();
  store = new AuthStore(databasePath);

  assert.equal(store.getUserByEmail(firstEmail).id, first.user.id);
  assert.equal(store.getSession(session.token).id, first.user.id);
  assert.equal(store.areContacts(first.user.id, second.user.id), true);
  assert.equal(accepted.inviterId, first.user.id);
  assert.equal(store.listConversationMessages(message.conversationId)[0].text, message.text);
  assert.equal(store.countMessages(), 1);
  assert.ok(store.listAuditEvents().some((event) => event.event === 'message_sent'));
});

test('administrator role, audit history, and suspended-session revocation persist', async (t) => {
  const store = new AuthStore(':memory:');
  t.after(() => store.close());
  const result = await store.createUser({
    email: `${crypto.randomUUID()}@example.test`,
    username: 'Admin Test',
    password: 'Garden-Map-Call-2026',
  });
  const secondAdmin = await store.createUser({
    email: `${crypto.randomUUID()}@example.test`,
    username: 'Backup Admin',
    password: 'Garden-Map-Call-2026',
  });
  const session = store.createSession(result.user.id);

  assert.equal(result.user.role, 'user');
  assert.equal(result.user.status, 'active');
  store.setUserRole(secondAdmin.user.id, 'admin');
  assert.equal(store.setUserRole(result.user.id, 'admin').role, 'admin');
  store.recordAudit({
    actorId: result.user.id,
    targetId: result.user.id,
    event: 'admin_user_role_changed',
    details: { role: 'admin' },
  });
  store.setUserRole(result.user.id, 'user');
  assert.equal(store.setUserStatus(result.user.id, 'suspended').status, 'suspended');
  assert.equal(store.getSession(session.token), null);
  assert.deepEqual(store.listAuditEvents(10).map((event) => event.event), ['admin_user_role_changed']);
  assert.throws(() => store.setUserRole(result.user.id, 'owner'), { code: 'INVALID_ROLE' });
});
