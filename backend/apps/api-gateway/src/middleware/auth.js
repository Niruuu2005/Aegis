import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:auth');
const AUTH_REQUIRED = process.env.FEATURE_AUTH_REQUIRED === 'true';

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
    // Default dev fallback user when auth is disabled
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
  try {
    // For demo & dev tokens
    req.user = {
      id: '00000000-0000-0000-0000-000000000001',
      username: 'security.admin',
      roles: ['admin', 'secops'],
      token
    };
    next();
  } catch (err) {
    logger.warn('Token validation failed', { error: err.message, correlationId: req.correlationId });
    next(new ProblemDetailsException({
      type: 'https://aegis.local/errors/unauthorized',
      title: 'Invalid Token',
      status: 401,
      detail: 'Supplied authentication token is invalid or expired.',
      correlationId: req.correlationId
    }));
  }
}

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

    const hasRole = req.user.roles.some(r => allowedRoles.includes(r.toLowerCase()) || r === '*');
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
