/**
 * Realtime Lab
 * Email-account chat and one-to-one WebRTC signaling server.
 */

const express = require('express');
const http = require('node:http');
const https = require('node:https');
const { Server } = require('socket.io');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const fs = require('node:fs');
require('dotenv').config();
const { PASSWORD_POLICY_MESSAGE } = require('./lib/password-policy');
const {
  AuthStore,
  AuthStoreError,
  normalizeEmail,
  PASSWORD_RESET_TTL_MS,
  SESSION_TTL_MS,
  hashToken,
} = require('./lib/auth-store');
const { PostgresAuthStore } = require('./lib/postgres-auth-store');
const {
  GOOGLE_OAUTH_STATE_TTL_MS,
  createGoogleAuthorization,
  createGoogleOAuthClient,
  getGoogleOAuthConfig,
  safeEqual,
  verifyGoogleAuthorization,
} = require('./lib/google-oauth');

const app = express();
const certPath = process.env.HTTPS_CERT_PATH;
const keyPath = process.env.HTTPS_KEY_PATH;
if (Boolean(certPath) !== Boolean(keyPath)) {
  throw new Error('Set both HTTPS_CERT_PATH and HTTPS_KEY_PATH to enable HTTPS');
}
const tlsOptions = certPath && keyPath
  ? {
    cert: fs.readFileSync(certPath),
    key: fs.readFileSync(keyPath),
  }
  : null;
const protocol = tlsOptions ? 'https' : 'http';
const cookieSecure = Boolean(tlsOptions)
  || process.env.SESSION_COOKIE_SECURE === 'true'
  || process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT || 3000);
if (!Number.isInteger(PORT) || PORT < 0 || PORT > 65535) {
  throw new Error('PORT must be an integer between 0 and 65535');
}
const HOST = '0.0.0.0';
const googleOAuthConfig = getGoogleOAuthConfig();
const googleOAuthClient = createGoogleOAuthClient(googleOAuthConfig);

function getPublicAppUrl(env = process.env) {
  const configuredUrl = env.PUBLIC_APP_URL;
  if (!configuredUrl) {
    if (env.NODE_ENV === 'production') {
      throw new Error('PUBLIC_APP_URL is required in production');
    }
    const address = server.address();
    const port = address && typeof address === 'object' ? address.port : PORT;
    return `${protocol}://localhost:${port}`;
  }

  let url;
  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error('PUBLIC_APP_URL must be an absolute URL');
  }
  if (
    url.username
    || url.password
    || url.pathname !== '/'
    || url.search
    || url.hash
    || (env.NODE_ENV === 'production' && url.protocol !== 'https:')
  ) {
    throw new Error('PUBLIC_APP_URL must be an origin and use HTTPS in production');
  }
  return url.origin;
}

function getResendConfig(env = process.env) {
  const apiKey = env.RESEND_API_KEY || '';
  const from = env.RESEND_FROM_EMAIL || '';
  const configuredValues = [apiKey, from].filter(Boolean).length;
  if (configuredValues > 0 && configuredValues < 2) {
    throw new Error('Set RESEND_API_KEY and RESEND_FROM_EMAIL together');
  }
  if (!configuredValues) return null;
  return { apiKey, from };
}

if (process.env.NODE_ENV === 'production') {
  getPublicAppUrl();
  if (!getResendConfig()) {
    throw new Error('Configure RESEND_API_KEY and RESEND_FROM_EMAIL in production');
  }
}

function readUrlList(variable, fallback = []) {
  const value = process.env[variable];
  if (value === undefined) return fallback;
  return value.split(',').map((url) => url.trim()).filter(Boolean);
}

const stunUrls = readUrlList('STUN_URLS', ['stun:stun.l.google.com:19302']);
const turnUrls = readUrlList('TURN_URLS');
const turnUsername = process.env.TURN_USERNAME || '';
const turnCredential = process.env.TURN_CREDENTIAL || '';
if (Boolean(turnUrls.length) !== Boolean(turnUsername && turnCredential)) {
  throw new Error('Set TURN_URLS, TURN_USERNAME, and TURN_CREDENTIAL together');
}
if (Boolean(turnUsername) !== Boolean(turnCredential)) {
  throw new Error('Set both TURN_USERNAME and TURN_CREDENTIAL');
}
if (stunUrls.some((url) => !/^(stun|stuns):/i.test(url))) {
  throw new Error('STUN_URLS may contain only stun: or stuns: URLs');
}
if (turnUrls.some((url) => !/^(turn|turns):/i.test(url))) {
  throw new Error('TURN_URLS may contain only turn: or turns: URLs');
}

const iceServers = [];
if (stunUrls.length) iceServers.push({ urls: stunUrls });
if (turnUrls.length) {
  iceServers.push({
    urls: turnUrls,
    username: turnUsername,
    credential: turnCredential,
  });
}

if (process.env.NODE_ENV === 'production' && !process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required in production; configure PostgreSQL');
}

const authStore = process.env.DATABASE_URL
  ? new PostgresAuthStore()
  : new AuthStore();
const adminEmails = new Set(
  (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
);
const server = tlsOptions
  ? https.createServer(tlsOptions, app)
  : http.createServer(app);
const io = new Server(server, {
  allowEIO3: true,
  connectTimeout: 20000,
  maxHttpBufferSize: 64 * 1024,
  pingInterval: 25000,
  pingTimeout: 20000,
});

const startedAt = Date.now();
const SESSION_COOKIE = 'realtime_session';
const GOOGLE_STATE_COOKIE = 'realtime_google_oauth';
const GOOGLE_STATE_COOKIE_PATH = '/api/auth/google';
const knownSocketEvents = new Set([
  'join',
  'open_conversation',
  'message',
  'edit_message',
  'typing',
  'stop_typing',
  'call_start',
  'call_answer',
  'call_ice_candidate',
  'call_end',
]);
const knownHttpMethods = new Set([
  'GET',
  'HEAD',
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
  'OPTIONS',
]);
const metrics = {
  httpRequests: new Map(),
  httpRequestDurationMsCount: 0,
  httpRequestDurationMsSum: 0,
  socketConnections: 0,
  socketDisconnects: 0,
  socketEvents: new Map(),
  messages: 0,
  rejectedEvents: 0,
};
const conversations = new Map();
const MAX_HISTORY = 500;
const activeCalls = new Map();
const callByUser = new Map();
const users = new Map();
const authAttempts = new Map();
let shuttingDown = false;

const AUTH_STORE_ERRORS = {
  INVALID_EMAIL: [400, 'Enter a valid email address.'],
  INVALID_USERNAME: [400, 'Display name must be 1 to 30 characters.'],
  INVALID_PASSWORD: [400, PASSWORD_POLICY_MESSAGE],
  PASSWORD_MISMATCH: [400, 'The passwords do not match.'],
  INVALID_RESET_TOKEN: [400, 'This reset link is invalid or has expired. Request a new one.'],
  EMAIL_EXISTS: [409, 'An account already uses this email address.'],
  INVALID_INVITATION: [400, 'This invitation link is invalid or has expired.'],
  INVITATION_EMAIL_MISMATCH: [400, 'Use the email address this invitation was sent to.'],
  INVITATION_ALREADY_CLAIMED: [409, 'This invitation has already been used.'],
  INVITATION_NOT_FOR_USER: [403, 'This invitation is for another account.'],
  INVITE_SELF: [400, 'You cannot invite your own email address.'],
  ALREADY_CONTACTS: [409, 'You are already connected with this person.'],
  INVALID_ROLE: [400, 'Choose a valid user role.'],
  INVALID_STATUS: [400, 'Choose a valid account status.'],
  LAST_ADMIN: [409, 'Keep at least one active administrator account.'],
};

function log(level, event, details = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...details,
  };
  process.stdout.write(`${JSON.stringify(entry)}\n`);
}

function getLocalIP() {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const iface = interfaces[name];
    if (!iface) continue;
    for (const addr of iface) {
      if (addr.family === 'IPv4' && !addr.internal) return addr.address;
    }
  }
  return 'localhost';
}

function getUserRoom(userId) {
  return `user:${userId}`;
}

function readCookie(header, name) {
  if (typeof header !== 'string') return null;
  for (const item of header.split(';')) {
    const separator = item.indexOf('=');
    if (separator < 0 || item.slice(0, separator).trim() !== name) continue;
    try {
      return decodeURIComponent(item.slice(separator + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function getOnlineUserIds() {
  return new Set(Array.from(users.values(), (user) => user.id));
}

function publicAccount(user) {
  if (!user) return null;
  return {
    ...user,
    role: adminEmails.has(user.email.toLowerCase()) ? 'admin' : user.role,
  };
}

function isAdmin(user) {
  return user.role === 'admin' || adminEmails.has(user.email.toLowerCase());
}

function getBackgroundErrorLogger(event, socketId) {
  return (error) => {
    log('error', event, {
      ...(socketId ? { socketId } : {}),
      error: error.name || 'Error',
    });
  };
}

async function getContactUsers(userId) {
  const onlineUserIds = getOnlineUserIds();
  const contacts = await authStore.getContacts(userId);
  return contacts.map((contact) => ({
    ...contact,
    isOnline: onlineUserIds.has(contact.id),
  }));
}

function emitToUser(userId, event, payload) {
  io.to(getUserRoom(userId)).emit(event, payload);
}

async function notifyContactUsers(userId) {
  const contacts = await authStore.getContacts(userId);
  for (const contact of contacts) {
    emitToUser(contact.id, 'user_list', await getContactUsers(contact.id));
  }
}

function notifyInvitationChange(userId) {
  emitToUser(userId, 'contact_invitation_updated', {});
}

function createUserMessage(userId, username, recipientId, text) {
  return {
    id: crypto.randomUUID(),
    userId,
    username,
    recipientId,
    text,
    type: 'user',
    timestamp: new Date().toISOString(),
    status: 'sent',
  };
}

function getConversationId(firstUserId, secondUserId) {
  return [firstUserId, secondUserId].sort().join(':');
}

function respond(callback, response) {
  if (!response.success) metrics.rejectedEvents += 1;
  if (typeof callback === 'function') callback(response);
}

function onSocket(socket, event, handler) {
  socket.on(event, (...args) => {
    Promise.resolve()
      .then(() => handler(...args))
      .catch((error) => {
        log('error', 'socket_event_failed', {
          event,
          socketId: socket.id,
          error: error.name || 'Error',
        });
        const callback = args.find((argument) => typeof argument === 'function');
        if (callback) {
          respond(callback, { success: false, error: 'The request could not be completed.' });
        } else {
          socket.emit('server_error', { error: 'The request could not be completed.' });
        }
      });
  });
}

function formatMetric(name, help, type, value) {
  return `# HELP ${name} ${help}\n# TYPE ${name} ${type}\n${value}\n`;
}

function getHealth() {
  const retainedMessages = Array.from(conversations.values())
    .reduce((total, history) => total + history.length, 0);

  return {
    status: server.listening && !shuttingDown ? 'ok' : 'unavailable',
    database: authStore.provider,
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    users: getOnlineUserIds().size,
    activeConversations: conversations.size,
    activeCalls: activeCalls.size,
    messages: retainedMessages,
    messagesTotal: metrics.messages,
    timestamp: new Date().toISOString(),
  };
}

function getMetrics() {
  const lines = [
    formatMetric(
      'websocket_example_http_requests_total',
      'Total HTTP requests, grouped by method and response status.',
      'counter',
      Array.from(metrics.httpRequests.entries()).map(([key, count]) => {
        const [method, status] = key.split(':');
        return `websocket_example_http_requests_total{method="${method}",status="${status}"} ${count}`;
      }).join('\n')
    ),
    formatMetric(
      'websocket_example_http_request_duration_ms',
      'HTTP request duration in milliseconds, exposed as count and sum.',
      'summary',
      [
        `websocket_example_http_request_duration_ms_count ${metrics.httpRequestDurationMsCount}`,
        `websocket_example_http_request_duration_ms_sum ${metrics.httpRequestDurationMsSum.toFixed(2)}`,
      ].join('\n')
    ),
    formatMetric(
      'websocket_example_socket_connections_total',
      'Total Socket.IO connections since process start.',
      'counter',
      `websocket_example_socket_connections_total ${metrics.socketConnections}`
    ),
    formatMetric(
      'websocket_example_socket_disconnects_total',
      'Total Socket.IO disconnects since process start.',
      'counter',
      `websocket_example_socket_disconnects_total ${metrics.socketDisconnects}`
    ),
    formatMetric(
      'websocket_example_socket_events_total',
      'Total accepted socket client event dispatches by event name.',
      'counter',
      Array.from(metrics.socketEvents.entries()).map(([event, count]) =>
        `websocket_example_socket_events_total{event="${event}"} ${count}`
      ).join('\n')
    ),
    formatMetric(
      'websocket_example_active_users',
      'Number of currently online accounts.',
      'gauge',
      `websocket_example_active_users ${getOnlineUserIds().size}`
    ),
    formatMetric(
      'websocket_example_active_conversations',
      'Number of conversation histories cached in process memory.',
      'gauge',
      `websocket_example_active_conversations ${conversations.size}`
    ),
    formatMetric(
      'websocket_example_messages_total',
      'Total accepted chat messages since process start.',
      'counter',
      `websocket_example_messages_total ${metrics.messages}`
    ),
    formatMetric(
      'websocket_example_rejected_events_total',
      'Total rejected client actions since process start.',
      'counter',
      `websocket_example_rejected_events_total ${metrics.rejectedEvents}`
    ),
    formatMetric(
      'process_resident_memory_bytes',
      'Resident memory size in bytes.',
      'gauge',
      `process_resident_memory_bytes ${process.memoryUsage().rss}`
    ),
    formatMetric(
      'process_heap_used_bytes',
      'Process heap used in bytes.',
      'gauge',
      `process_heap_used_bytes ${process.memoryUsage().heapUsed}`
    ),
    formatMetric(
      'process_uptime_seconds',
      'Process uptime in seconds.',
      'gauge',
      `process_uptime_seconds ${process.uptime().toFixed(2)}`
    ),
  ];
  return lines.join('');
}

function sendSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: 'strict',
    path: '/',
    maxAge: SESSION_TTL_MS,
  });
}

function clearGoogleOAuthCookie(res) {
  res.clearCookie(GOOGLE_STATE_COOKIE, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: 'lax',
    path: GOOGLE_STATE_COOKIE_PATH,
  });
}

async function sendPasswordResetEmail(to, token) {
  const config = getResendConfig();
  if (!config) throw new Error('Password recovery requires Resend configuration');
  const resetUrl = new URL(getPublicAppUrl());
  resetUrl.hash = new URLSearchParams({ reset: token }).toString();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: config.from,
      to: [to],
      subject: 'Reset your Realtime Lab password',
      text: [
        'If you have a Realtime Lab account for this email address, use this link to reset its password:',
        '',
        resetUrl.href,
        '',
        `This link expires in ${PASSWORD_RESET_TTL_MS / 60000} minutes and can only be used once. If you did not request a reset, ignore this email.`,
      ].join('\n'),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    const error = new Error(`Resend email request failed with status ${response.status}`);
    error.status = response.status;
    throw error;
  }
}

async function requireAuthentication(req, res, next) {
  const token = readCookie(req.headers.cookie, SESSION_COOKIE);
  const user = await authStore.getSession(token);
  if (!user) {
    res.status(401).json({ error: 'Sign in to continue.' });
    return;
  }
  req.user = publicAccount(user);
  next();
}

function requireAdmin(req, res, next) {
  if (!isAdmin(req.user)) {
    res.status(403).json({ error: 'Administrator access is required.' });
    return;
  }
  next();
}

function apiHandler(handler) {
  return async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof AuthStoreError) {
        const [status, message] = AUTH_STORE_ERRORS[error.code] || [400, 'The request could not be completed.'];
        res.status(status).json({ error: message });
        return;
      }
      next(error);
    }
  };
}

function limitAuthAttempts(req, res, next) {
  const now = Date.now();
  const key = req.ip || req.socket.remoteAddress || 'unknown';
  let attempt = authAttempts.get(key);
  if (!attempt || attempt.resetAt <= now) {
    attempt = { count: 0, resetAt: now + 15 * 60 * 1000 };
    authAttempts.set(key, attempt);
  }
  if (attempt.count >= 10) {
    res.set('Retry-After', String(Math.ceil((attempt.resetAt - now) / 1000)));
    res.status(429).json({ error: 'Too many attempts. Wait a few minutes and try again.' });
    return;
  }
  attempt.count += 1;
  next();
}

app.disable('x-powered-by');
if (process.env.TRUST_PROXY === 'true') app.set('trust proxy', 1);
app.use((req, res, next) => {
  const requestId = crypto.randomUUID();
  const start = process.hrtime.bigint();
  const requestPath = req.originalUrl.split('?')[0];
  res.setHeader('X-Request-Id', requestId);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), geolocation=()');
  if (cookieSecure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1e6;
    const metricMethod = knownHttpMethods.has(req.method) ? req.method : 'OTHER';
    const key = `${metricMethod}:${res.statusCode}`;
    metrics.httpRequests.set(key, (metrics.httpRequests.get(key) || 0) + 1);
    metrics.httpRequestDurationMsCount += 1;
    metrics.httpRequestDurationMsSum += durationMs;
    log(res.statusCode >= 500 ? 'error' : 'info', 'http_request', {
      requestId,
      method: req.method,
      path: requestPath,
      status: res.statusCode,
      durationMs: Number(durationMs.toFixed(2)),
    });
  });
  next();
});

app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
    const origin = req.get('origin');
    if (origin) {
      let originUrl;
      try {
        originUrl = new URL(origin);
      } catch {
        res.status(403).json({ error: 'This request origin is not allowed.' });
        return;
      }
      if (
        originUrl.host.toLowerCase() !== String(req.get('host')).toLowerCase()
        || originUrl.protocol !== `${req.protocol}:`
      ) {
        res.status(403).json({ error: 'This request origin is not allowed.' });
        return;
      }
    }
  }
  next();
});
app.use('/api', express.json({ limit: '16kb' }));

app.get('/health', (req, res) => {
  const health = getHealth();
  res.set('Cache-Control', 'no-store');
  res.status(health.status === 'ok' ? 200 : 503).json(health);
});

app.get('/healthz', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/readyz', apiHandler(async (req, res) => {
  let databaseReady = false;
  try {
    databaseReady = await authStore.isReady();
  } catch (error) {
    log('error', 'readiness_database_failed', { error: error.name || 'Error' });
  }
  const ready = server.listening && !shuttingDown && databaseReady;
  res.set('Cache-Control', 'no-store');
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'not_ready',
    database: databaseReady ? authStore.provider : 'unavailable',
    timestamp: new Date().toISOString(),
  });
}));

app.get('/metrics', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.type('text/plain; version=0.0.4; charset=utf-8').send(getMetrics());
});

app.get('/api/auth/session', apiHandler(async (req, res) => {
  const token = readCookie(req.headers.cookie, SESSION_COOKIE);
  res.json({
    user: publicAccount(await authStore.getSession(token)),
    providers: { google: Boolean(googleOAuthClient) },
  });
}));

app.post('/api/auth/register', limitAuthAttempts, apiHandler(async (req, res) => {
  if (
    !req.body
    || typeof req.body.password !== 'string'
    || req.body.password !== req.body.confirmPassword
  ) {
    throw new AuthStoreError('PASSWORD_MISMATCH');
  }
  const result = await authStore.createUser({
    email: req.body && req.body.email,
    username: req.body && req.body.username,
    password: req.body && req.body.password,
    invitationToken: req.body && req.body.invitationToken,
  });
  const session = await authStore.createSession(result.user.id);
  await authStore.recordAudit({ actorId: result.user.id, event: 'account_registered' });
  sendSessionCookie(res, session.token);
  if (result.acceptedInviteFrom) await notifyContactUsers(result.acceptedInviteFrom);
  res.status(201).json({ user: publicAccount(result.user) });
}));

app.post('/api/auth/login', limitAuthAttempts, apiHandler(async (req, res) => {
  const user = await authStore.verifyCredentials(
    req.body && req.body.email,
    req.body && req.body.password
  );
  if (!user) {
    await authStore.recordAudit({ event: 'login_rejected' });
    res.status(401).json({ error: 'Email or password is incorrect.' });
    return;
  }
  const session = await authStore.createSession(user.id);
  await authStore.recordAudit({ actorId: user.id, event: 'account_signed_in' });
  sendSessionCookie(res, session.token);
  res.json({ user: publicAccount(user) });
}));

app.get('/api/auth/google', apiHandler(async (req, res) => {
  if (!googleOAuthClient) {
    res.status(503).json({ error: 'Google sign-in is not configured.' });
    return;
  }
  const authorization = await createGoogleAuthorization(googleOAuthClient);
  const invitationToken = typeof req.query.invite === 'string'
    && req.query.invite.length <= 128
    ? req.query.invite
    : '';
  res.cookie(GOOGLE_STATE_COOKIE, JSON.stringify({
    state: authorization.state,
    nonce: authorization.nonce,
    codeVerifier: authorization.codeVerifier,
    invitationToken,
    createdAt: Date.now(),
  }), {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: 'lax',
    path: GOOGLE_STATE_COOKIE_PATH,
    maxAge: GOOGLE_OAUTH_STATE_TTL_MS,
  });
  res.redirect(302, authorization.url);
}));

app.get('/api/auth/google/callback', limitAuthAttempts, apiHandler(async (req, res) => {
  if (!googleOAuthClient || !googleOAuthConfig) {
    res.status(503).json({ error: 'Google sign-in is not configured.' });
    return;
  }
  let oauthState;
  try {
    oauthState = JSON.parse(readCookie(req.headers.cookie, GOOGLE_STATE_COOKIE) || '');
  } catch {
    clearGoogleOAuthCookie(res);
    res.status(400).json({ error: 'Google sign-in expired. Please try again.' });
    return;
  }
  clearGoogleOAuthCookie(res);

  const returnedState = typeof req.query.state === 'string' ? req.query.state : '';
  if (
    typeof req.query.error === 'string'
    || !oauthState
    || Date.now() - oauthState.createdAt > GOOGLE_OAUTH_STATE_TTL_MS
    || !safeEqual(oauthState.state, returnedState)
  ) {
    res.status(400).json({ error: 'Google sign-in expired. Please try again.' });
    return;
  }
  if (typeof req.query.code !== 'string' || !req.query.code) {
    res.status(400).json({ error: 'Google sign-in could not be completed.' });
    return;
  }

  const identity = await verifyGoogleAuthorization(
    googleOAuthClient,
    googleOAuthConfig.clientId,
    {
      code: req.query.code,
      codeVerifier: oauthState.codeVerifier,
      nonce: oauthState.nonce,
    }
  );
  const email = normalizeEmail(identity.email);
  let user = await authStore.getUserByEmail(email);
  if (!user) {
    const username = (typeof identity.username === 'string' ? identity.username : '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 30) || email.split('@')[0].slice(0, 30) || 'Google user';
    try {
      const result = await authStore.createUser({
        email,
        username,
        password: `${crypto.randomBytes(32).toString('base64url')}aA0!`,
      });
      user = result.user;
      await authStore.recordAudit({ actorId: user.id, event: 'account_registered' });
    } catch (error) {
      if (!(error instanceof AuthStoreError) || error.code !== 'EMAIL_EXISTS') throw error;
      user = await authStore.getUserByEmail(email);
    }
  }
  if (!user || user.status !== 'active') {
    res.status(403).json({ error: 'This account cannot sign in.' });
    return;
  }

  const session = await authStore.createSession(user.id);
  await authStore.recordAudit({ actorId: user.id, event: 'account_signed_in' });
  sendSessionCookie(res, session.token);
  const redirectUrl = new URL(getPublicAppUrl());
  if (
    typeof oauthState.invitationToken === 'string'
    && oauthState.invitationToken.length >= 32
    && oauthState.invitationToken.length <= 128
  ) {
    redirectUrl.searchParams.set('invite', oauthState.invitationToken);
  }
  res.redirect(303, redirectUrl.href);
}));

app.post('/api/auth/forgot-password', limitAuthAttempts, apiHandler(async (req, res) => {
  if (!getResendConfig()) {
    res.status(503).json({ error: 'Password recovery is not available right now.' });
    return;
  }
  const email = normalizeEmail(req.body && req.body.email);
  const reset = await authStore.createPasswordResetToken(email);
  const token = reset ? reset.token : crypto.randomBytes(32).toString('base64url');
  try {
    await sendPasswordResetEmail(email, token);
  } catch (error) {
    log('error', 'password_reset_email_delivery_failed', {
      status: Number.isInteger(error.status) ? error.status : null,
      error: error.name || 'Error',
    });
    res.status(502).json({
      error: 'We could not send the password reset email. Check the Resend API key and verified sender address, then try again.',
    });
    return;
  }
  if (reset) {
    const user = await authStore.getUserByEmail(email);
    await authStore.recordAudit({
      actorId: user ? user.id : null,
      event: 'password_reset_requested',
    });
  }
  res.status(202).json({
    message: 'If an account exists for that email, a password reset link will arrive shortly.',
  });
}));

app.post('/api/auth/reset-password', limitAuthAttempts, apiHandler(async (req, res) => {
  if (
    !req.body
    || typeof req.body.password !== 'string'
    || req.body.password !== req.body.confirmPassword
  ) {
    throw new AuthStoreError('PASSWORD_MISMATCH');
  }
  const userId = await authStore.resetPassword(req.body.token, req.body.password);
  await authStore.recordAudit({
    actorId: userId,
    event: 'password_reset_completed',
  });
  res.json({ message: 'Your password has been updated. Sign in with your new password.' });
}));

app.post('/api/auth/logout', apiHandler(async (req, res) => {
  const token = readCookie(req.headers.cookie, SESSION_COOKIE);
  if (token) {
    const sessionHash = hashToken(token);
    const user = await authStore.getSession(token);
    await authStore.deleteSession(token);
    if (user) await authStore.recordAudit({ actorId: user.id, event: 'account_signed_out' });
    for (const socket of io.sockets.sockets.values()) {
      if (socket.data.sessionTokenHash === sessionHash) socket.disconnect(true);
    }
  }
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: 'strict',
    path: '/',
  });
  res.status(204).end();
}));

app.get('/api/contacts', requireAuthentication, apiHandler(async (req, res) => {
  res.json({ contacts: await getContactUsers(req.user.id) });
}));

app.get('/api/contact-invitations', requireAuthentication, apiHandler(async (req, res) => {
  res.json({ invitations: await authStore.listInvitations(req.user) });
}));

app.post('/api/contact-invitations', requireAuthentication, apiHandler(async (req, res) => {
  const invitation = await authStore.createInvitation(req.user, req.body && req.body.email);
  const invitee = await authStore.getUserByEmail(invitation.email);
  if (invitee) notifyInvitationChange(invitee.id);
  res.status(201).json({
    invitation: {
      id: invitation.id,
      email: invitation.email,
      username: invitation.username,
      expiresAt: invitation.expiresAt,
      link: `/?invite=${encodeURIComponent(invitation.token)}`,
    },
  });
}));

app.post('/api/contact-invitations/accept-token', requireAuthentication, apiHandler(async (req, res) => {
  const result = await authStore.acceptInvitationToken(req.body && req.body.token, req.user);
  await notifyContactUsers(req.user.id);
  await notifyContactUsers(result.inviterId);
  notifyInvitationChange(req.user.id);
  notifyInvitationChange(result.inviterId);
  res.json({ success: true, alreadyAccepted: Boolean(result.alreadyAccepted) });
}));

app.post('/api/contact-invitations/:id/accept', requireAuthentication, apiHandler(async (req, res) => {
  const result = await authStore.acceptInvitation(req.params.id, req.user);
  await notifyContactUsers(req.user.id);
  await notifyContactUsers(result.inviterId);
  notifyInvitationChange(req.user.id);
  notifyInvitationChange(result.inviterId);
  res.json({ success: true });
}));

app.post('/api/contact-invitations/:id/decline', requireAuthentication, apiHandler(async (req, res) => {
  const result = await authStore.declineInvitation(req.params.id, req.user);
  notifyInvitationChange(req.user.id);
  notifyInvitationChange(result.inviterId);
  res.json({ success: true });
}));

app.get('/api/rtc-config', requireAuthentication, (req, res) => {
  res.json({ iceServers, turnConfigured: turnUrls.length > 0 });
});

app.get('/api/admin/overview', requireAuthentication, requireAdmin, apiHandler(async (req, res) => {
  const [accountRows, recentEvents, savedMessages] = await Promise.all([
    authStore.listUsers(),
    authStore.listAuditEvents(50),
    authStore.countMessages(),
  ]);
  const accounts = accountRows.map(publicAccount);
  const health = getHealth();
  res.json({
    system: {
      status: health.status,
      database: health.database,
      uptimeSeconds: health.uptimeSeconds,
      onlineUsers: health.users,
      activeCalls: health.activeCalls,
      activeConversations: health.activeConversations,
      retainedMessages: health.messages,
      totalRequests: metrics.httpRequestDurationMsCount,
      socketConnections: metrics.socketConnections,
      rejectedSocketEvents: metrics.rejectedEvents,
      memoryBytes: process.memoryUsage().rss,
      savedMessages,
    },
    users: accounts,
    auditEvents: recentEvents,
  });
}));

app.get('/api/admin/messages', requireAuthentication, requireAdmin, apiHandler(async (req, res) => {
  const requestedPage = req.query.page === undefined ? '1' : req.query.page;
  if (typeof requestedPage !== 'string' || !/^\d+$/.test(requestedPage)) {
    res.status(400).json({ error: 'Page must be a positive whole number.' });
    return;
  }
  const requestedSearch = req.query.search === undefined ? '' : req.query.search;
  if (typeof requestedSearch !== 'string' || requestedSearch.length > 100) {
    res.status(400).json({ error: 'Search must be 100 characters or fewer.' });
    return;
  }
  const search = requestedSearch.trim();
  const page = Number(requestedPage);
  const requestedLimit = req.query.limit === undefined ? '5' : req.query.limit;
  if (
    typeof requestedLimit !== 'string'
    || !/^\d+$/.test(requestedLimit)
    || !Number.isSafeInteger(Number(requestedLimit))
    || Number(requestedLimit) < 1
    || Number(requestedLimit) > 50
  ) {
    res.status(400).json({ error: 'Page size must be a whole number between 1 and 50.' });
    return;
  }
  const pageSize = Number(requestedLimit);
  const offset = (page - 1) * pageSize;
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(offset)) {
    res.status(400).json({ error: 'Page must be a positive whole number.' });
    return;
  }

  await authStore.recordAudit({
    actorId: req.user.id,
    event: 'admin_messages_viewed',
    details: { page },
  });
  const result = await authStore.listMessages(pageSize, offset, search);
  res.json({
    page,
    pageSize,
    total: result.total,
    totalPages: Math.max(1, Math.ceil(result.total / pageSize)),
    search,
    messages: result.messages,
  });
}));

app.get('/api/admin/conversations/:userId/:peerId/export', requireAuthentication, requireAdmin, apiHandler(async (req, res) => {
  const { userId, peerId } = req.params;
  if (userId === peerId) {
    res.status(400).json({ error: 'Choose two different conversation participants.' });
    return;
  }
  const users = await authStore.listUsers();
  const usersById = new Map(users.map((user) => [user.id, user]));
  const firstUser = usersById.get(userId);
  const secondUser = usersById.get(peerId);
  if (!firstUser || !secondUser) {
    res.status(404).json({ error: 'One or both conversation participants could not be found.' });
    return;
  }
  const messages = await authStore.listConversationMessages(getConversationId(userId, peerId), null);
  await authStore.recordAudit({
    actorId: req.user.id,
    event: 'admin_conversation_viewed',
    details: { userIds: [userId, peerId], messageCount: messages.length },
  });
  res.json({
    participants: [
      { id: firstUser.id, username: firstUser.username },
      { id: secondUser.id, username: secondUser.username },
    ],
    messages,
  });
}));

app.patch('/api/admin/users/:id', requireAuthentication, requireAdmin, apiHandler(async (req, res) => {
  const body = req.body || {};
  const changesRole = Object.prototype.hasOwnProperty.call(body, 'role');
  const changesStatus = Object.prototype.hasOwnProperty.call(body, 'status');
  if (changesRole === changesStatus) {
    res.status(400).json({ error: 'Change either role or status in one request.' });
    return;
  }
  if (changesRole && !['user', 'admin'].includes(body.role)) {
    res.status(400).json({ error: 'Choose a valid user role.' });
    return;
  }
  if (changesStatus && !['active', 'suspended'].includes(body.status)) {
    res.status(400).json({ error: 'Choose a valid account status.' });
    return;
  }
  if (req.params.id === req.user.id && changesStatus && body.status !== 'active') {
    res.status(400).json({ error: 'You cannot suspend your own administrator account.' });
    return;
  }
  if (req.params.id === req.user.id && changesRole && body.role !== 'admin') {
    res.status(400).json({ error: 'You cannot remove your own administrator role.' });
    return;
  }

  const accountRows = await authStore.listUsers();
  const target = accountRows.find((account) => account.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  const removesActiveAdmin = isAdmin(target)
    && target.status === 'active'
    && ((changesRole && body.role !== 'admin') || (changesStatus && body.status !== 'active'));
  if (removesActiveAdmin) {
    const activeAdmins = accountRows.filter((account) => account.status === 'active' && isAdmin(account));
    if (activeAdmins.length <= 1) {
      res.status(409).json({ error: 'Keep at least one active administrator account.' });
      return;
    }
  }
  if (changesRole && adminEmails.has(target.email.toLowerCase()) && body.role !== 'admin') {
    res.status(409).json({ error: 'The configured bootstrap administrator cannot be demoted.' });
    return;
  }

  const updated = changesRole
    ? await authStore.setUserRole(target.id, body.role, req.user.id)
    : await authStore.setUserStatus(target.id, body.status, req.user.id);
  if (!updated) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  if (updated.status === 'suspended') {
    for (const socket of io.sockets.sockets.values()) {
      if (socket.data.authUser.id === updated.id) socket.disconnect(true);
    }
  }
  res.json({ user: publicAccount(updated) });
}));

app.delete('/api/admin/users/:id', requireAuthentication, requireAdmin, apiHandler(async (req, res) => {
  if (req.params.id === req.user.id) {
    res.status(400).json({ error: 'You cannot delete your own administrator account.' });
    return;
  }
  const accounts = await authStore.listUsers();
  const target = accounts.find((account) => account.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  if (adminEmails.has(target.email.toLowerCase())) {
    res.status(409).json({ error: 'The configured bootstrap administrator cannot be deleted.' });
    return;
  }
  if (
    target.status === 'active'
    && isAdmin(target)
    && accounts.filter((account) => account.status === 'active' && isAdmin(account)).length <= 1
  ) {
    res.status(409).json({ error: 'Keep at least one active administrator account.' });
    return;
  }
  const deleted = await authStore.deleteUser(target.id, req.user.id);
  if (!deleted) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.authUser.id === target.id) socket.disconnect(true);
  }
  res.json({ success: true });
}));

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use('/node_modules', express.static(path.join(__dirname, 'node_modules')));
app.use(express.static(path.join(__dirname, 'public')));

app.use((error, req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error.type === 'entity.too.large') {
    res.status(413).json({ error: 'Request body is too large.' });
    return;
  }
  if (error.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Request body must be valid JSON.' });
    return;
  }
  log('error', 'http_error', {
    requestId: res.getHeader('X-Request-Id'),
    path: req.originalUrl.split('?')[0],
    error: error.name || 'Error',
  });
  res.status(500).json({ error: 'The request could not be completed.' });
});

io.use(async (socket, next) => {
  try {
    const token = readCookie(socket.handshake.headers.cookie, SESSION_COOKIE);
    const user = await authStore.getSession(token);
    if (!user) {
      const error = new Error('Authentication required');
      error.data = { code: 'AUTH_REQUIRED' };
      next(error);
      return;
    }
    socket.data.authUser = publicAccount(user);
    socket.data.sessionTokenHash = hashToken(token);
    next();
  } catch (error) {
    log('error', 'socket_authentication_failed', { error: error.name || 'Error' });
    next(error);
  }
});

io.on('connection', (socket) => {
  metrics.socketConnections += 1;
  const account = socket.data.authUser;
  const user = {
    id: account.id,
    username: account.username,
  };
  users.set(socket.id, user);
  socket.join(getUserRoom(user.id));
  log('info', 'socket_connected', { socketId: socket.id, transport: socket.conn.transport.name });
  notifyContactUsers(user.id).catch(getBackgroundErrorLogger('contact_presence_update_failed', socket.id));

  socket.onAny((event) => {
    if (!knownSocketEvents.has(event)) return;
    metrics.socketEvents.set(event, (metrics.socketEvents.get(event) || 0) + 1);
  });

  onSocket(socket, 'join', async (_payload, callback) => {
    respond(callback, {
      success: true,
      user,
      users: await getContactUsers(user.id),
    });
  });

  onSocket(socket, 'open_conversation', async (payload, callback) => {
    const recipientId = payload && payload.recipientId;
    const recipient = (await authStore.getContacts(user.id)).find((contact) => contact.id === recipientId);
    if (!recipient) {
      respond(callback, { success: false, error: 'Choose someone in your contacts.' });
      return;
    }

    const conversationId = getConversationId(user.id, recipient.id);
    const online = getOnlineUserIds().has(recipient.id);
    const history = await authStore.listConversationMessages(conversationId);
    conversations.set(conversationId, history);
    respond(callback, {
      success: true,
      conversationId,
      user: { ...recipient, isOnline: online },
      history,
    });
  });

  onSocket(socket, 'message', async (payload, callback) => {
    const text = payload && payload.text;
    const recipientId = payload && payload.recipientId;
    const recipient = (await authStore.getContacts(user.id)).find((contact) => contact.id === recipientId);
    if (!recipient) {
      respond(callback, { success: false, error: 'Choose someone in your contacts.' });
      return;
    }
    if (typeof text !== 'string' || text.trim().length < 1) {
      respond(callback, { success: false, error: 'Message is empty' });
      return;
    }
    const trimmedText = text.trim();
    if (trimmedText.length > 1000) {
      respond(callback, { success: false, error: 'Message too long (max 1000 characters)' });
      return;
    }
    if (!getOnlineUserIds().has(recipient.id)) {
      respond(callback, { success: false, error: 'That person is offline.' });
      return;
    }

    const message = createUserMessage(user.id, user.username, recipient.id, trimmedText);
    const conversationId = getConversationId(user.id, recipient.id);
    message.conversationId = conversationId;
    await authStore.saveMessage(message);
    const history = conversations.get(conversationId) || [];
    history.push(message);
    if (history.length > MAX_HISTORY) history.shift();
    conversations.set(conversationId, history);
    metrics.messages += 1;

    emitToUser(user.id, 'private_message', message);
    emitToUser(recipient.id, 'private_message', message);
    respond(callback, { success: true, messageId: message.id });

    setTimeout(() => {
      message.status = 'delivered';
      emitToUser(user.id, 'message_status', { messageId: message.id, status: 'delivered' });
    }, 300).unref();
  });

  onSocket(socket, 'edit_message', async (payload, callback) => {
    const messageId = payload && payload.messageId;
    const text = payload && payload.text;
    if (typeof messageId !== 'string' || messageId.length > 128) {
      respond(callback, { success: false, error: 'Choose a valid message to edit.' });
      return;
    }
    if (typeof text !== 'string' || text.trim().length < 1) {
      respond(callback, { success: false, error: 'Message cannot be empty.' });
      return;
    }
    const trimmedText = text.trim();
    if (trimmedText.length > 1000) {
      respond(callback, { success: false, error: 'Message too long (max 1000 characters).' });
      return;
    }
    const updatedMessage = await authStore.updateMessage(messageId, user.id, trimmedText);
    if (!updatedMessage) {
      respond(callback, { success: false, error: 'You can only edit messages you sent.' });
      return;
    }
    emitToUser(user.id, 'message_edited', updatedMessage);
    if (updatedMessage.recipientId) {
      emitToUser(updatedMessage.recipientId, 'message_edited', updatedMessage);
    }
    respond(callback, { success: true });
  });

  onSocket(socket, 'typing', async (payload) => {
    const recipientId = payload && payload.recipientId;
    if (await authStore.areContacts(user.id, recipientId)) {
      emitToUser(recipientId, 'typing', { userId: user.id, username: user.username });
    }
  });

  onSocket(socket, 'stop_typing', async (payload) => {
    const recipientId = payload && payload.recipientId;
    if (await authStore.areContacts(user.id, recipientId)) {
      emitToUser(recipientId, 'stop_typing', { userId: user.id });
    }
  });

  onSocket(socket, 'call_start', async (payload, callback) => {
    const recipientId = payload && payload.recipientId;
    const recipient = (await authStore.getContacts(user.id)).find((contact) => contact.id === recipientId);
    const recipientSocketId = recipient && Array.from(users.entries())
      .find(([, onlineUser]) => onlineUser.id === recipient.id)?.[0];
    const offer = payload && payload.offer;
    const mediaType = payload && payload.mediaType !== undefined ? payload.mediaType : 'audio';

    if (!recipient || !recipientSocketId) {
      respond(callback, { success: false, error: 'That person is no longer available.' });
      return;
    }
    if (!offer || offer.type !== 'offer' || typeof offer.sdp !== 'string' || offer.sdp.length > 32768) {
      respond(callback, { success: false, error: 'A valid call offer is required.' });
      return;
    }
    if (mediaType !== 'audio' && mediaType !== 'video') {
      respond(callback, { success: false, error: 'Call type must be audio or video' });
      return;
    }
    if (callByUser.has(user.id) || callByUser.has(recipient.id)) {
      respond(callback, { success: false, error: 'You or that person is already on a call.' });
      return;
    }

    const callId = crypto.randomUUID();
    const call = {
      id: callId,
      callerId: user.id,
      recipientId: recipient.id,
      callerSocketId: socket.id,
      recipientSocketId,
      mediaType,
      status: 'ringing',
    };
    activeCalls.set(callId, call);
    callByUser.set(user.id, callId);
    callByUser.set(recipient.id, callId);
    respond(callback, { success: true, callId });
    io.to(recipientSocketId).emit('incoming_call', {
      callId,
      caller: user,
      offer,
      mediaType,
    });
  });

  socket.on('call_answer', (payload, callback) => {
    const call = activeCalls.get(payload && payload.callId);
    const answer = payload && payload.answer;
    if (
      !call
      || call.recipientId !== user.id
      || call.recipientSocketId !== socket.id
      || call.status !== 'ringing'
    ) {
      respond(callback, { success: false, error: 'This call is no longer available.' });
      return;
    }
    if (!answer || answer.type !== 'answer' || typeof answer.sdp !== 'string' || answer.sdp.length > 32768) {
      respond(callback, { success: false, error: 'A valid call answer is required.' });
      return;
    }
    call.status = 'active';
    io.to(call.callerSocketId).emit('call_answered', { callId: call.id, answer });
    respond(callback, { success: true });
  });

  socket.on('call_ice_candidate', (payload, callback) => {
    const call = activeCalls.get(payload && payload.callId);
    const candidate = payload && payload.candidate;
    if (
      !call
      || (call.callerSocketId !== socket.id && call.recipientSocketId !== socket.id)
    ) {
      respond(callback, { success: false, error: 'This call is no longer available.' });
      return;
    }
    if (
      !candidate
      || typeof candidate.candidate !== 'string'
      || candidate.candidate.length > 4096
    ) {
      respond(callback, { success: false, error: 'A valid ICE candidate is required.' });
      return;
    }
    const otherSocketId = call.callerSocketId === socket.id
      ? call.recipientSocketId
      : call.callerSocketId;
    io.to(otherSocketId).emit('call_ice_candidate', {
      callId: call.id,
      candidate,
    });
    respond(callback, { success: true });
  });

  socket.on('call_end', (payload, callback) => {
    const call = activeCalls.get(payload && payload.callId);
    if (!call || (call.callerSocketId !== socket.id && call.recipientSocketId !== socket.id)) {
      respond(callback, { success: false, error: 'This call is no longer available.' });
      return;
    }

    const reason = ['declined', 'busy', 'unavailable', 'failed'].includes(payload && payload.reason)
      ? payload.reason
      : 'ended';
    const otherSocketId = call.callerSocketId === socket.id
      ? call.recipientSocketId
      : call.callerSocketId;
    activeCalls.delete(call.id);
    callByUser.delete(call.callerId);
    callByUser.delete(call.recipientId);
    io.to(otherSocketId).emit('call_ended', { callId: call.id, reason });
    respond(callback, { success: true });
  });

  socket.on('disconnect', () => {
    metrics.socketDisconnects += 1;
    const activeCallId = callByUser.get(user.id);
    const activeCall = activeCallId && activeCalls.get(activeCallId);
    if (activeCall && (activeCall.callerSocketId === socket.id || activeCall.recipientSocketId === socket.id)) {
      const otherSocketId = activeCall.callerSocketId === socket.id
        ? activeCall.recipientSocketId
        : activeCall.callerSocketId;
      activeCalls.delete(activeCall.id);
      callByUser.delete(activeCall.callerId);
      callByUser.delete(activeCall.recipientId);
      io.to(otherSocketId).emit('call_ended', { callId: activeCall.id, reason: 'unavailable' });
    }

    users.delete(socket.id);
    notifyContactUsers(user.id).catch(getBackgroundErrorLogger('contact_presence_update_failed', socket.id));
    log('info', 'socket_disconnected', { socketId: socket.id, activeUsers: getOnlineUserIds().size });
  });
});

async function startServer(port = PORT, host = HOST) {
  if (typeof authStore.migrate === 'function') {
    await authStore.migrate();
  }
  await authStore.isReady();
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  const address = server.address();
  const actualPort = address && typeof address === 'object' ? address.port : port;
  const localIP = getLocalIP();
  log('info', 'server_listening', {
    host,
    port: actualPort,
    localUrl: `${protocol}://localhost:${actualPort}`,
    lanUrl: `${protocol}://${localIP}:${actualPort}`,
  });
  return server;
}

function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  log('info', 'server_shutdown_started', { signal });
  io.close(() => {
    Promise.resolve(authStore.close()).then(() => {
      log('info', 'server_shutdown_complete', { signal });
      process.exit(0);
    }).catch((error) => {
      log('error', 'server_shutdown_failed', { signal, error: error.name || 'Error' });
      process.exit(1);
    });
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

if (require.main === module) {
  startServer().catch((error) => {
    log('error', 'server_start_failed', { error: error.name || 'Error' });
    process.exitCode = 1;
  });
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = {
  server,
  io,
  app,
  authStore,
  getHealth,
  getMetrics,
  startServer,
};
