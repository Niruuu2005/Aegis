import { Router } from 'express';

export const healthRouter = Router();

healthRouter.get('/live', (req, res) => {
  res.status(200).json({
    status: 'UP',
    service: 'collector',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/ready', (req, res) => {
  const collector = req.app.locals.collectorService;
  const isReady = !!collector;

  return res.status(isReady ? 200 : 503).json({
    status: isReady ? 'READY' : 'NOT_READY',
    service: 'collector',
    metrics: collector ? collector.getMetrics() : {},
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/metrics', (req, res) => {
  const mem = process.memoryUsage();
  const collector = req.app.locals.collectorService;
  const metricsData = collector ? collector.getMetrics() : { auditsExecuted: 0, evidenceCollected: 0 };

  const metrics = [
    '# HELP process_uptime_seconds Process uptime in seconds.',
    '# TYPE process_uptime_seconds gauge',
    `process_uptime_seconds ${process.uptime()}`,
    '# HELP collector_audits_total Total audits initiated by collector.',
    '# TYPE collector_audits_total counter',
    `collector_audits_total ${metricsData.auditsExecuted}`,
    '# HELP collector_evidence_total Total evidence artifacts collected.',
    '# TYPE collector_evidence_total counter',
    `collector_evidence_total ${metricsData.evidenceCollected}`,
    '# HELP memory_usage_bytes Memory usage in bytes.',
    '# TYPE memory_usage_bytes gauge',
    `memory_usage_bytes{type="rss"} ${mem.rss}`,
    `memory_usage_bytes{type="heapTotal"} ${mem.heapTotal}`,
    `memory_usage_bytes{type="heapUsed"} ${mem.heapUsed}`
  ].join('\n');

  res.setHeader('Content-Type', 'text/plain; version=0.0.4');
  res.status(200).send(metrics);
});
