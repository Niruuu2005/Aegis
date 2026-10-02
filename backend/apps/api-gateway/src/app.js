import express from 'express';
import { correlationMiddleware } from './middleware/correlation.js';
import { authenticate } from './middleware/auth.js';
import { healthRouter } from './routes/healthRoutes.js';
import { assetProxyRouter } from './routes/assetProxyRoutes.js';
import { policyProxyRouter } from './routes/policyProxyRoutes.js';
import { scanProxyRouter } from './routes/scanProxyRoutes.js';
import { findingProxyRouter } from './routes/findingProxyRoutes.js';
import { auditProxyRouter } from './routes/auditProxyRoutes.js';
import { remediationProxyRouter } from './routes/remediationProxyRoutes.js';
import { meshProxyRouter } from './routes/meshProxyRoutes.js';
import { integrationRouter, scimRouter } from './routes/integrationRoutes.js';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:app');

export const app = express();

app.use(express.json());
app.use(correlationMiddleware);

// Health Probes
app.use('/health', healthRouter);

// Reverse Proxy Routes to Microservices
app.use('/api/v1/assets', authenticate, assetProxyRouter);
app.use('/api/v1/policies', authenticate, policyProxyRouter);
app.use('/api/v1/compliance', authenticate, policyProxyRouter);
app.use('/api/v1/scans', authenticate, scanProxyRouter);
app.use('/api/v1/schedules', authenticate, scanProxyRouter);
app.use('/api/v1/mesh', authenticate, meshProxyRouter);
app.use('/api/v1/findings', authenticate, findingProxyRouter);
app.use('/api/v1/drift', authenticate, findingProxyRouter);
app.use('/api/v1/exceptions', authenticate, findingProxyRouter);
app.use('/api/v1/audit', authenticate, auditProxyRouter);
app.use('/api/v1/remediations', authenticate, remediationProxyRouter);

// Domain 8 Enterprise Ecosystem Integrations & SCIM 2.0
app.use('/api/v1', integrationRouter);
app.use('/scim/v2', scimRouter);

// 404 Handler
app.use((req, res) => {
  const notFound = new ProblemDetailsException({
    type: 'https://aegis.local/errors/not-found',
    title: 'Gateway Endpoint Not Found',
    status: 404,
    detail: `Gateway route ${req.method} ${req.originalUrl} does not exist.`,
    instance: req.originalUrl,
    correlationId: req.correlationId
  });
  res.status(404).json(notFound.toJSON());
});

// Global Error Handler
app.use((err, req, res, next) => {
  if (err instanceof ProblemDetailsException) {
    err.instance = req.originalUrl;
    err.correlationId = req.correlationId;
    return res.status(err.status).json(err.toJSON());
  }

  logger.error('Unhandled gateway exception', {
    error: err.message,
    stack: err.stack,
    correlationId: req.correlationId
  });

  const internalErr = new ProblemDetailsException({
    type: 'https://aegis.local/errors/internal-error',
    title: 'Internal Gateway Error',
    status: 500,
    detail: 'An unexpected gateway error occurred.',
    instance: req.originalUrl,
    correlationId: req.correlationId
  });

  res.status(500).json(internalErr.toJSON());
});
