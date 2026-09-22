const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const net = require('node:net');
const db = require('./db');
const { loadConfig } = require('./config');
const { createLogger } = require('./logger');
const { error, readJson, requestIdFrom, success } = require('./http');
const { createStore } = require('./store');
const { validateAssetGroupInput, validateAssetInput, validatePolicyInput, validatePolicyVersionInput, validateControlInput, validateExceptionInput, isValidUuid } = require('./validation');
const { bearerTokenFrom, issueToken, verifyToken } = require('./auth');
const { hasPermission } = require('./rbac');
const { auditEvent } = require('./audit');
const { rateLimit } = require('./rate-limit');
const metrics = require('./metrics');
const { verifyTotp, LAB_ADMIN_TOTP_SECRET } = require('./mfa');
const idp = require('../../../packages/integrations/idp');
const { parseCsv, normalizeRow } = require('../../../packages/integrations/cmdb');
const { createTicket } = require('../../../packages/integrations/tickets');
const { emit: emitSiem } = require('../../../packages/integrations/siem');
const { withIdempotency } = require('./idempotency');
const { generateRemediationArtifacts, executeRemediation, analyzeBlastRadius } = require('../../../packages/scanner-plugins/remediation');
const { calculateSystemDrift, calculateAssetDrift, ingestDriftEvent } = require('./drift');
const { calculateComplianceMatrix } = require('./compliance-frameworks');
const { handleAgentHeartbeat, handleAgentReport } = require('./agent');

const PRIVILEGED_ROLES = new Set(['Security Admin', 'Risk Approver', 'Platform Admin']);
const mfaChallenges = new Map();

const LOCAL_ACTOR = {
  id: '00000000-0000-0000-0000-000000000001',
  username: 'local.system',
  roles: ['Platform Admin', 'Security Admin'],
  permissions: [
    'asset.read', 'asset.write', 'asset.decommission',
    'policy.read', 'policy.create', 'policy.update', 'policy.publish',
    'scan.read', 'scan.run', 'scan.cancel',
    'finding.read', 'finding.update', 'finding.assign',
    'exception.read', 'exception.request', 'exception.approve',
    'report.read', 'report.generate',
    'audit.read', 'admin.manage_integrations'
  ],
  tenant_id: '00000000-0000-0000-0000-000000000010'
};
function buildAllowedOrigins() {
  const envOrigins = process.env.CORS_ALLOWED_ORIGINS;
  if (envOrigins) {
    return new Set(envOrigins.split(',').map(o => o.trim()).filter(Boolean));
  }
  return new Set([
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173'
  ]);
}
const ALLOWED_ORIGINS = buildAllowedOrigins();

function setCorsHeaders(req, res) {
  const origin = req.headers.origin;
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Credentials', 'true');
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-Id, X-Agent-Key');
  res.setHeader('Access-Control-Max-Age', '86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
}
function parseUrl(req) {
  return new URL(req.url, 'http://localhost');
}

function getActor(req, config) {
  const token = bearerTokenFrom(req);
  if (token) {
    const payload = verifyToken(token, config);
    if (!payload) {
      return null;
    }

    return {
      id: payload.sub,
      tenant_id: payload.tenant_id || '00000000-0000-0000-0000-000000000010',
      username: payload.username,
      roles: payload.roles || [],
      permissions: payload.permissions || []
    };
  }

  const agentKey = req.headers['x-agent-key'] || req.headers['x-agent-token'];
  if (agentKey && (agentKey === config.jwtSecret || agentKey === process.env.AGENT_ENROLLMENT_KEY || agentKey === 'aegis-agent-enroll-secret' || agentKey === config.credentialKey)) {
    return {
      id: '00000000-0000-0000-0000-000000000009',
      username: 'endpoint.agent',
      tenant_id: '00000000-0000-0000-0000-000000000010',
      roles: ['Platform Admin'],
      permissions: ['asset.read', 'asset.write', 'scan.read', 'scan.run', 'finding.read', 'finding.update', 'audit.read']
    };
  }

  if (config.features.authRequired) {
    return null;
  }

  return LOCAL_ACTOR;
}

function clientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.socket.remoteAddress || 'unknown';
}

function userNeedsMfa(user, config) {
  if (!config.features.mfaRequiredForPrivileged) return false;
  return (user.roles || []).some((r) => PRIVILEGED_ROLES.has(r));
}

async function ensureLabMfaSecret(store, user) {
  const state = await store.getMfaState(user.id);
  if (state.mfa_secret) return state.mfa_secret;
  if (user.username === 'security.admin' || user.username === 'risk.approver') {
    await store.setMfaSecret(user.id, LAB_ADMIN_TOTP_SECRET, true);
    return LAB_ADMIN_TOTP_SECRET;
  }
  return null;
}

async function completeLogin(store, user, config, req, requestId, res) {
  await store.addAuditEvent(auditEvent({
    actor: user,
    action: 'auth.login',
    objectType: 'user',
    objectId: user.id,
    afterValue: { username: user.username },
    request: {
      requestId,
      ipAddress: req.socket.remoteAddress || null,
      userAgent: req.headers['user-agent'] || null
    }
  }));
  metrics.incLogin(true);
  success(res, requestId, {
    access_token: issueToken(user, config),
    token_type: 'Bearer',
    expires_in: config.jwtAccessTokenTtlSeconds,
    user: {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      roles: user.roles,
      permissions: user.permissions
    }
  });
}

function paginationFrom(searchParams) {
  const page = Math.max(Number(searchParams.get('page') || 1), 1);
  const limit = Math.min(Math.max(Number(searchParams.get('limit') || 50), 1), 200);
  return { page, limit };
}

function paginate(rows, page, limit) {
  const start = (page - 1) * limit;
  return rows.slice(start, start + limit);
}

function openApiPath() {
  return path.resolve(__dirname, '../../../docs/api/openapi.yaml');
}

function webUiPath(fileName) {
  return path.resolve(__dirname, '../../web-ui', fileName);
}

function contentTypeFor(fileName) {
  if (fileName.endsWith('.css')) {
    return 'text/css';
  }
  if (fileName.endsWith('.js')) {
    return 'application/javascript';
  }
  return 'text/html';
}

function requestAuditContext(req, requestId) {
  return {
    ip_address: req.socket.remoteAddress || null,
    user_agent: req.headers['user-agent'] || null,
    request_id: requestId
  };
}

function createApp(options = {}) {
  const config = options.config || loadConfig();
  const logger = options.logger || createLogger({ service: 'api-server' });
  const store = options.store || createStore(logger);

  async function handle(req, res) {
    const requestId = requestIdFrom(req);
    const url = parseUrl(req);
    const actor = getActor(req, config);
    metrics.incRequest(url.pathname);
    // --- CORS CONFIGURATION ---
    setCorsHeaders(req, res);

    // Intercept preflight OPTIONS request
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    // --------------------------

    try {
      // Validate UUIDs in path parameters (Defect #2)
      const apiRegex = /^\/api\/v1\/(scans|scan-jobs|assets|scan-schedules|findings|reports|exceptions|asset-groups|policies|policy-versions|controls)\/([^/]+)/;
      const pathIdMatch = url.pathname.match(apiRegex);
      if (pathIdMatch) {
        const id = pathIdMatch[2];
        if (id !== 'summary' && id !== 'cmdb' && id !== 'bulk-remediate' && !isValidUuid(id)) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'invalid UUID in path');
          return;
        }
      }

      if (url.pathname === '/health/live' && req.method === 'GET') {
        success(res, requestId, {
          status: 'live',
          service: config.appName,
          environment: config.appEnv
        });
        return;
      }

      if (url.pathname === '/metrics' && req.method === 'GET') {
        let queueDepth = 0;
        try {
          const q = await db.query(`SELECT COUNT(*)::int AS c FROM scan_jobs WHERE status = 'queued'`);
          queueDepth = q.rows[0]?.c || 0;
        } catch (_) { /* ignore */ }
        try {
          const { listWorkerHeartbeats } = require('./worker-heartbeat');
          const beats = await listWorkerHeartbeats(db);
          for (const b of beats) {
            metrics.heartbeat(b.worker_id);
            // overwrite with DB timestamp
            metrics.state.workerHeartbeats.set(b.worker_id, new Date(b.last_seen_at).getTime());
          }
        } catch (_) { /* table may be absent */ }
        const body = metrics.renderPrometheus({ queueDepth });
        res.writeHead(200, {
          'Content-Type': 'text/plain; version=0.0.4',
          'X-Request-Id': requestId
        });
        res.end(body);
        return;
      }

      if (url.pathname === '/health/ready' && req.method === 'GET') {
        let databaseStatus = 'disconnected';

        try {
          await db.query('SELECT 1');
          databaseStatus = 'connected';
        } catch (err) {
          logger.error('Readiness health check: database connection failed', { error: err.message });
          databaseStatus = 'error';
        }

        // Jobs use Postgres FOR UPDATE SKIP LOCKED — Redis is not required for readiness.
        const queueStatus = 'unused_db_poll';
        const isReady = databaseStatus === 'connected';
        if (isReady) {
          success(res, requestId, {
            status: 'ready',
            service: config.appName,
            mode: 'mvp',
            dependencies: {
              database: databaseStatus,
              queue: queueStatus
            }
          });
        } else {
          res.writeHead(503, {
            'Content-Type': 'application/json',
            'X-Request-Id': requestId
          });
          res.end(JSON.stringify({
            error: {
              code: 'SERVICE_UNAVAILABLE',
              message: 'One or more downstream dependencies are not healthy',
              details: {
                database: databaseStatus,
                queue: queueStatus
              }
            },
            meta: {
              request_id: requestId,
              timestamp: new Date().toISOString()
            }
          }));
        }
        return;
      }

      if (url.pathname === '/api/v1' && req.method === 'GET') {
        success(res, requestId, {
          name: config.appName,
          version: '0.1.0',
          openapi: '/api/v1/openapi.yaml'
        });
        return;
      }

      if (req.method === 'GET' && ['/', '/app.js', '/styles.css'].includes(url.pathname)) {
        const fileName = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
        const content = fs.readFileSync(webUiPath(fileName), 'utf8');
        res.writeHead(200, {
          'Content-Type': contentTypeFor(fileName),
          'Content-Length': Buffer.byteLength(content),
          'X-Request-Id': requestId
        });
        res.end(content);
        return;
      }

      if (url.pathname === '/api/v1/openapi.yaml' && req.method === 'GET') {
        const content = fs.readFileSync(openApiPath(), 'utf8');
        res.writeHead(200, {
          'Content-Type': 'application/yaml',
          'Content-Length': Buffer.byteLength(content),
          'X-Request-Id': requestId
        });
        res.end(content);
        return;
      }

      if (url.pathname === '/api/v1/auth/login' && req.method === 'POST') {
        const rl = rateLimit({ key: `login:${clientIp(req)}`, limit: 20, windowMs: 60000 });
        if (!rl.allowed) {
          metrics.incRateLimited();
          metrics.incLogin(false);
          error(res, requestId, 429, 'RATE_LIMITED', 'too many login attempts');
          return;
        }
        if (!config.features.localAuth) {
          error(res, requestId, 403, 'FORBIDDEN', 'local authentication is disabled');
          return;
        }

        const body = await readJson(req);
        const user = await store.authenticateLocal(body.username, body.password);
        if (!user) {
          metrics.incLogin(false);
          error(res, requestId, 401, 'UNAUTHORIZED', 'invalid username or password');
          return;
        }

        if (userNeedsMfa(user, config)) {
          const secret = await ensureLabMfaSecret(store, user);
          if (!body.mfa_code) {
            const challengeId = require('node:crypto').randomUUID();
            mfaChallenges.set(challengeId, { userId: user.id, exp: Date.now() + 5 * 60 * 1000 });
            success(res, requestId, {
              mfa_required: true,
              mfa_challenge_id: challengeId,
              message: 'TOTP code required for privileged role'
            });
            return;
          }
          if (!secret || !verifyTotp(secret, body.mfa_code)) {
            metrics.incLogin(false);
            error(res, requestId, 401, 'UNAUTHORIZED', 'invalid MFA code');
            return;
          }
        }

        await completeLogin(store, user, config, req, requestId, res);
        return;
      }

      if (url.pathname === '/api/v1/auth/mfa/verify' && req.method === 'POST') {
        const body = await readJson(req);
        const challenge = mfaChallenges.get(body.mfa_challenge_id);
        if (!challenge || Date.now() > challenge.exp) {
          error(res, requestId, 401, 'UNAUTHORIZED', 'invalid or expired MFA challenge');
          return;
        }
        const full = await store.getUserByUsername(
          (await db.query('SELECT username FROM app_users WHERE id = $1', [challenge.userId])).rows[0]?.username
        );
        if (!full) {
          error(res, requestId, 401, 'UNAUTHORIZED', 'user not found');
          return;
        }
        const secret = await ensureLabMfaSecret(store, full);
        if (!secret || !verifyTotp(secret, body.mfa_code)) {
          metrics.incLogin(false);
          error(res, requestId, 401, 'UNAUTHORIZED', 'invalid MFA code');
          return;
        }
        mfaChallenges.delete(body.mfa_challenge_id);
        const user = {
          id: full.id,
          username: full.username,
          display_name: full.display_name,
          roles: full.roles,
          permissions: full.permissions
        };
        await completeLogin(store, user, config, req, requestId, res);
        return;
      }

      if (url.pathname === '/api/v1/auth/mfa/enroll' && req.method === 'POST') {
        if (!actor) {
          error(res, requestId, 401, 'UNAUTHORIZED', 'missing bearer token');
          return;
        }
        const body = await readJson(req).catch(() => ({}));
        const { generateSecret } = require('./mfa');
        const secret = body.secret || generateSecret();
        await store.setMfaSecret(actor.id, secret, true);
        success(res, requestId, {
          mfa_enabled: true,
          otpauth_secret: secret,
          otpauth_uri: `otpauth://totp/Aegis:${encodeURIComponent(actor.username)}?secret=${secret}&issuer=Aegis`
        }, 201);
        return;
      }

      if (url.pathname === '/api/v1/auth/oidc/start' && req.method === 'GET') {
        if (!config.features.sso) {
          error(res, requestId, 403, 'FORBIDDEN', 'SSO is disabled');
          return;
        }
        const state = url.searchParams.get('state') || require('node:crypto').randomUUID();
        const started = idp.startLogin({
          redirectUri: `${config.appBaseUrl}/api/v1/auth/oidc/callback`,
          state
        });
        success(res, requestId, started);
        return;
      }

      if (url.pathname === '/api/v1/auth/oidc/callback' && req.method === 'GET') {
        if (!config.features.sso) {
          error(res, requestId, 403, 'FORBIDDEN', 'SSO is disabled');
          return;
        }
        try {
          const claims = idp.handleCallback({ code: url.searchParams.get('code') });
          const mapped = idp.mapExternalUser(claims);
          let full = await store.getUserByExternalSubject(mapped.external_subject);
          if (!full) {
            full = await store.getUserByUsername(mapped.username);
          }
          if (!full || full.status !== 'active') {
            error(res, requestId, 401, 'UNAUTHORIZED', 'SSO user not provisioned');
            return;
          }
          const user = {
            id: full.id,
            username: full.username,
            display_name: full.display_name,
            roles: full.roles,
            permissions: full.permissions
          };
          if (userNeedsMfa(user, config)) {
            const challengeId = require('node:crypto').randomUUID();
            mfaChallenges.set(challengeId, { userId: user.id, exp: Date.now() + 5 * 60 * 1000 });
            success(res, requestId, {
              mfa_required: true,
              mfa_challenge_id: challengeId,
              message: 'TOTP code required after SSO'
            });
            return;
          }
          await completeLogin(store, user, config, req, requestId, res);
        } catch (err) {
          error(res, requestId, 401, 'UNAUTHORIZED', err.message);
        }
        return;
      }

      if (config.features.authRequired && !actor) {
        error(res, requestId, 401, 'UNAUTHORIZED', 'missing bearer token');
        return;
      }

      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
          && !url.pathname.startsWith('/api/v1/auth/')) {
        const writeRl = rateLimit({ key: `write:${clientIp(req)}`, limit: 120, windowMs: 60000 });
        if (!writeRl.allowed) {
          metrics.incRateLimited();
          error(res, requestId, 429, 'RATE_LIMITED', 'too many write requests');
          return;
        }
      }

      function requirePermission(permission) {
        if (hasPermission(actor, permission)) {
          return true;
        }
        error(res, requestId, 403, 'FORBIDDEN', `missing permission: ${permission}`);
        return false;
      }

      function requireAnyPermission(...permissions) {
        if (permissions.some((permission) => hasPermission(actor, permission))) {
          return true;
        }
        error(res, requestId, 403, 'FORBIDDEN', `missing permission: ${permissions.join(' or ')}`);
        return false;
      }

      function reportStorePath() {
        return process.env.REPORT_STORE_PATH || path.resolve(__dirname, '../../../data/reports');
      }

      if (url.pathname === '/api/v1/scans' && req.method === 'GET') {
        if (!requirePermission('scan.read')) {
          return;
        }
        const filters = {
          status: url.searchParams.get('status')
        };
        const { page, limit } = paginationFrom(url.searchParams);
        const rows = await store.listScanBatches(filters);
        success(res, requestId, paginate(rows, page, limit), 200, {
          pagination: { page, limit, total: rows.length }
        });
        return;
      }

      const scanBatchMatch = url.pathname.match(/^\/api\/v1\/scans\/([^/]+)$/);
      if (scanBatchMatch && req.method === 'GET') {
        if (!requirePermission('scan.read')) {
          return;
        }
        const batch = await store.getScanBatch(scanBatchMatch[1]);
        if (!batch) {
          error(res, requestId, 404, 'NOT_FOUND', 'scan batch not found');
          return;
        }
        success(res, requestId, batch);
        return;
      }

      if (url.pathname === '/api/v1/scans' && req.method === 'POST') {
        if (!requirePermission('scan.run')) {
          return;
        }
        const body = await readJson(req);
        const hasAssets = Array.isArray(body.asset_ids) && body.asset_ids.length > 0;
        const hasGroup = Boolean(body.asset_group_id);
        if (!body.policy_version_id || (!hasAssets && !hasGroup)) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'Missing policy_version_id and asset_ids or asset_group_id');
          return;
        }
        try {
          const batch = await store.createScanBatch(body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          success(res, requestId, batch, 201);
        } catch (err) {
          logger.error('Failed to create scan batch', { error: err.message, stack: err.stack });
          if (err.code === 'NOT_FOUND') {
            error(res, requestId, 404, 'NOT_FOUND', err.message);
          } else if (err.code === 'VALIDATION_ERROR') {
            error(res, requestId, 400, 'VALIDATION_ERROR', err.message);
          } else {
            error(res, requestId, 500, 'INTERNAL_ERROR', 'Failed to create scan batch');
          }
        }
        return;
      }

      const scanJobsMatch = url.pathname.match(/^\/api\/v1\/scans\/([^/]+)\/jobs$/);
      if (scanJobsMatch && req.method === 'GET') {
        if (!requirePermission('scan.read')) {
          return;
        }
        const batch = await store.getScanBatch(scanJobsMatch[1]);
        if (!batch) {
          error(res, requestId, 404, 'NOT_FOUND', 'scan batch not found');
          return;
        }
        const jobs = await store.listScanJobs(scanJobsMatch[1]);
        success(res, requestId, jobs);
        return;
      }

      const scanCancelMatch = url.pathname.match(/^\/api\/v1\/scans\/([^/]+)\/cancel$/);
      if (scanCancelMatch && req.method === 'POST') {
        if (!requirePermission('scan.cancel')) {
          return;
        }
        const cancelled = await store.cancelScanBatch(scanCancelMatch[1], actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        if (!cancelled) {
          error(res, requestId, 404, 'NOT_FOUND', 'scan batch not found');
          return;
        }
        success(res, requestId, cancelled, 202);
        return;
      }

      const scanJobResultsMatch = url.pathname.match(/^\/api\/v1\/scan-jobs\/([^/]+)\/results$/);
      if (scanJobResultsMatch && req.method === 'GET') {
        if (!requirePermission('scan.read')) {
          return;
        }
        const results = await store.listScanJobResults(scanJobResultsMatch[1]);
        success(res, requestId, results);
        return;
      }

      const assetCredentialsMatch = url.pathname.match(/^\/api\/v1\/assets\/([^/]+)\/credentials$/);
      if (assetCredentialsMatch && req.method === 'POST') {
        if (!requireAnyPermission('scan.run', 'asset.write')) {
          return;
        }
        const body = await readJson(req);
        if (!body.secret) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'secret is required');
          return;
        }
        const asset = await store.getAsset(assetCredentialsMatch[1], actor || LOCAL_ACTOR);
        if (!asset) {
          error(res, requestId, 404, 'NOT_FOUND', 'asset not found');
          return;
        }
        const credential = await store.createScanCredential({
          asset_id: assetCredentialsMatch[1],
          label: body.label,
          username: body.username,
          secret: body.secret
        }, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        success(res, requestId, credential, 201);
        return;
      }

      if (assetCredentialsMatch && req.method === 'GET') {
        if (!requireAnyPermission('scan.run', 'asset.write')) {
          return;
        }
        const asset = await store.getAsset(assetCredentialsMatch[1], actor || LOCAL_ACTOR);
        if (!asset) {
          error(res, requestId, 404, 'NOT_FOUND', 'asset not found');
          return;
        }
        const credentials = await store.listScanCredentials(assetCredentialsMatch[1]);
        success(res, requestId, credentials);
        return;
      }

      if (url.pathname === '/api/v1/scan-schedules' && req.method === 'GET') {
        if (!requirePermission('scan.read')) {
          return;
        }
        const rows = await store.listScanSchedules();
        success(res, requestId, rows);
        return;
      }

      if (url.pathname === '/api/v1/scan-schedules' && req.method === 'POST') {
        if (!requirePermission('scan.run')) {
          return;
        }
        const body = await readJson(req);
        if (!body.policy_version_id || !body.cron_expression) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'policy_version_id and cron_expression are required');
          return;
        }
        try {
          const schedule = await store.createScanSchedule(body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          success(res, requestId, schedule, 201);
        } catch (err) {
          if (err.code === 'VALIDATION_ERROR') {
            error(res, requestId, 400, 'VALIDATION_ERROR', err.message);
            return;
          }
          throw err;
        }
        return;
      }

      const scanScheduleMatch = url.pathname.match(/^\/api\/v1\/scan-schedules\/([^/]+)$/);
      if (scanScheduleMatch && req.method === 'PATCH') {
        if (!requirePermission('scan.run')) {
          return;
        }
        const body = await readJson(req);
        const schedule = await store.updateScanSchedule(scanScheduleMatch[1], body, actor || LOCAL_ACTOR);
        if (!schedule) {
          error(res, requestId, 404, 'NOT_FOUND', 'scan schedule not found');
          return;
        }
        success(res, requestId, schedule);
        return;
      }

      if (url.pathname === '/api/v1/findings' && req.method === 'GET') {
        if (!requirePermission('finding.read')) {
          return;
        }
        const filters = {
          asset_id: url.searchParams.get('asset_id'),
          asset: url.searchParams.get('asset'),
          control_id: url.searchParams.get('control_id'),
          status: url.searchParams.get('status'),
          severity: url.searchParams.get('severity'),
          owner: url.searchParams.get('owner'),
          environment: url.searchParams.get('environment'),
          due_before: url.searchParams.get('due_before')
        };
        const { page, limit } = paginationFrom(url.searchParams);
        const rows = await store.listFindings(filters, actor || LOCAL_ACTOR);
        success(res, requestId, paginate(rows, page, limit), 200, {
          pagination: { page, limit, total: rows.length }
        });
        return;
      }

      if (url.pathname === '/api/v1/findings/summary' && req.method === 'GET') {
        if (!requirePermission('finding.read')) {
          return;
        }
        const summary = await store.getFindingsSummary();
        success(res, requestId, summary);
        return;
      }

      if (url.pathname === '/api/v1/dashboard' && req.method === 'GET') {
        if (!requirePermission('finding.read')) {
          return;
        }
        const dashboard = await store.getDashboard();
        success(res, requestId, dashboard);
        return;
      }

      const findingRevalidateMatch = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)\/revalidate$/);
      if (findingRevalidateMatch && req.method === 'POST') {
        if (!requirePermission('finding.update')) {
          return;
        }
        try {
          const result = await store.revalidateFinding(findingRevalidateMatch[1], actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          if (!result) {
            error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
            return;
          }
          success(res, requestId, result, 202);
        } catch (err) {
          if (err.code === 'NOT_FOUND') {
            error(res, requestId, 404, 'NOT_FOUND', err.message);
          } else if (err.code === 'VALIDATION_ERROR') {
            error(res, requestId, 400, 'VALIDATION_ERROR', err.message);
          } else {
            throw err;
          }
        }
        return;
      }

      const findingCommentsMatch = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)\/comments$/);
      if (findingCommentsMatch && req.method === 'GET') {
        if (!requirePermission('finding.read')) {
          return;
        }
        const finding = await store.getFinding(findingCommentsMatch[1], actor || LOCAL_ACTOR);
        if (!finding) {
          error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
          return;
        }
        const comments = await store.listFindingComments(findingCommentsMatch[1]);
        success(res, requestId, comments);
        return;
      }

      if (findingCommentsMatch && req.method === 'POST') {
        if (!requirePermission('finding.update')) {
          return;
        }
        const body = await readJson(req);
        if (!body.body || !String(body.body).trim()) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'comment body is required');
          return;
        }
        const comment = await store.createFindingComment(findingCommentsMatch[1], body, actor || LOCAL_ACTOR);
        if (!comment) {
          error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
          return;
        }
        success(res, requestId, comment, 201);
        return;
      }

      const findingMatch = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)$/);
      if (findingMatch && req.method === 'GET') {
        if (!requirePermission('finding.read')) {
          return;
        }
        const finding = await store.getFinding(findingMatch[1], actor || LOCAL_ACTOR);
        if (!finding) {
          error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
          return;
        }
        success(res, requestId, finding);
        return;
      }

      if (findingMatch && req.method === 'PATCH') {
        const body = await readJson(req);
        const needsAssign = body.owner_user_id !== undefined;
        const needsUpdate = body.status !== undefined || body.manual_close !== undefined;
        if (needsAssign && !hasPermission(actor, 'finding.assign') && !hasPermission(actor, 'finding.update')) {
          error(res, requestId, 403, 'FORBIDDEN', 'missing permission: finding.assign');
          return;
        }
        if (needsUpdate && !hasPermission(actor, 'finding.update')) {
          error(res, requestId, 403, 'FORBIDDEN', 'missing permission: finding.update');
          return;
        }
        if (!needsAssign && !needsUpdate) {
          if (!requireAnyPermission('finding.update', 'finding.assign')) {
            return;
          }
        }
        if (body.status === 'closed' && body.manual_close) {
          if (!requirePermission('finding.update')) {
            return;
          }
        }
        try {
          const finding = await store.updateFinding(findingMatch[1], body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          if (!finding) {
            error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
            return;
          }
          success(res, requestId, finding);
        } catch (err) {
          if (err.code === 'CONFLICT') {
            error(res, requestId, 409, 'CONFLICT', err.message);
            return;
          }
          throw err;
        }
        return;
      }

      const findingTicketMatch = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)\/ticket$/);
      if (findingTicketMatch && req.method === 'POST') {
        if (!requireAnyPermission('finding.update', 'admin.manage_integrations')) {
          return;
        }
        await withIdempotency(req, res, {
          operation: 'create_ticket',
          actor: actor || LOCAL_ACTOR,
          requestId,
          execute: async () => {
            const finding = await store.getFinding(findingTicketMatch[1], actor || LOCAL_ACTOR);
            if (!finding) {
              error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
              return;
            }
            if (finding.ticket_id) {
              error(res, requestId, 400, 'VALIDATION_ERROR', 'finding already has a ticket');
              return;
            }
            const client = await db.getClient();
            try {
              const task = await createTicket({
                client,
                findingId: finding.id,
                title: `Remediate ${finding.control_title || finding.id}`,
                summary: `Asset ${finding.asset_hostname} severity ${finding.severity}`
              });
              await store.updateFinding(finding.id, { ticket_id: task.ticket_id, status: 'assigned' }, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
              success(res, requestId, task, 201);
            } finally {
              client.release();
            }
          }
        });
        return;
      }

      // --- ARCON SCM: Automated Remediation ---
      const findingRemediateScriptMatch = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)\/remediation-script$/);
      if (findingRemediateScriptMatch && req.method === 'GET') {
        if (!requirePermission('finding.read')) return;
        const finding = await store.getFinding(findingRemediateScriptMatch[1], actor || LOCAL_ACTOR);
        if (!finding) {
          error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
          return;
        }
        const ctrl = await db.query('SELECT * FROM controls WHERE id = $1', [finding.control_id]);
        const ast = await db.query('SELECT * FROM assets WHERE id = $1', [finding.asset_id]);
        const artifacts = generateRemediationArtifacts(ctrl.rows[0] || {}, ast.rows[0] || {});
        success(res, requestId, artifacts);
        return;
      }

      // --- ARCON SCM: Blast Radius & Impact Pre-Flight Analysis ---
      const findingBlastRadiusMatch = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)\/blast-radius$/);
      if (findingBlastRadiusMatch && (req.method === 'GET' || req.method === 'POST')) {
        if (!requirePermission('finding.read')) return;
        const finding = await store.getFinding(findingBlastRadiusMatch[1], actor || LOCAL_ACTOR);
        if (!finding) {
          error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
          return;
        }
        const ctrl = await db.query('SELECT * FROM controls WHERE id = $1', [finding.control_id]);
        const ast = await db.query('SELECT * FROM assets WHERE id = $1', [finding.asset_id]);
        const analysis = analyzeBlastRadius(ctrl.rows[0] || {}, ast.rows[0] || {});
        success(res, requestId, analysis);
        return;
      }

      const findingRemediateMatch = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)\/remediate$/);
      if (findingRemediateMatch && req.method === 'POST') {
        if (!requirePermission('finding.update')) return;
        const finding = await store.getFinding(findingRemediateMatch[1], actor || LOCAL_ACTOR);
        if (!finding) {
          error(res, requestId, 404, 'NOT_FOUND', 'finding not found');
          return;
        }
        const body = await readJson(req).catch(() => ({}));
        const ctrl = await db.query('SELECT * FROM controls WHERE id = $1', [finding.control_id]);
        const ast = await db.query('SELECT * FROM assets WHERE id = $1', [finding.asset_id]);
        const executionResult = await executeRemediation({
          asset: ast.rows[0] || {},
          control: ctrl.rows[0] || {},
          actor: actor || LOCAL_ACTOR,
          dryRun: !!body.dry_run
        });

        if (!body.dry_run && executionResult.success && !executionResult.simulated) {
          await store.updateFinding(finding.id, {
            status: 'fixed_pending_validation'
          }, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));

          await db.query(`
            INSERT INTO remediation_tasks (finding_id, assignee_user_id, status, comments)
            VALUES ($1, $2, 'pending_validation', $3)
          `, [finding.id, actor?.id || LOCAL_ACTOR.id, executionResult.execution_log]);

          await store.addAuditEvent(auditEvent({
            actor: actor || LOCAL_ACTOR,
            action: 'finding.remediate',
            objectType: 'finding',
            objectId: finding.id,
            afterValue: { status: 'fixed_pending_validation', execution: executionResult },
            request: { requestId }
          }));
        }

        success(res, requestId, executionResult, 200);
        return;
      }

      if (url.pathname === '/api/v1/findings/bulk-remediate' && req.method === 'POST') {
        if (!requirePermission('finding.update')) return;
        const body = await readJson(req);
        const findingIds = Array.isArray(body.finding_ids) ? body.finding_ids : [];
        const results = [];
        for (const fid of findingIds) {
          const finding = await store.getFinding(fid, actor || LOCAL_ACTOR);
          if (!finding) continue;
          const ctrl = await db.query('SELECT * FROM controls WHERE id = $1', [finding.control_id]);
          const ast = await db.query('SELECT * FROM assets WHERE id = $1', [finding.asset_id]);
          const execRes = await executeRemediation({
            asset: ast.rows[0] || {},
            control: ctrl.rows[0] || {},
            actor: actor || LOCAL_ACTOR
          });
          if (execRes.success && !execRes.simulated) {
            await store.updateFinding(finding.id, { status: 'fixed_pending_validation' }, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          }
          results.push({ finding_id: fid, ...execRes });
        }
        success(res, requestId, { remediated_count: results.filter(r => r.success).length, results });
        return;
      }

      // --- ARCON SCM: Configuration Drift Monitoring ---
      if (url.pathname === '/api/v1/drift' && req.method === 'GET') {
        if (!requireAnyPermission('asset.read', 'finding.read')) return;
        const driftData = await calculateSystemDrift(db);
        success(res, requestId, driftData);
        return;
      }

      const assetDriftMatch = url.pathname.match(/^\/api\/v1\/assets\/([^/]+)\/drift$/);
      if (assetDriftMatch && req.method === 'GET') {
        if (!requireAnyPermission('asset.read', 'finding.read')) return;
        const driftData = await calculateAssetDrift(db, assetDriftMatch[1]);
        if (!driftData) {
          error(res, requestId, 404, 'NOT_FOUND', 'asset not found');
          return;
        }
        success(res, requestId, driftData);
        return;
      }

      // --- ARCON SCM: Real-Time Drift Event Telemetry Webhook ---
      if (url.pathname === '/api/v1/drift/telemetry' && req.method === 'POST') {
        const body = await readJson(req);
        try {
          const result = await ingestDriftEvent(db, store, body, requestAuditContext(req, requestId));
          success(res, requestId, result, 201);
        } catch (err) {
          if (err.code === 'NOT_FOUND') {
            error(res, requestId, 404, 'NOT_FOUND', err.message);
          } else {
            error(res, requestId, 400, 'BAD_REQUEST', err.message);
          }
        }
        return;
      }

      // --- ARCON SCM: Multi-Framework Compliance Matrix ---
      if (url.pathname === '/api/v1/compliance/matrix' && req.method === 'GET') {
        if (!requireAnyPermission('report.read', 'policy.read')) return;
        const matrix = await calculateComplianceMatrix(db);
        success(res, requestId, matrix);
        return;
      }

      // --- ARCON SCM: Outbound Endpoint Agent Ingestion ---
      if (url.pathname === '/api/v1/agent/heartbeat' && req.method === 'POST') {
        const body = await readJson(req);
        try {
          const result = await handleAgentHeartbeat(db, body);
          success(res, requestId, result);
        } catch (err) {
          const status = err.code === 'VALIDATION_ERROR' ? 400 : 500;
          error(res, requestId, status, err.code || 'INTERNAL_ERROR', err.message);
        }
        return;
      }

      if (url.pathname === '/api/v1/agent/reports' && req.method === 'POST') {
        const body = await readJson(req);
        try {
          const result = await handleAgentReport(db, store, body, requestAuditContext(req, requestId));
          success(res, requestId, result, 201);
        } catch (err) {
          const status = err.code === 'NOT_FOUND' ? 404 : err.code === 'VALIDATION_ERROR' ? 400 : 500;
          error(res, requestId, status, err.code || 'INTERNAL_ERROR', err.message);
        }
        return;
      }

      if (url.pathname === '/api/v1/reports' && req.method === 'POST') {
        if (!requirePermission('report.generate')) {
          return;
        }
        const body = await readJson(req);
        if (!body.type) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'type is required');
          return;
        }
        const format = body.format || 'csv';
        if (!['csv', 'pdf', 'json'].includes(format)) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'format must be csv, pdf, or json');
          return;
        }
        body.format = format;
        const report = await store.createReport(body, actor || LOCAL_ACTOR);
        success(res, requestId, report, 202);
        return;
      }

      if (url.pathname === '/api/v1/reports' && req.method === 'GET') {
        if (!requirePermission('report.read')) {
          return;
        }
        const { page, limit } = paginationFrom(url.searchParams);
        const rows = await store.listReports();
        success(res, requestId, paginate(rows, page, limit), 200, {
          pagination: { page, limit, total: rows.length }
        });
        return;
      }

      if (url.pathname === '/api/v1/report-schedules' && req.method === 'GET') {
        if (!requirePermission('report.read')) {
          return;
        }
        const rows = await store.listReportSchedules();
        success(res, requestId, rows);
        return;
      }

      if (url.pathname === '/api/v1/report-schedules' && req.method === 'POST') {
        if (!requirePermission('report.generate')) {
          return;
        }
        const body = await readJson(req);
        try {
          const schedule = await store.createReportSchedule(body, actor || LOCAL_ACTOR);
          success(res, requestId, schedule, 201);
        } catch (err) {
          if (err.code === 'VALIDATION_ERROR') {
            error(res, requestId, 400, 'VALIDATION_ERROR', err.message);
            return;
          }
          throw err;
        }
        return;
      }

      if (url.pathname === '/api/v1/imports/cmdb' && req.method === 'POST') {
        if (!requireAnyPermission('asset.write', 'admin.manage_integrations')) {
          return;
        }
        await withIdempotency(req, res, {
          operation: 'import_cmdb',
          actor: actor || LOCAL_ACTOR,
          requestId,
          execute: async () => {
            const body = await readJson(req);
            let rows = [];
            if (typeof body.csv === 'string') {
              rows = parseCsv(body.csv).map(normalizeRow);
            } else if (Array.isArray(body.assets)) {
              rows = body.assets.map(normalizeRow);
            } else {
              error(res, requestId, 400, 'VALIDATION_ERROR', 'csv or assets array required');
              return;
            }
            const results = await store.upsertCmdbAssets(rows, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
            success(res, requestId, { imported: results.length, results }, 201);
          }
        });
        return;
      }

      const reportDownloadMatch = url.pathname.match(/^\/api\/v1\/reports\/([^/]+)\/download$/);
      if (reportDownloadMatch && req.method === 'GET') {
        if (!requirePermission('report.read')) {
          return;
        }
        const report = await store.getReport(reportDownloadMatch[1]);
        if (!report) {
          error(res, requestId, 404, 'NOT_FOUND', 'report not found');
          return;
        }
        if (!report.file_location) {
          error(res, requestId, 404, 'NOT_FOUND', 'report file not ready');
          return;
        }
        const storeRoot = path.resolve(reportStorePath());
        const filePath = path.resolve(storeRoot, report.file_location);
        if (!filePath.startsWith(storeRoot + path.sep) && filePath !== storeRoot) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'invalid report file location');
          return;
        }
        if (!fs.existsSync(filePath)) {
          error(res, requestId, 404, 'NOT_FOUND', 'report file not found');
          return;
        }
        await store.addAuditEvent({
          actor_user_id: (actor || LOCAL_ACTOR).id,
          actor_username: (actor || LOCAL_ACTOR).username,
          action: 'report.download',
          object_type: 'report',
          object_id: report.id,
          before_value: null,
          after_value: { file_location: report.file_location },
          ...requestAuditContext(req, requestId)
        });
        const content = fs.readFileSync(filePath);
        const contentType = report.format === 'json' ? 'application/json'
          : report.format === 'csv' ? 'text/csv'
            : report.format === 'pdf' ? 'application/pdf'
              : 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': content.length,
          'Content-Disposition': `attachment; filename="${path.basename(filePath)}"`,
          'X-Request-Id': requestId
        });
        res.end(content);
        return;
      }

      const reportMatch = url.pathname.match(/^\/api\/v1\/reports\/([^/]+)$/);
      if (reportMatch && req.method === 'GET') {
        if (!requirePermission('report.read')) {
          return;
        }
        const report = await store.getReport(reportMatch[1]);
        if (!report) {
          error(res, requestId, 404, 'NOT_FOUND', 'report not found');
          return;
        }
        success(res, requestId, report);
        return;
      }

      if (url.pathname === '/api/v1/exceptions' && req.method === 'GET') {
        if (!requirePermission('exception.read')) {
          return;
        }
        const { page, limit } = paginationFrom(url.searchParams);
        const rows = await store.listExceptionRequests(actor || LOCAL_ACTOR);
        success(res, requestId, paginate(rows, page, limit), 200, {
          pagination: { page, limit, total: rows.length }
        });
        return;
      }

      const findingExceptionMatch = url.pathname.match(/^\/api\/v1\/findings\/([^/]+)\/exceptions$/);
      if ((url.pathname === '/api/v1/exceptions' || findingExceptionMatch) && req.method === 'POST') {
        if (!requirePermission('exception.request')) {
          return;
        }
        const body = await readJson(req);
        if (findingExceptionMatch) {
          body.finding_id = findingExceptionMatch[1];
        }
        const details = validateExceptionInput(body);
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'exception validation failed', details);
          return;
        }
        const exception = await store.createExceptionRequest(body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        success(res, requestId, exception, 201);
        return;
      }

      const exceptionRevokeMatch = url.pathname.match(/^\/api\/v1\/exceptions\/([^/]+)\/revoke$/);
      if (exceptionRevokeMatch && req.method === 'POST') {
        if (!requirePermission('exception.approve')) {
          return;
        }
        try {
          const result = await store.revokeExceptionRequest(
            exceptionRevokeMatch[1],
            actor || LOCAL_ACTOR,
            requestAuditContext(req, requestId)
          );
          if (!result) {
            error(res, requestId, 404, 'NOT_FOUND', 'exception request not found');
            return;
          }
          try {
            await emitSiem({
              event_type: 'exception.revoke',
              exception_id: result.id,
              finding_id: result.finding_id,
              actor: (actor || LOCAL_ACTOR).username
            });
          } catch (_) { /* non-fatal */ }
          success(res, requestId, result);
        } catch (err) {
          if (err.code === 'CONFLICT') {
            error(res, requestId, 409, 'CONFLICT', err.message);
            return;
          }
          throw err;
        }
        return;
      }

      const exceptionReviewMatch = url.pathname.match(/^\/api\/v1\/exceptions\/([^/]+)\/(review|approve|reject)$/);
      if (exceptionReviewMatch && req.method === 'POST') {
        if (!requirePermission('exception.approve')) {
          return;
        }
        const exception_id = exceptionReviewMatch[1];
        const pathAction = exceptionReviewMatch[2];
        const body = await readJson(req).catch(() => ({}));

        if (pathAction === 'approve') {
          body.decision = 'approved';
        } else if (pathAction === 'reject') {
          body.decision = 'rejected';
        }

        if (!['approved', 'rejected'].includes(body.decision)) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'decision must be approved or rejected');
          return;
        }
        try {
          const result = await store.reviewExceptionRequest(exception_id, body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          if (!result) {
            error(res, requestId, 404, 'NOT_FOUND', 'exception request not found');
            return;
          }
          if (body.decision === 'approved') {
            try {
              await emitSiem({
                event_type: 'exception.approve',
                exception_id: result.id,
                finding_id: result.finding_id,
                actor: (actor || LOCAL_ACTOR).username
              });
            } catch (_) { /* non-fatal */ }
          }
          success(res, requestId, result);
        } catch (err) {
          if (err.code === 'CONFLICT') {
            error(res, requestId, 409, 'CONFLICT', err.message);
            return;
          }
          if (err.code === 'VALIDATION_ERROR') {
            error(res, requestId, 400, 'VALIDATION_ERROR', err.message);
            return;
          }
          throw err;
        }
        return;
      }

      if (url.pathname === '/api/v1/assets' && req.method === 'GET') {
        if (!requirePermission('asset.read')) {
          return;
        }
        const filters = {
          technology_type: url.searchParams.get('technology_type'),
          environment: url.searchParams.get('environment'),
          criticality: url.searchParams.get('criticality'),
          status: url.searchParams.get('status'),
          owner_user_id: url.searchParams.get('owner_id'),
          tag: url.searchParams.get('tag') || undefined
        };
        const { page, limit } = paginationFrom(url.searchParams);
        const rows = await store.listAssets(filters, actor || LOCAL_ACTOR);
        success(res, requestId, paginate(rows, page, limit), 200, {
          pagination: { page, limit, total: rows.length }
        });
        return;
      }

      if (url.pathname === '/api/v1/assets' && req.method === 'POST') {
        if (!requirePermission('asset.write')) {
          return;
        }
        const body = await readJson(req);
        const details = validateAssetInput(body);
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'asset validation failed', details);
          return;
        }
        const asset = await store.createAsset(body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        success(res, requestId, asset, 201);
        return;
      }

      if (url.pathname === '/api/v1/asset-groups' && req.method === 'GET') {
        if (!requirePermission('asset.read')) {
          return;
        }
        const { page, limit } = paginationFrom(url.searchParams);
        const rows = await store.listAssetGroups();
        success(res, requestId, paginate(rows, page, limit), 200, {
          pagination: { page, limit, total: rows.length }
        });
        return;
      }

      if (url.pathname === '/api/v1/asset-groups' && req.method === 'POST') {
        if (!requirePermission('asset.write')) {
          return;
        }
        const body = await readJson(req);
        const details = validateAssetGroupInput(body);
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'asset group validation failed', details);
          return;
        }
        const group = await store.createAssetGroup(body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        success(res, requestId, group, 201);
        return;
      }

      const assetGroupMatch = url.pathname.match(/^\/api\/v1\/asset-groups\/([^/]+)$/);
      if (assetGroupMatch && req.method === 'GET') {
        if (!requirePermission('asset.read')) {
          return;
        }
        const group = await store.getAssetGroup(assetGroupMatch[1]);
        if (!group) {
          error(res, requestId, 404, 'NOT_FOUND', 'asset group not found');
          return;
        }
        success(res, requestId, group);
        return;
      }

      if (url.pathname === '/api/v1/policies' && req.method === 'GET') {
        if (!requirePermission('policy.read')) {
          return;
        }
        const filters = {
          technology_type: url.searchParams.get('technology_type'),
          status: url.searchParams.get('status')
        };
        const { page, limit } = paginationFrom(url.searchParams);
        const rows = await store.listPolicies(filters);
        success(res, requestId, paginate(rows, page, limit), 200, {
          pagination: { page, limit, total: rows.length }
        });
        return;
      }

      if (url.pathname === '/api/v1/policies' && req.method === 'POST') {
        if (!requirePermission('policy.create')) {
          return;
        }
        const body = await readJson(req);
        const details = validatePolicyInput(body);
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'policy validation failed', details);
          return;
        }
        const policy = await store.createPolicy(body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        success(res, requestId, policy, 201);
        return;
      }

      const policyVersionCreateMatch = url.pathname.match(/^\/api\/v1\/policies\/([^/]+)\/versions$/);
      if (policyVersionCreateMatch && req.method === 'POST') {
        if (!requirePermission('policy.update')) {
          return;
        }
        const body = await readJson(req);
        const details = validatePolicyVersionInput(body);
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'policy version validation failed', details);
          return;
        }
        const version = await store.createPolicyVersion(policyVersionCreateMatch[1], body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        if (!version) {
          error(res, requestId, 404, 'NOT_FOUND', 'policy not found');
          return;
        }
        success(res, requestId, version, 201);
        return;
      }

      const policyVersionMatch = url.pathname.match(/^\/api\/v1\/policy-versions\/([^/]+)$/);
      if (policyVersionMatch && req.method === 'GET') {
        if (!requirePermission('policy.read')) {
          return;
        }
        const version = await store.getPolicyVersion(policyVersionMatch[1]);
        if (!version) {
          error(res, requestId, 404, 'NOT_FOUND', 'policy version not found');
          return;
        }
        success(res, requestId, version);
        return;
      }

      if (policyVersionMatch && req.method === 'PATCH') {
        if (!requirePermission('policy.update')) {
          return;
        }
        const body = await readJson(req);
        const details = validatePolicyVersionInput(body);
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'policy version validation failed', details);
          return;
        }
        const current = await store.getPolicyVersion(policyVersionMatch[1]);
        if (!current) {
          error(res, requestId, 404, 'NOT_FOUND', 'policy version not found');
          return;
        }
        if (current.status !== 'draft') {
          error(res, requestId, 409, 'CONFLICT', 'only draft policy versions can be edited');
          return;
        }
        const version = await store.updatePolicyVersion(policyVersionMatch[1], body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        success(res, requestId, version);
        return;
      }

      const publishPolicyVersionMatch = url.pathname.match(/^\/api\/v1\/policy-versions\/([^/]+)\/publish$/);
      if (publishPolicyVersionMatch && req.method === 'POST') {
        if (!requirePermission('policy.publish')) {
          return;
        }
        try {
          const version = await store.publishPolicyVersion(publishPolicyVersionMatch[1], actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          if (!version) {
            error(res, requestId, 404, 'NOT_FOUND', 'policy version not found');
            return;
          }
          success(res, requestId, version);
        } catch (e) {
          if (e.message.includes('Only draft')) {
            error(res, requestId, 409, 'CONFLICT', 'only draft policy versions can be published');
          } else {
            throw e;
          }
        }
        return;
      }

      const policyVersionControlsMatch = url.pathname.match(/^\/api\/v1\/policy-versions\/([^/]+)\/controls$/);
      if (policyVersionControlsMatch) {
        const versionId = policyVersionControlsMatch[1];
        if (req.method === 'POST') {
          if (!requirePermission('policy.update')) {
            return;
          }
          const body = await readJson(req);
          const details = validateControlInput(body);
          if (details.length) {
            error(res, requestId, 400, 'VALIDATION_ERROR', 'control validation failed', details);
            return;
          }
          try {
            const control = await store.createControl(versionId, body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
            success(res, requestId, control, 201);
          } catch (err) {
            if (err.code === 'NOT_FOUND') {
              error(res, requestId, 404, 'NOT_FOUND', err.message);
            } else if (err.code === 'CONFLICT') {
              error(res, requestId, 409, 'CONFLICT', err.message);
            } else {
              logger.error('Failed to create control', { error: err.message, stack: err.stack });
              error(res, requestId, 500, 'INTERNAL_ERROR', 'Failed to create control');
            }
          }
          return;
        }
        if (req.method === 'GET') {
          if (!requirePermission('policy.read')) {
            return;
          }
          const rows = await store.listControls(versionId);
          success(res, requestId, rows);
          return;
        }
      }

      const controlMatch = url.pathname.match(/^\/api\/v1\/controls\/([^/]+)$/);
      if (controlMatch && req.method === 'PATCH') {
        if (!requirePermission('policy.update')) {
          return;
        }
        const body = await readJson(req);
        const details = validateControlInput(body, { partial: true });
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'control validation failed', details);
          return;
        }
        try {
          const control = await store.updateControl(controlMatch[1], body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          if (!control) {
            error(res, requestId, 404, 'NOT_FOUND', 'control not found');
            return;
          }
          success(res, requestId, control);
        } catch (err) {
          if (err.code === 'CONFLICT') {
            error(res, requestId, 409, 'CONFLICT', err.message);
          } else {
            throw err;
          }
        }
        return;
      }

      if (controlMatch && req.method === 'DELETE') {
        if (!requirePermission('policy.update')) {
          return;
        }
        try {
          const control = await store.deleteControl(controlMatch[1], actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          if (!control) {
            error(res, requestId, 404, 'NOT_FOUND', 'control not found');
            return;
          }
          success(res, requestId, { deleted: true, id: control.id });
        } catch (err) {
          if (err.code === 'CONFLICT') {
            error(res, requestId, 409, 'CONFLICT', err.message);
          } else {
            throw err;
          }
        }
        return;
      }

      if (url.pathname === '/api/v1/users' && req.method === 'GET') {
        if (!requirePermission('asset.read')) {
          return;
        }
        const rows = await store.listUsers();
        success(res, requestId, rows);
        return;
      }

      const policyMatch = url.pathname.match(/^\/api\/v1\/policies\/([^/]+)$/);
      if (policyMatch && req.method === 'GET') {
        if (!requirePermission('policy.read')) {
          return;
        }
        const policy = await store.getPolicy(policyMatch[1]);
        if (!policy) {
          error(res, requestId, 404, 'NOT_FOUND', 'policy not found');
          return;
        }
        success(res, requestId, policy);
        return;
      }

      if (policyMatch && req.method === 'PATCH') {
        if (!requirePermission('policy.update')) {
          return;
        }
        const body = await readJson(req);
        const details = validatePolicyInput(body, { partial: true });
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'policy validation failed', details);
          return;
        }
        const policy = await store.updatePolicy(policyMatch[1], body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        if (!policy) {
          error(res, requestId, 404, 'NOT_FOUND', 'policy not found');
          return;
        }
        success(res, requestId, policy);
        return;
      }

      const assetMatch = url.pathname.match(/^\/api\/v1\/assets\/([^/]+)$/);
      if (assetMatch && req.method === 'GET') {
        if (!requirePermission('asset.read')) {
          return;
        }
        const asset = await store.getAsset(assetMatch[1], actor || LOCAL_ACTOR);
        if (!asset) {
          error(res, requestId, 404, 'NOT_FOUND', 'asset not found');
          return;
        }
        success(res, requestId, asset);
        return;
      }

      if (assetMatch && req.method === 'PATCH') {
        if (!requirePermission('asset.write')) {
          return;
        }
        const body = await readJson(req);
        const details = validateAssetInput(body, { partial: true });
        if (details.length) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'asset validation failed', details);
          return;
        }
        const asset = await store.updateAsset(assetMatch[1], body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        if (!asset) {
          error(res, requestId, 404, 'NOT_FOUND', 'asset not found');
          return;
        }
        success(res, requestId, asset);
        return;
      }

      if (assetMatch && req.method === 'DELETE') {
        if (!requirePermission('asset.decommission')) {
          return;
        }
        const asset = await store.decommissionAsset(assetMatch[1], actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
        if (!asset) {
          error(res, requestId, 404, 'NOT_FOUND', 'asset not found');
          return;
        }
        res.writeHead(204, { 'X-Request-Id': requestId });
        res.end();
        return;
      }

      if (url.pathname === '/api/v1/audit-events' && req.method === 'GET') {
        if (!requirePermission('audit.read')) {
          return;
        }
        const { page, limit } = paginationFrom(url.searchParams);
        const rows = await store.listAuditEvents({
          actor_user_id: url.searchParams.get('actor_user_id'),
          action: url.searchParams.get('action'),
          object_type: url.searchParams.get('object_type'),
          object_id: url.searchParams.get('object_id'),
          from: url.searchParams.get('from'),
          to: url.searchParams.get('to')
        });
        success(res, requestId, paginate(rows, page, limit), 200, {
          pagination: { page, limit, total: rows.length }
        });
        return;
      }

      // --- FIPS 140-2 / ISO 27001 Audit Trail Cryptographic Hash Chain Verification ---
      if (url.pathname === '/api/v1/audit/verify' && req.method === 'GET') {
        if (!requirePermission('audit.read')) {
          return;
        }
        const verification = await store.verifyAuditChain();
        success(res, requestId, verification);
        return;
      }

      // Policy Mappings
      if (url.pathname === '/api/v1/policy-mappings' && req.method === 'POST') {
        if (!requireAnyPermission('policy.update', 'policy.manage')) {
          return;
        }
        const body = await readJson(req);
        if (!body.policy_version_id || !body.asset_group_id) {
          error(res, requestId, 400, 'VALIDATION_ERROR', 'policy_version_id and asset_group_id are required');
          return;
        }
        try {
          const mapping = await store.createPolicyMapping(body, actor || LOCAL_ACTOR, requestAuditContext(req, requestId));
          success(res, requestId, mapping, 201);
        } catch (err) {
          if (err.code === 'NOT_FOUND') {
            error(res, requestId, 404, 'NOT_FOUND', err.message);
          } else if (err.code === 'CONFLICT') {
            error(res, requestId, 409, 'CONFLICT', err.message);
          } else {
            throw err;
          }
        }
        return;
      }

      if (url.pathname === '/api/v1/policy-mappings' && req.method === 'GET') {
        if (!requirePermission('policy.read')) {
          return;
        }
        const filters = {
          policy_version_id: url.searchParams.get('policy_version_id') || undefined,
          asset_group_id: url.searchParams.get('asset_group_id') || undefined
        };
        const rows = await store.listPolicyMappings(filters);
        success(res, requestId, rows);
        return;
      }

      error(res, requestId, 404, 'NOT_FOUND', 'route not found');

    } catch (err) {
      logger.error('request failed', {
        request_id: requestId,
        method: req.method,
        path: url.pathname,
        error: err.message
      });

      if (err.code === 'INVALID_JSON') {
        error(res, requestId, 400, 'VALIDATION_ERROR', 'invalid JSON body');
        return;
      }

      if (err.code === 'VALIDATION_ERROR') {
        error(res, requestId, 400, 'VALIDATION_ERROR', err.message);
        return;
      }

      if (err.code === 'BODY_TOO_LARGE') {
        error(res, requestId, 413, 'REQUEST_TOO_LARGE', 'request body too large');
        return;
      }

      if (err.code === 'FORBIDDEN') {
        error(res, requestId, 403, 'FORBIDDEN', err.message);
        return;
      }

      if (err.code === 'CONFLICT') {
        error(res, requestId, 409, 'CONFLICT', err.message);
        return;
      }

      if (err.code === 'VALIDATION_ERROR') {
        error(res, requestId, 400, 'VALIDATION_ERROR', err.message);
        return;
      }

      error(res, requestId, 500, 'INTERNAL_ERROR', 'internal server error');
    }
  }

  return http.createServer(handle);
}

module.exports = {
  createApp
};
