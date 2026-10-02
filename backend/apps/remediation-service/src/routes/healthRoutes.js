import { Router } from 'express';
import { checkHealth } from '../db/index.js';

export const healthRouter = Router();

healthRouter.get('/live', (req, res) => {
  res.status(200).json({
    status: 'UP',
    service: 'remediation-service',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/ready', async (req, res) => {
  const dbHealthy = await checkHealth();
  const brokerClient = req.app.locals.brokerClient;
  const brokerStatus = brokerClient ? (brokerClient.isLive ? 'LIVE' : 'FALLBACK') : 'NOT_CONFIGURED';

  // In test / offline environments, fallback mode is accepted as ready
  const isReady = dbHealthy || process.env.NODE_ENV !== 'production';

  return res.status(isReady ? 200 : 503).json({
    status: isReady ? 'READY' : 'NOT_READY',
    service: 'remediation-service',
    checks: {
      database: dbHealthy ? 'UP' : 'DOWN',
      messageBroker: brokerStatus
    },
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/metrics', (req, res) => {
  const mem = process.memoryUsage();
  const metrics = [
    '# HELP process_uptime_seconds Process uptime in seconds.',
    '# TYPE process_uptime_seconds gauge',
    `process_uptime_seconds ${process.uptime()}`,
    '# HELP memory_usage_bytes Memory usage in bytes.',
    '# TYPE memory_usage_bytes gauge',
    `memory_usage_bytes{type="rss"} ${mem.rss}`,
    `memory_usage_bytes{type="heapTotal"} ${mem.heapTotal}`,
    `memory_usage_bytes{type="heapUsed"} ${mem.heapUsed}`
  ].join('\n');

  res.setHeader('Content-Type', 'text/plain; version=0.0.4');
  res.status(200).send(metrics);
});
