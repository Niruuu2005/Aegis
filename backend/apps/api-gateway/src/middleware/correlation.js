import crypto from 'node:crypto';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:http');

export function correlationMiddleware(req, res, next) {
  const correlationId = req.headers['x-correlation-id'] || `corr-${crypto.randomUUID()}`;
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-ID', correlationId);

  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`GW: ${req.method} ${req.originalUrl} [${res.statusCode}] - ${duration}ms`, {
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: duration,
      correlationId
    });
  });

  next();
}
