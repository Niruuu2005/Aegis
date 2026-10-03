import crypto from 'node:crypto';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';
import { ssoService } from '../integrations/ssoService.js';

const logger = createLogger('api-gateway:auth');
export const JWT_SECRET = process.env.JWT_SECRET || 'aegis-enterprise-secret-key-change-in-prod-must-be-32bytes';
export const AUTH_REQUIRED = process.env.FEATURE_AUTH_REQUIRED === 'true';

/**
 * Creates a signed HS256 JWT string
 */
export function createJwt(payload, secret = JWT_SECRET, expiresInSeconds = 3600) {
  const header = { alg: 'HS256', typ: 'JWT' };
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: 'https://aegis.defense.gov',
    iat: now,
    exp: now + expiresInSeconds,
    ...payload
  };

  const headerB64 = Buffer.from(JSON.stringify(header)).toString('base64url');
  const payloadB64 = Buffer.from(JSON.stringify(claims)).toString('base64url');
  const signature = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  return `${headerB64}.${payloadB64}.${signature}`;
}

/**
 * Cryptographically verifies an HS256 JWT string and validates expiration
 */
export function verifyJwt(token, secret = JWT_SECRET) {
  if (!token || typeof token !== 'string') {
    throw new Error('Missing or malformed token');
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Token does not contain 3 segments');
  }

  const [headerB64, payloadB64, signature] = parts;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${headerB64}.${payloadB64}`)
    .digest('base64url');

  // Constant-time signature verification to prevent timing attacks
  const sigBuffer = Buffer.from(signature);
  const expectedSigBuffer = Buffer.from(expectedSignature);

  if (sigBuffer.length !== expectedSigBuffer.length || !crypto.timingSafeEqual(sigBuffer, expectedSigBuffer)) {
    throw new Error('Invalid token cryptographic signature');
  }

  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  const now = Math.floor(Date.now() / 1000);

  if (payload.exp && now > payload.exp) {
    throw new Error('Token has expired');
  }

  if (payload.nbf && now < payload.nbf) {
    throw new Error('Token not yet valid');
  }

  return payload;
}

/**
 * Authentication middleware with cryptographic JWT verification and SSO session support
 */
export function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    if (AUTH_REQUIRED) {
      return next(new ProblemDetailsException({
        type: 'https://aegis.local/errors/unauthorized',
        title: 'Unauthorized',
        status: 401,
        detail: 'Authorization header with Bearer token is required.',
        correlationId: req.correlationId
      }));
    }
    // Default dev fallback user when auth is explicitly disabled
    req.user = {
      id: '00000000-0000-0000-0000-000000000001',
      username: 'security.admin',
      roles: ['admin', 'secops']
    };
    return next();
  }

  const parts = authHeader.split(' ');
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    return next(new ProblemDetailsException({
      type: 'https://aegis.local/errors/unauthorized',
      title: 'Invalid Authorization Header',
      status: 401,
      detail: 'Authorization format must be Bearer <token>.',
      correlationId: req.correlationId
    }));
  }

  const token = parts[1];

  // 1. Check if token corresponds to an active SSO session
  try {
    const ssoSession = ssoService.validateSession(token);
    if (ssoSession && ssoSession.user) {
      req.user = {
        id: ssoSession.user.id,
        username: ssoSession.user.username,
        email: ssoSession.user.email,
        roles: ssoSession.user.roles || []
      };
      return next();
    }
  } catch {}

  // 2. Check test/demo token in test environments
  if (process.env.NODE_ENV === 'test' && (token === 'mock-token' || token === 'test-bearer-token')) {
    req.user = {
      id: '00000000-0000-0000-0000-000000000001',
      username: 'test.admin',
      roles: ['admin', 'secops']
    };
    return next();
  }

  // 3. Cryptographically verify JWT
  try {
    const claims = verifyJwt(token, JWT_SECRET);
    req.user = {
      id: claims.sub || claims.id || 'anonymous',
      username: claims.username || claims.preferred_username || claims.sub || 'user',
      email: claims.email || null,
      roles: Array.isArray(claims.roles) ? claims.roles : (claims.role ? [claims.role] : ['user'])
    };
    next();
  } catch (err) {
    logger.warn('Token validation failed', { error: err.message, correlationId: req.correlationId });
    next(new ProblemDetailsException({
      type: 'https://aegis.local/errors/unauthorized',
      title: 'Invalid Token',
      status: 401,
      detail: `Supplied authentication token is invalid or expired: ${err.message}`,
      correlationId: req.correlationId
    }));
  }
}

/**
 * Role-Based Access Control (RBAC) middleware
 */
export function authorizeRole(allowedRoles = []) {
  return (req, res, next) => {
    if (!req.user || !req.user.roles) {
      return next(new ProblemDetailsException({
        type: 'https://aegis.local/errors/forbidden',
        title: 'Forbidden',
        status: 403,
        detail: 'User has no assigned roles.',
        correlationId: req.correlationId
      }));
    }

    const normalizedAllowed = allowedRoles.map(r => r.toLowerCase());
    const hasRole = req.user.roles.some(r => {
      const lower = (r || '').toLowerCase();
      return normalizedAllowed.includes(lower) || lower === 'admin' || lower === '*';
    });

    if (!hasRole) {
      return next(new ProblemDetailsException({
        type: 'https://aegis.local/errors/forbidden',
        title: 'Access Denied',
        status: 403,
        detail: `Operation requires one of the following roles: ${allowedRoles.join(', ')}.`,
        correlationId: req.correlationId
      }));
    }

    next();
  };
}
