import { Router } from 'express';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('api-gateway:remediationProxy');
export const remediationProxyRouter = Router();

function getRemediationServiceUrl() {
  return (process.env.REMEDIATION_SERVICE_URL || 'http://localhost:3008').replace(/\/$/, '');
}

remediationProxyRouter.all('*', async (req, res, next) => {
  const targetPath = req.originalUrl;
  const targetUrl = `${getRemediationServiceUrl()}${targetPath}`;

  const forwardHeaders = {
    'x-correlation-id': req.correlationId,
    'content-type': req.headers['content-type'] || 'application/json'
  };

  if (req.headers.authorization) {
    forwardHeaders.authorization = req.headers.authorization;
  }

  const options = {
    method: req.method,
    headers: forwardHeaders
  };

  if (['POST', 'PUT', 'PATCH'].includes(req.method) && req.body && Object.keys(req.body).length > 0) {
    options.body = JSON.stringify(req.body);
  }

  try {
    const upstreamRes = await fetch(targetUrl, options);
    const contentType = upstreamRes.headers.get('content-type') || 'application/json';

    res.status(upstreamRes.status);
    res.setHeader('Content-Type', contentType);
    res.setHeader('X-Correlation-ID', req.correlationId);

    const bodyBuffer = await upstreamRes.arrayBuffer();
    return res.send(Buffer.from(bodyBuffer));
  } catch (err) {
    logger.error('Upstream Remediation Service communication failed', {
      targetUrl,
      error: err.message,
      correlationId: req.correlationId
    });

    return next(new ProblemDetailsException({
      type: 'https://aegis.defense.gov/errors/bad-gateway',
      title: 'Bad Gateway',
      status: 503,
      detail: 'The Remediation Service is currently unreachable or unavailable.',
      instance: req.originalUrl,
      correlationId: req.correlationId
    }));
  }
});
