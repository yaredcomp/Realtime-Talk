process.env.DATABASE_PATH = ':memory:';
process.env.DATABASE_URL = process.env.TEST_SERVER_DATABASE_URL || '';
process.env.NODE_ENV = 'test';
process.env.HTTPS_CERT_PATH = '';
process.env.HTTPS_KEY_PATH = '';
process.env.SESSION_COOKIE_SECURE = 'false';
process.env.STUN_URLS = 'stun:stun.example.test:19302';
process.env.TURN_URLS = 'turn:turn.example.test:3478?transport=udp,turns:turn.example.test:5349';
process.env.TURN_USERNAME = 'test-user';
process.env.TURN_CREDENTIAL = 'test-credential';
process.env.TRUST_PROXY = 'true';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { after, before, test } = require('node:test');
const { io: connectClient } = require('socket.io-client');
const { authStore, io, server } = require('../server');

const PASSWORD = 'Garden-Map-Call-2026';
let baseUrl;
let inviter;
let recipient;
let outsider;

before(async () => {
  if (typeof authStore.migrate === 'function') await authStore.migrate();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;

  inviter = await createTestAccount('garden-owner');
  recipient = await createTestAccount('garden-recipient');
  outsider = await createTestAccount('garden-outsider');
  await authStore.setUserRole(inviter.user.id, 'admin');
});

after(async () => {
  await new Promise((resolve) => io.close(resolve));
  await authStore.close();
});

function uniqueEmail(prefix) {
  return `${prefix}-${crypto.randomUUID()}@example.test`;
}

async function createTestAccount(username) {
  const email = uniqueEmail(username);
  const result = await authStore.createUser({ email, username, password: PASSWORD });
  const session = await authStore.createSession(result.user.id);
  return {
    user: result.user,
    email,
    cookie: `realtime_session=${session.token}`,
  };
}

async function apiRequest(route, options = {}) {
  const headers = { Accept: 'application/json' };
  if (options.cookie) headers.Cookie = options.cookie;
  if (options.origin) headers.Origin = options.origin;
  if (options.headers) Object.assign(headers, options.headers);
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${baseUrl}${route}`, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

async function responseJson(response) {
  return response.json();
}

function waitForEvent(socket, event) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      socket.off(event, onEvent);
      reject(new Error(`Timed out waiting for ${event}`));
    }, 3000);
    function onEvent(payload) {
      clearTimeout(timeout);
      resolve(payload);
    }
    socket.once(event, onEvent);
  });
}

function emitWithAck(socket, event, payload = {}) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timed out waiting for ${event} acknowledgement`)), 3000);
    socket.emit(event, payload, (response) => {
      clearTimeout(timeout);
      resolve(response);
    });
  });
}

async function connectChatUser(account) {
  const socket = connectClient(baseUrl, {
    transports: ['websocket'],
    extraHeaders: { Cookie: account.cookie },
  });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Timed out connecting to chat')), 3000);
    socket.once('connect', () => {
      clearTimeout(timeout);
      resolve();
    });
    socket.once('connect_error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });
  const joined = await emitWithAck(socket, 'join');
  assert.equal(joined.success, true);
  return socket;
}

async function acceptContactInvitation(from, to) {
  const createResponse = await apiRequest('/api/contact-invitations', {
    method: 'POST',
    cookie: from.cookie,
    body: { email: to.email },
  });
  assert.equal(createResponse.status, 201);
  const created = await responseJson(createResponse);
  const id = created.invitation.id;

  const incomingResponse = await apiRequest('/api/contact-invitations', { cookie: to.cookie });
  const incoming = await responseJson(incomingResponse);
  assert.ok(incoming.invitations.some((item) => item.id === id && item.direction === 'incoming'));

  const acceptResponse = await apiRequest(`/api/contact-invitations/${id}/accept`, {
    method: 'POST',
    cookie: to.cookie,
    body: {},
  });
  assert.equal(acceptResponse.status, 200);
  return created.invitation;
}

test('health endpoints expose liveness, readiness, and runtime state', async () => {
  const liveness = await apiRequest('/healthz');
  assert.equal(liveness.status, 200);
  assert.equal((await responseJson(liveness)).status, 'ok');

  const readiness = await apiRequest('/readyz');
  assert.equal(readiness.status, 200);
  assert.equal((await responseJson(readiness)).status, 'ready');

  const health = await apiRequest('/health');
  assert.equal(health.status, 200);
  assert.equal(health.headers.get('cache-control'), 'no-store');
  const snapshot = await responseJson(health);
  assert.equal(snapshot.status, 'ok');
  assert.equal(snapshot.users, 0);
  assert.equal(typeof snapshot.uptimeSeconds, 'number');
});

test('metrics remain Prometheus-readable and requests have trace identifiers', async () => {
  const response = await apiRequest('/metrics');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/plain/);
  assert.ok(response.headers.get('x-request-id'));
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');

  const exposition = await response.text();
  assert.match(exposition, /websocket_example_http_requests_total\{method="GET",status="200"\}/);
  assert.match(exposition, /websocket_example_socket_connections_total/);
  assert.match(exposition, /websocket_example_messages_total 0/);
  assert.match(exposition, /process_resident_memory_bytes/);
});

test('administrator routes require an admin and audit protected account changes', async () => {
  const anonymous = await apiRequest('/api/admin/overview');
  assert.equal(anonymous.status, 401);

  const denied = await apiRequest('/api/admin/overview', { cookie: outsider.cookie });
  assert.equal(denied.status, 403);

  const overviewResponse = await apiRequest('/api/admin/overview', { cookie: inviter.cookie });
  assert.equal(overviewResponse.status, 200);
  const overview = await responseJson(overviewResponse);
  assert.equal(overview.system.database, process.env.TEST_SERVER_DATABASE_URL ? 'postgres' : 'sqlite');
  assert.equal(overview.system.savedMessages, 0);
  assert.equal(overview.users.find((account) => account.id === inviter.user.id).role, 'admin');
  assert.ok(Array.isArray(overview.auditEvents));
  assert.equal((await apiRequest('/api/admin/messages', { cookie: outsider.cookie })).status, 403);
  assert.equal((await apiRequest('/api/admin/messages?page=0', { cookie: inviter.cookie })).status, 400);

  const target = await createTestAccount('managed-user');
  const promotion = await apiRequest(`/api/admin/users/${target.user.id}`, {
    method: 'PATCH',
    cookie: inviter.cookie,
    body: { role: 'admin' },
  });
  assert.equal(promotion.status, 200);
  assert.equal((await responseJson(promotion)).user.role, 'admin');

  const suspension = await apiRequest(`/api/admin/users/${target.user.id}`, {
    method: 'PATCH',
    cookie: inviter.cookie,
    body: { status: 'suspended' },
  });
  assert.equal(suspension.status, 200);
  assert.equal((await responseJson(suspension)).user.status, 'suspended');
  const revokedSession = await apiRequest('/api/auth/session', { cookie: target.cookie });
  assert.equal((await responseJson(revokedSession)).user, null);

  const restore = await apiRequest(`/api/admin/users/${target.user.id}`, {
    method: 'PATCH',
    cookie: inviter.cookie,
    body: { status: 'active' },
  });
  assert.equal(restore.status, 200);

  const selfDemotion = await apiRequest(`/api/admin/users/${inviter.user.id}`, {
    method: 'PATCH',
    cookie: inviter.cookie,
    body: { role: 'user' },
  });
  assert.equal(selfDemotion.status, 400);

  const latest = await responseJson(await apiRequest('/api/admin/overview', { cookie: inviter.cookie }));
  assert.ok(latest.auditEvents.some((event) => event.event === 'admin_user_role_changed'));
  assert.ok(latest.auditEvents.some((event) => event.event === 'admin_user_status_changed'));
});

test('email accounts use persistent sessions and reject invalid credentials', async () => {
  const email = uniqueEmail('register');
  const registerResponse = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { email, username: 'Mina Garden', password: PASSWORD },
  });
  assert.equal(registerResponse.status, 201);
  const registerCookie = registerResponse.headers.get('set-cookie');
  assert.match(registerCookie, /HttpOnly/i);
  assert.match(registerCookie, /SameSite=Strict/i);
  const registered = await responseJson(registerResponse);
  assert.equal(registered.user.email, email);
  assert.equal(Object.prototype.hasOwnProperty.call(registered.user, 'password'), false);

  const sessionResponse = await apiRequest('/api/auth/session', {
    cookie: registerCookie.split(';')[0],
  });
  assert.equal((await responseJson(sessionResponse)).user.id, registered.user.id);

  const invalidPassword = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: { email: uniqueEmail('weak'), username: 'Weak Password', password: 'short' },
  });
  assert.equal(invalidPassword.status, 400);

  const invalidLogin = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password: 'incorrect-password' },
  });
  assert.equal(invalidLogin.status, 401);
  assert.equal((await responseJson(invalidLogin)).error, 'Email or password is incorrect.');

  const loginResponse = await apiRequest('/api/auth/login', {
    method: 'POST',
    body: { email, password: PASSWORD },
  });
  assert.equal(loginResponse.status, 200);
  const loginCookie = loginResponse.headers.get('set-cookie').split(';')[0];

  const logoutResponse = await apiRequest('/api/auth/logout', {
    method: 'POST',
    cookie: loginCookie,
    body: {},
  });
  assert.equal(logoutResponse.status, 204);
  const loggedOut = await apiRequest('/api/auth/session', { cookie: loginCookie });
  assert.equal((await responseJson(loggedOut)).user, null);
});

test('contact invitations are private, accepted explicitly, and can onboard an invited email', async () => {
  await acceptContactInvitation(inviter, recipient);

  const ownerContacts = await responseJson(await apiRequest('/api/contacts', { cookie: inviter.cookie }));
  const recipientContacts = await responseJson(await apiRequest('/api/contacts', { cookie: recipient.cookie }));
  const outsiderContacts = await responseJson(await apiRequest('/api/contacts', { cookie: outsider.cookie }));
  assert.deepEqual(ownerContacts.contacts.map((contact) => contact.id), [recipient.user.id]);
  assert.deepEqual(recipientContacts.contacts.map((contact) => contact.id), [inviter.user.id]);
  assert.deepEqual(outsiderContacts.contacts, []);

  const publicDirectory = await apiRequest('/api/users', { cookie: outsider.cookie });
  assert.equal(publicDirectory.status, 404);

  const newEmail = uniqueEmail('invited');
  const inviteResponse = await apiRequest('/api/contact-invitations', {
    method: 'POST',
    cookie: inviter.cookie,
    body: { email: newEmail },
  });
  assert.equal(inviteResponse.status, 201);
  const created = await responseJson(inviteResponse);
  const inviteToken = new URL(created.invitation.link, baseUrl).searchParams.get('invite');
  assert.ok(inviteToken);

  const registration = await apiRequest('/api/auth/register', {
    method: 'POST',
    body: {
      email: newEmail,
      username: 'Invitee',
      password: PASSWORD,
      invitationToken: inviteToken,
    },
  });
  assert.equal(registration.status, 201);
  const invitee = await responseJson(registration);
  const newInviteeCookie = registration.headers.get('set-cookie').split(';')[0];
  const connectedContacts = await responseJson(await apiRequest('/api/contacts', {
    cookie: newInviteeCookie,
  }));
  assert.equal(connectedContacts.contacts[0].id, inviter.user.id);

  const crossOriginRequest = await apiRequest('/api/auth/login', {
    method: 'POST',
    origin: 'https://attacker.example',
    body: { email: newEmail, password: PASSWORD },
  });
  assert.equal(crossOriginRequest.status, 403);

  const sameOriginRequest = await apiRequest('/api/auth/login', {
    method: 'POST',
    origin: baseUrl,
    body: { email: newEmail, password: PASSWORD },
  });
  assert.equal(sameOriginRequest.status, 200);

  const forwardedRequest = await apiRequest('/api/auth/login', {
    method: 'POST',
    origin: `https://${new URL(baseUrl).host}`,
    headers: {
      'X-Forwarded-Proto': 'https',
    },
    body: { email: newEmail, password: PASSWORD },
  });
  assert.equal(forwardedRequest.status, 200);
  assert.ok(invitee.user.id);
});

test('socket access is authenticated and contact-scoped; messages persist and admins can review them', async () => {
  const guest = connectClient(baseUrl, { transports: ['websocket'] });
  const authError = await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Unauthenticated socket was accepted')), 3000);
    guest.once('connect_error', (error) => {
      clearTimeout(timeout);
      resolve(error);
    });
  });
  assert.match(authError.message, /Authentication required/);
  guest.disconnect();

  const owner = await connectChatUser(inviter);
  const contact = await connectChatUser(recipient);
  const stranger = await connectChatUser(outsider);
  try {
    const deniedConversation = await emitWithAck(stranger, 'open_conversation', {
      recipientId: inviter.user.id,
    });
    assert.equal(deniedConversation.success, false);

    const contactReady = waitForEvent(contact, 'private_message');
    const sent = await emitWithAck(owner, 'message', {
      recipientId: recipient.user.id,
      text: 'A temporary hello',
    });
    assert.equal(sent.success, true);
    assert.equal((await contactReady).text, 'A temporary hello');
    const adminPage = await responseJson(await apiRequest('/api/admin/messages', {
      cookie: inviter.cookie,
    }));
    assert.equal(adminPage.total, 1);
    assert.equal(adminPage.messages[0].text, 'A temporary hello');
    assert.equal(adminPage.messages[0].senderName, inviter.user.username);

    owner.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 50));
    const reconnectingOwner = await connectChatUser(inviter);
    try {
      const history = await emitWithAck(reconnectingOwner, 'open_conversation', {
        recipientId: recipient.user.id,
      });
      assert.equal(history.success, true);
      assert.equal(history.history.length, 1);
      assert.equal(history.history[0].text, 'A temporary hello');
      const overview = await responseJson(await apiRequest('/api/admin/overview', {
        cookie: inviter.cookie,
      }));
      assert.equal(overview.system.savedMessages, 1);
      assert.ok(overview.auditEvents.some((event) => event.event === 'message_sent'));
      assert.ok(overview.auditEvents.some((event) => event.event === 'admin_messages_viewed'));
    } finally {
      reconnectingOwner.disconnect();
    }
  } finally {
    contact.disconnect();
    stranger.disconnect();
  }
});

test('authenticated contacts can relay video-call offers, answers, and ICE candidates', async () => {
  const caller = await connectChatUser(inviter);
  const callee = await connectChatUser(recipient);
  try {
    const incomingCall = waitForEvent(callee, 'incoming_call');
    const offer = { type: 'offer', sdp: 'video-offer' };
    const startResponse = await emitWithAck(caller, 'call_start', {
      recipientId: recipient.user.id,
      offer,
      mediaType: 'video',
    });
    const incoming = await incomingCall;
    assert.equal(startResponse.success, true);
    assert.equal(incoming.callId, startResponse.callId);
    assert.equal(incoming.caller.username, inviter.user.username);
    assert.equal(incoming.mediaType, 'video');

    const busy = await emitWithAck(callee, 'call_start', {
      recipientId: inviter.user.id,
      offer,
      mediaType: 'audio',
    });
    assert.equal(busy.success, false);

    const callerAnswer = waitForEvent(caller, 'call_answered');
    const answer = { type: 'answer', sdp: 'video-answer' };
    const answerResponse = await emitWithAck(callee, 'call_answer', {
      callId: incoming.callId,
      answer,
    });
    assert.equal(answerResponse.success, true);
    assert.deepEqual((await callerAnswer).answer, answer);

    const receivedCandidate = waitForEvent(callee, 'call_ice_candidate');
    const candidate = { candidate: 'candidate:1 1 UDP 1 127.0.0.1 5000 typ host' };
    const candidateResponse = await emitWithAck(caller, 'call_ice_candidate', {
      callId: incoming.callId,
      candidate,
    });
    assert.equal(candidateResponse.success, true);
    assert.deepEqual((await receivedCandidate).candidate, candidate);

    const endEvent = waitForEvent(callee, 'call_ended');
    const endResponse = await emitWithAck(caller, 'call_end', {
      callId: incoming.callId,
      reason: 'ended',
    });
    assert.equal(endResponse.success, true);
    assert.deepEqual(await endEvent, { callId: incoming.callId, reason: 'ended' });
  } finally {
    caller.disconnect();
    callee.disconnect();
  }
});

test('RTC configuration returns environment-provided TURN credentials only to signed-in users', async () => {
  const unauthenticated = await apiRequest('/api/rtc-config');
  assert.equal(unauthenticated.status, 401);

  const response = await apiRequest('/api/rtc-config', { cookie: inviter.cookie });
  assert.equal(response.status, 200);
  const config = await responseJson(response);
  assert.equal(config.turnConfigured, true);
  assert.deepEqual(config.iceServers, [
    { urls: ['stun:stun.example.test:19302'] },
    {
      urls: ['turn:turn.example.test:3478?transport=udp', 'turns:turn.example.test:5349'],
      username: 'test-user',
      credential: 'test-credential',
    },
  ]);
});

test('HTTPS startup requires both certificate and key paths', () => {
  const result = spawnSync(process.execPath, ['-e', "require('./server')"], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    env: {
      ...process.env,
      DATABASE_PATH: ':memory:',
      HTTPS_CERT_PATH: 'dev-cert.pem',
      HTTPS_KEY_PATH: '',
    },
  });
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Set both HTTPS_CERT_PATH and HTTPS_KEY_PATH/);
});
