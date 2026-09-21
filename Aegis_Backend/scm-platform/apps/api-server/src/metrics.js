/**
 * Simple Prometheus-style metrics registry.
 */
const state = {
  httpRequestsTotal: 0,
  httpRequestsByPath: new Map(),
  loginAttempts: 0,
  loginFailures: 0,
  rateLimited: 0,
  workerHeartbeats: new Map(),
  startedAt: Date.now()
};

function incRequest(pathname) {
  state.httpRequestsTotal += 1;
  const key = pathname || 'unknown';
  state.httpRequestsByPath.set(key, (state.httpRequestsByPath.get(key) || 0) + 1);
}

function incLogin(ok) {
  state.loginAttempts += 1;
  if (!ok) state.loginFailures += 1;
}

function incRateLimited() {
  state.rateLimited += 1;
}

function heartbeat(workerId) {
  state.workerHeartbeats.set(workerId, Date.now());
}

function renderPrometheus({ queueDepth = 0 } = {}) {
  const lines = [
    '# HELP aegis_http_requests_total Total HTTP requests',
    '# TYPE aegis_http_requests_total counter',
    `aegis_http_requests_total ${state.httpRequestsTotal}`,
    '# HELP aegis_login_attempts_total Login attempts',
    '# TYPE aegis_login_attempts_total counter',
    `aegis_login_attempts_total ${state.loginAttempts}`,
    '# HELP aegis_login_failures_total Login failures',
    '# TYPE aegis_login_failures_total counter',
    `aegis_login_failures_total ${state.loginFailures}`,
    '# HELP aegis_rate_limited_total Rate limited requests',
    '# TYPE aegis_rate_limited_total counter',
    `aegis_rate_limited_total ${state.rateLimited}`,
    '# HELP aegis_job_queue_depth Queued scan jobs',
    '# TYPE aegis_job_queue_depth gauge',
    `aegis_job_queue_depth ${queueDepth}`,
    '# HELP aegis_up 1 if process is up',
    '# TYPE aegis_up gauge',
    'aegis_up 1'
  ];
  for (const [id, ts] of state.workerHeartbeats.entries()) {
    lines.push(`aegis_worker_heartbeat_seconds{worker="${id}"} ${Math.floor(ts / 1000)}`);
  }
  return `${lines.join('\n')}\n`;
}

module.exports = {
  incRequest,
  incLogin,
  incRateLimited,
  heartbeat,
  renderPrometheus,
  state
};
