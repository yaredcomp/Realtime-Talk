const crypto = require('node:crypto');
const { OAuth2Client } = require('google-auth-library');

const GOOGLE_OAUTH_STATE_TTL_MS = 10 * 60 * 1000;

function getGoogleOAuthConfig(env = process.env) {
  const clientId = env.GOOGLE_CLIENT_ID || '';
  const clientSecret = env.GOOGLE_CLIENT_SECRET || '';
  const redirectUri = env.GOOGLE_REDIRECT_URI || '';
  const configuredValues = [clientId, clientSecret, redirectUri].filter(Boolean).length;
  if (configuredValues > 0 && configuredValues < 3) {
    throw new Error('Set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REDIRECT_URI together');
  }
  if (!configuredValues) return null;

  let redirectUrl;
  try {
    redirectUrl = new URL(redirectUri);
  } catch {
    throw new Error('GOOGLE_REDIRECT_URI must be an absolute URL');
  }
  if (
    redirectUrl.username
    || redirectUrl.password
    || redirectUrl.search
    || redirectUrl.hash
    || redirectUrl.pathname !== '/api/auth/google/callback'
    || (env.NODE_ENV === 'production' && redirectUrl.protocol !== 'https:')
  ) {
    throw new Error('GOOGLE_REDIRECT_URI must be the callback URL and use HTTPS in production');
  }

  return { clientId, clientSecret, redirectUri };
}

function createGoogleOAuthClient(config) {
  return config
    ? new OAuth2Client(config.clientId, config.clientSecret, config.redirectUri)
    : null;
}

function safeEqual(first, second) {
  if (typeof first !== 'string' || typeof second !== 'string') return false;
  const firstBuffer = Buffer.from(first);
  const secondBuffer = Buffer.from(second);
  return firstBuffer.length === secondBuffer.length
    && crypto.timingSafeEqual(firstBuffer, secondBuffer);
}

async function createGoogleAuthorization(client) {
  const { codeVerifier, codeChallenge } = await client.generateCodeVerifierAsync();
  const state = crypto.randomBytes(32).toString('base64url');
  const nonce = crypto.randomBytes(32).toString('base64url');
  const url = client.generateAuthUrl({
    scope: ['openid', 'email', 'profile'],
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  return { url, state, nonce, codeVerifier };
}

async function verifyGoogleAuthorization(client, clientId, { code, codeVerifier, nonce }) {
  const { tokens } = await client.getToken({ code, codeVerifier });
  if (!tokens.id_token) throw new Error('Google did not return an ID token');
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
  const payload = ticket.getPayload();
  if (
    !payload
    || !payload.sub
    || !payload.email
    || payload.email_verified !== true
    || !safeEqual(payload.nonce, nonce)
  ) {
    throw new Error('Google identity is missing verified claims');
  }
  return {
    email: payload.email,
    username: payload.name,
  };
}

module.exports = {
  GOOGLE_OAUTH_STATE_TTL_MS,
  createGoogleAuthorization,
  createGoogleOAuthClient,
  getGoogleOAuthConfig,
  safeEqual,
  verifyGoogleAuthorization,
};
