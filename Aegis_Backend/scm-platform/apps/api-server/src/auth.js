const { createHmac, timingSafeEqual } = require('node:crypto');

function base64UrlEncode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function base64UrlDecode(value) {
  return JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
}

function sign(input, secret) {
  return createHmac('sha256', secret).update(input).digest('base64url');
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return timingSafeEqual(leftBuffer, rightBuffer);
}

function issueToken(user, config) {
  const now = Math.floor(Date.now() / 1000);
  const header = {
    alg: 'HS256',
    typ: 'JWT'
  };
  const payload = {
    iss: config.jwtIssuer,
    sub: user.id,
    username: user.username,
    roles: user.roles,
    permissions: user.permissions,
    iat: now,
    exp: now + config.jwtAccessTokenTtlSeconds
  };
  const encodedHeader = base64UrlEncode(header);
  const encodedPayload = base64UrlEncode(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  return `${signingInput}.${sign(signingInput, config.jwtSecret)}`;
}

function verifyToken(token, config) {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, signature] = parts;
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const expected = sign(signingInput, config.jwtSecret);
  if (!safeEqual(signature, expected)) {
    return null;
  }

  let payload;
  try {
    payload = base64UrlDecode(encodedPayload);
  } catch {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.iss !== config.jwtIssuer || payload.exp <= now) {
    return null;
  }

  return payload;
}

function bearerTokenFrom(req) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice('Bearer '.length).trim();
}

module.exports = {
  bearerTokenFrom,
  issueToken,
  verifyToken
};
