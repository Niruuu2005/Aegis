import { Router } from 'express';

export const healthRouter = Router();
function getAssetServiceUrl() {
  return (process.env.ASSET_SERVICE_URL || 'http://localhost:3001').replace(/\/$/, '');
}

function getPolicyServiceUrl() {
  return process.env.POLICY_SERVICE_URL ? process.env.POLICY_SERVICE_URL.replace(/\/$/, '') : null;
}

function getAssessmentServiceUrl() {
  return process.env.ASSESSMENT_SERVICE_URL ? process.env.ASSESSMENT_SERVICE_URL.replace(/\/$/, '') : null;
}

function getFindingServiceUrl() {
  return process.env.FINDING_SERVICE_URL ? process.env.FINDING_SERVICE_URL.replace(/\/$/, '') : null;
}

function getAuditServiceUrl() {
  return process.env.AUDIT_SERVICE_URL ? process.env.AUDIT_SERVICE_URL.replace(/\/$/, '') : null;
}

healthRouter.get('/live', (req, res) => {
  res.status(200).json({
    status: 'UP',
    service: 'api-gateway',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/ready', async (req, res) => {
  let assetServiceStatus = 'UNKNOWN';
  try {
    const upstream = await fetch(`${getAssetServiceUrl()}/health/live`, { signal: AbortSignal.timeout(2000) });
    assetServiceStatus = upstream.ok ? 'UP' : 'DEGRADED';
  } catch {
    assetServiceStatus = 'DOWN';
  }

  const dependencies = {
    assetService: assetServiceStatus
  };

  const policyUrl = getPolicyServiceUrl();
  let policyServiceStatus = 'SKIPPED';
  if (policyUrl) {
    try {
      const upstream = await fetch(`${policyUrl}/health/live`, { signal: AbortSignal.timeout(2000) });
      policyServiceStatus = upstream.ok ? 'UP' : 'DEGRADED';
    } catch {
      policyServiceStatus = 'DOWN';
    }
    dependencies.policyService = policyServiceStatus;
  }

  const assessmentUrl = getAssessmentServiceUrl();
  let assessmentServiceStatus = 'SKIPPED';
  if (assessmentUrl) {
    try {
      const upstream = await fetch(`${assessmentUrl}/health/live`, { signal: AbortSignal.timeout(2000) });
      assessmentServiceStatus = upstream.ok ? 'UP' : 'DEGRADED';
    } catch {
      assessmentServiceStatus = 'DOWN';
    }
    dependencies.assessmentService = assessmentServiceStatus;
  }

  const findingUrl = getFindingServiceUrl();
  let findingServiceStatus = 'SKIPPED';
  if (findingUrl) {
    try {
      const upstream = await fetch(`${findingUrl}/health/live`, { signal: AbortSignal.timeout(2000) });
      findingServiceStatus = upstream.ok ? 'UP' : 'DEGRADED';
    } catch {
      findingServiceStatus = 'DOWN';
    }
    dependencies.findingService = findingServiceStatus;
  }

  const auditUrl = getAuditServiceUrl();
  let auditServiceStatus = 'SKIPPED';
  if (auditUrl) {
    try {
      const upstream = await fetch(`${auditUrl}/health/live`, { signal: AbortSignal.timeout(2000) });
      auditServiceStatus = upstream.ok ? 'UP' : 'DEGRADED';
    } catch {
      auditServiceStatus = 'DOWN';
    }
    dependencies.auditService = auditServiceStatus;
  }

  const isReady = assetServiceStatus === 'UP' && 
                  (policyServiceStatus === 'UP' || policyServiceStatus === 'SKIPPED') &&
                  (assessmentServiceStatus === 'UP' || assessmentServiceStatus === 'SKIPPED') &&
                  (findingServiceStatus === 'UP' || findingServiceStatus === 'SKIPPED') &&
                  (auditServiceStatus === 'UP' || auditServiceStatus === 'SKIPPED');

  res.status(isReady ? 200 : 503).json({
    status: isReady ? 'READY' : 'NOT_READY',
    service: 'api-gateway',
    dependencies,
    timestamp: new Date().toISOString()
  });
});

healthRouter.get('/metrics', (req, res) => {
  res.setHeader('Content-Type', 'text/plain');
  res.send(`
# HELP gateway_uptime_seconds API Gateway uptime in seconds
# TYPE gateway_uptime_seconds gauge
gateway_uptime_seconds ${process.uptime()}
# HELP gateway_memory_usage_bytes Memory usage in bytes
# TYPE gateway_memory_usage_bytes gauge
gateway_memory_usage_bytes ${process.memoryUsage().heapUsed}
  `.trim());
});
