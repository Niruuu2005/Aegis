import express from 'express';
import crypto from 'node:crypto';
import { remediationRouter } from './routes/remediationRoutes.js';
import { healthRouter } from './routes/healthRoutes.js';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('remediation-service:http');

export const app = express();

app.use(express.json());

// Correlation ID & Request Logging Middleware
app.use((req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `corr-${crypto.randomUUID()}`;
  req.correlationId = correlationId;
  res.setHeader('X-Correlation-ID', correlationId);

  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.originalUrl} [${res.statusCode}] - ${duration}ms`, {
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: duration,
      correlationId
    });
  });

  next();
});

// Mount Routes
app.use('/health', healthRouter);
app.use('/api/v1/remediations', remediationRouter);

// 404 Handler
app.use((req, res) => {
  const notFound = new ProblemDetailsException({
    type: 'https://aegis.defense.gov/errors/not-found',
    title: 'Resource Not Found',
    status: 404,
    detail: `Endpoint ${req.method} ${req.originalUrl} does not exist in Remediation Service.`,
    instance: req.originalUrl,
    correlationId: req.correlationId
  });
  res.status(404).json(notFound.toJSON());
});

// Global RFC 7807 Error Handler
app.use((err, req, res, next) => {
  if (err instanceof ProblemDetailsException) {
    err.instance = req.originalUrl;
    err.correlationId = req.correlationId;
    return res.status(err.status).json(err.toJSON());
  }

  logger.error('Unhandled internal server error', {
    error: err.message,
    stack: err.stack,
    correlationId: req.correlationId
  });

  const internalErr = new ProblemDetailsException({
    type: 'https://aegis.defense.gov/errors/internal-server-error',
    title: 'Internal Server Error',
    status: 500,
    detail: err.message || 'An unexpected error occurred while processing the remediation request.',
    instance: req.originalUrl,
    correlationId: req.correlationId
  });
  return res.status(500).json(internalErr.toJSON());
});
