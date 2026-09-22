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
  const secret = config.jwtSecretCurrent || config.jwtSecret;
  const kid = config.jwtSecretCurrent ? 'current' : 'legacy';
  const header = {
    alg: 'HS256',
    typ: 'JWT',
    kid
  };
  const payload = {
    iss: config.jwtIssuer,
    sub: user.id,
    tenant_id: user.tenant_id || '00000000-0000-0000-0000-000000000010',
    username: user.username,
    roles: user.roles,
    permissions: user.permissions,
    iat: now,
    exp: now + config.jwtAccessTokenTtlSeconds
  };
  const encodedHeader = base64UrlEncode(header);
  const encodedPayload = base64UrlEncode(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  return `${signingInput}.${sign(signingInput, secret)}`;
}

function verifyToken(token, config) {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [encodedHeader, encodedPayload, signature] = parts;
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  let header;
  try {
    header = base64UrlDecode(encodedHeader);
  } catch {
    return null;
  }

  const secrets = [
    config.jwtSecretCurrent || config.jwtSecret,
    config.jwtSecretPrevious
  ].filter(Boolean);

  const valid = secrets.some((secret) => {
    const expected = sign(signingInput, secret);
    return safeEqual(signature, expected);
  });

  if (!valid) {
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
