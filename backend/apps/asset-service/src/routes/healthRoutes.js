import { Router } from 'express';
import { checkHealth } from '../db/index.js';

export const healthRouter = Router();

healthRouter.get('/live', (req, res) => {
  res.status(200).json({
    status: 'UP',
    service: 'asset-service',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/ready', async (req, res) => {
  const isDbHealthy = await checkHealth();
  if (isDbHealthy) {
    return res.status(200).json({
      status: 'READY',
      service: 'asset-service',
      database: 'UP',
      timestamp: new Date().toISOString()
    });
  }

  return res.status(503).json({
    status: 'NOT_READY',
    service: 'asset-service',
    database: 'DOWN',
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/metrics', (req, res) => {
  res.setHeader('Content-Type', 'text/plain');
  res.send(`
# HELP process_uptime_seconds Process uptime in seconds
# TYPE process_uptime_seconds gauge
process_uptime_seconds ${process.uptime()}
# HELP memory_usage_bytes Process memory usage in bytes
# TYPE memory_usage_bytes gauge
memory_usage_bytes ${process.memoryUsage().heapUsed}
  `.trim());
});
