const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { test } = require('node:test');
const { PostgresAuthStore } = require('../lib/postgres-auth-store');

test('PostgreSQL persists chat messages and their audit records', {
  skip: !process.env.TEST_DATABASE_URL,
}, async (t) => {
  const store = new PostgresAuthStore(process.env.TEST_DATABASE_URL);
  const userIds = [];
  const messageIds = [];
  const conversationIds = [];
  t.after(async () => {
    if (messageIds.length) {
      await store.pool.query('DELETE FROM public.messages WHERE id = ANY($1::text[])', [messageIds]);
    }
    if (conversationIds.length) {
      await store.pool.query(`
        DELETE FROM public.audit_events
        WHERE event = 'message_sent' AND details->>'conversationId' = ANY($1::text[])
      `, [conversationIds]);
    }
    if (userIds.length) {
      await store.pool.query('DELETE FROM public.users WHERE id = ANY($1::text[])', [userIds]);
    }
    await store.close();
  });

  await store.migrate();
  const suffix = crypto.randomUUID();
  const sender = await store.createUser({
    email: `sender-${suffix}@example.test`,
    username: 'Postgres Sender',
    password: 'Garden-Map-Call-2026',
  });
  userIds.push(sender.user.id);
  const recipient = await store.createUser({
    email: `recipient-${suffix}@example.test`,
    username: 'Postgres Recipient',
    password: 'Garden-Map-Call-2026',
  });
  userIds.push(recipient.user.id);

  const message = {
    id: crypto.randomUUID(),
    conversationId: [sender.user.id, recipient.user.id].sort().join(':'),
    userId: sender.user.id,
    username: sender.user.username,
    recipientId: recipient.user.id,
    text: 'Persisted in PostgreSQL',
    type: 'user',
    timestamp: new Date().toISOString(),
    status: 'sent',
  };
  messageIds.push(message.id);
  conversationIds.push(message.conversationId);
  await store.saveMessage(message);

  const history = await store.listConversationMessages(message.conversationId);
  assert.equal(history.length, 1);
  assert.equal(history[0].text, message.text);
  assert.equal(history[0].username, sender.user.username);

  const page = await store.listMessages(50, 0);
  assert.equal(page.total, await store.countMessages());
  assert.equal(page.messages.find((item) => item.id === message.id).recipientName, recipient.user.username);
  const auditEvents = await store.listAuditEvents();
  assert.ok(auditEvents.some((event) => (
    event.event === 'message_sent' && event.targetName === recipient.user.username
  )));
  assert.ok(Number.isFinite(Date.parse(auditEvents[0].createdAt)));
});
