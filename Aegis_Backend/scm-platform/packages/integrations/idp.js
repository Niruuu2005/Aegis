/**
 * Lab IdP adapter — in-process OIDC-style code exchange.
 * Swap-ready for real OIDC/SAML later.
 */
const { randomBytes, createHash } = require('node:crypto');

const codes = new Map(); // code -> { subject, username, exp }

function startLogin({ redirectUri, state }) {
  const code = randomBytes(16).toString('hex');
  // Lab default subject maps to security.admin unless overridden
  const subject = process.env.LAB_OIDC_SUBJECT || 'lab-security-admin';
  const username = process.env.LAB_OIDC_USERNAME || 'security.admin';
  codes.set(code, {
    subject,
    username,
    exp: Date.now() + 5 * 60 * 1000,
    redirectUri,
    state
  });
  const base = process.env.APP_BASE_URL || 'http://localhost:8080';
  // Lab callback URL the UI/API will hit
  return {
    authorizationUrl: `${base}/api/v1/auth/oidc/callback?code=${code}&state=${encodeURIComponent(state || '')}`,
    code,
    state
  };
}

function handleCallback({ code }) {
  const entry = codes.get(code);
  if (!entry) {
    const err = new Error('invalid or expired authorization code');
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  if (Date.now() > entry.exp) {
    codes.delete(code);
    const err = new Error('authorization code expired');
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  codes.delete(code);
  return {
    external_subject: entry.subject,
    username: entry.username,
    email: `${entry.username}@lab.local`
  };
}

function mapExternalUser(claims) {
  return {
    external_subject: claims.external_subject,
    username: claims.username,
    email: claims.email
  };
}

function clearCodes() {
  codes.clear();
}

module.exports = {
  startLogin,
  handleCallback,
  mapExternalUser,
  clearCodes
};
