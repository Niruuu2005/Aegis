import { Router } from 'express';

export const healthRouter = Router();

healthRouter.get('/live', (req, res) => {
  res.status(200).json({
    status: 'UP',
    service: 'job-orchestrator',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/ready', (req, res) => {
  const orchestrator = req.app.locals.orchestratorService;
  const isReady = orchestrator && orchestrator.isProcessing;

  return res.status(isReady ? 200 : 503).json({
    status: isReady ? 'READY' : 'NOT_READY',
    service: 'job-orchestrator',
    checks: {
      consumer: isReady ? 'ACTIVE' : 'INACTIVE'
    },
    metrics: orchestrator ? orchestrator.getMetrics() : {},
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/metrics', (req, res) => {
  const mem = process.memoryUsage();
  const orchestrator = req.app.locals.orchestratorService;
  const metricsData = orchestrator ? orchestrator.getMetrics() : { activeLeasesCount: 0, retriedJobsCount: 0 };

  const metrics = [
    '# HELP process_uptime_seconds Process uptime in seconds.',
    '# TYPE process_uptime_seconds gauge',
    `process_uptime_seconds ${process.uptime()}`,
    '# HELP active_job_leases_count Current active leases in orchestrator.',
    '# TYPE active_job_leases_count gauge',
    `active_job_leases_count ${metricsData.activeLeasesCount}`,
    '# HELP retried_jobs_total Total retried jobs tracked.',
    '# TYPE retried_jobs_total counter',
    `retried_jobs_total ${metricsData.retriedJobsCount}`,
    '# HELP memory_usage_bytes Memory usage in bytes.',
    '# TYPE memory_usage_bytes gauge',
    `memory_usage_bytes{type="rss"} ${mem.rss}`,
    `memory_usage_bytes{type="heapTotal"} ${mem.heapTotal}`,
    `memory_usage_bytes{type="heapUsed"} ${mem.heapUsed}`
  ].join('\n');

  res.setHeader('Content-Type', 'text/plain; version=0.0.4');
  res.status(200).send(metrics);
});
