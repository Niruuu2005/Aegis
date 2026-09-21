const assert = require('node:assert/strict');
const test = require('node:test');
const { before } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const db = require('../../apps/api-server/src/db');
const { createApp } = require('../../apps/api-server/src/app');
const { loadConfig } = require('../../apps/api-server/src/config');
const { resetRateLimits } = require('../../apps/api-server/src/rate-limit');
const { totp, LAB_ADMIN_TOTP_SECRET } = require('../../apps/api-server/src/mfa');
const { processDueReportSchedules, processNextReport } = require('../../apps/report-worker');
const { processNextIntegrationJob, enqueueIntegrationJob } = require('../../apps/integration-worker');
const { upsertWorkerHeartbeat } = require('../../apps/api-server/src/worker-heartbeat');
const { emit: emitSiem, siemDir } = require('../../packages/integrations/siem');
const idp = require('../../packages/integrations/idp');
const { assertDbReady } = require('../helpers/db-preflight');

process.env.CREDENTIAL_KEY = process.env.CREDENTIAL_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.REPORT_STORE_PATH = process.env.REPORT_STORE_PATH || path.resolve(__dirname, '../../data/reports');
process.env.SIEM_STORE_PATH = process.env.SIEM_STORE_PATH || path.resolve(__dirname, '../../data/siem-test');

before(async () => {
  await assertDbReady();
});

function startTestServer(overrides = {}) {
  const config = loadConfig({
    PORT: '0',
    FEATURE_AUTH_REQUIRED: 'true',
    FEATURE_LOCAL_AUTH: 'true',
    ...overrides
  });
  const server = createApp({ config });
  return new Promise((resolve) => {
    server.listen(0, () => {
      const { port } = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${port}`,
        close: () => new Promise((done) => server.close(done))
      });
    });
  });
}

async function request(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body };
}

async function login(baseUrl, username, password = 'ChangeMe123!', extra = {}) {
  const response = await request(baseUrl, '/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password, ...extra })
  });
  return response;
}

test('P1: MFA challenge required for privileged login when flag on', async () => {
  const server = await startTestServer({ FEATURE_MFA_REQUIRED_FOR_PRIVILEGED: 'true' });
  try {
    const challenge = await login(server.baseUrl, 'security.admin');
    assert.equal(challenge.status, 200);
    assert.equal(challenge.body.data.mfa_required, true);
    assert.ok(challenge.body.data.mfa_challenge_id);

    const bad = await request(server.baseUrl, '/api/v1/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify({
        mfa_challenge_id: challenge.body.data.mfa_challenge_id,
        mfa_code: '000000'
      })
    });
    assert.equal(bad.status, 401);

    const code = totp(LAB_ADMIN_TOTP_SECRET);
    const ok = await request(server.baseUrl, '/api/v1/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify({
        mfa_challenge_id: challenge.body.data.mfa_challenge_id,
        mfa_code: code
      })
    });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.ok(ok.body.data.access_token);
  } finally {
    await server.close();
  }
});

test('P1: lab OIDC round-trip issues JWT when FEATURE_SSO', async () => {
  idp.clearCodes();
  const server = await startTestServer({ FEATURE_SSO: 'true' });
  try {
    const started = await request(server.baseUrl, '/api/v1/auth/oidc/start');
    assert.equal(started.status, 200);
    assert.ok(started.body.data.code);
    const cb = await request(
      server.baseUrl,
      `/api/v1/auth/oidc/callback?code=${started.body.data.code}&state=lab`
    );
    assert.equal(cb.status, 200, JSON.stringify(cb.body));
    assert.ok(cb.body.data.access_token);
  } finally {
    await server.close();
  }
});

test('P1: asset owner cannot list other owners exceptions', async () => {
  const server = await startTestServer();
  try {
    const adminLogin = await login(server.baseUrl, 'security.admin');
    const adminTok = adminLogin.body.data.access_token;
    const adminId = adminLogin.body.data.user.id;

    const assetRes = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        hostname: `exc-acl-${Date.now()}`,
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'low',
        owner_user_id: adminId
      })
    });
    assert.equal(assetRes.status, 201, JSON.stringify(assetRes.body));
    const assetId = assetRes.body.data.id;

    const ctx = await db.query(`
      SELECT c.id AS control_id, p.id AS policy_id, pv.id AS policy_version_id
      FROM controls c
      JOIN policy_versions pv ON pv.id = c.policy_version_id
      JOIN policies p ON p.id = pv.policy_id
      LIMIT 1
    `);
    assert.ok(ctx.rows[0], 'seed control required');
    const finding = await db.query(
      `INSERT INTO findings (
         asset_id, control_id, policy_id, policy_version_id, severity, status, risk_score, owner_user_id
       ) VALUES ($1, $2, $3, $4, 'high', 'open', 80, $5)
       RETURNING id`,
      [assetId, ctx.rows[0].control_id, ctx.rows[0].policy_id, ctx.rows[0].policy_version_id, adminId]
    );
    const findingId = finding.rows[0].id;
    const validUntil = new Date(Date.now() + 7 * 86400000).toISOString();
    const created = await request(server.baseUrl, '/api/v1/exceptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        finding_id: findingId,
        reason: 'lab isolation test',
        business_justification: 'prove exception list ACL',
        compensating_control: 'temporary accept',
        valid_until: validUntil
      })
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const exceptionId = created.body.data.id;

    const ownerLogin = await login(server.baseUrl, 'asset.owner');
    const ownerList = await request(server.baseUrl, '/api/v1/exceptions', {
      headers: { Authorization: `Bearer ${ownerLogin.body.data.access_token}` }
    });
    assert.equal(ownerList.status, 200);
    const ownerIds = (ownerList.body.data || []).map((r) => r.id);
    assert.equal(ownerIds.includes(exceptionId), false);

    const adminList = await request(server.baseUrl, '/api/v1/exceptions', {
      headers: { Authorization: `Bearer ${adminTok}` }
    });
    assert.equal(adminList.status, 200);
    const adminIds = (adminList.body.data || []).map((r) => r.id);
    assert.equal(adminIds.includes(exceptionId), true);
  } finally {
    await server.close();
  }
});

test('P1: asset owner cannot GET another owners asset', async () => {
  const server = await startTestServer();
  try {
    const adminLogin = await login(server.baseUrl, 'security.admin');
    assert.equal(adminLogin.status, 200);
    const adminTok = adminLogin.body.data.access_token;
    const created = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        hostname: `acl-admin-only-${Date.now()}`,
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'low',
        owner_user_id: adminLogin.body.data.user.id
      })
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const assetId = created.body.data.id;

    const ownerLogin = await login(server.baseUrl, 'asset.owner');
    assert.equal(ownerLogin.status, 200);
    const ownerTok = ownerLogin.body.data.access_token;
    const denied = await request(server.baseUrl, `/api/v1/assets/${assetId}`, {
      headers: { Authorization: `Bearer ${ownerTok}` }
    });
    assert.equal(denied.status, 403);

    const allowed = await request(server.baseUrl, `/api/v1/assets/${assetId}`, {
      headers: { Authorization: `Bearer ${adminTok}` }
    });
    assert.equal(allowed.status, 200);
  } finally {
    await server.close();
  }
});

test('P1: CMDB CSV import upserts assets', async () => {
  const server = await startTestServer();
  try {
    const adminLogin = await login(server.baseUrl, 'security.admin');
    const auth = { Authorization: `Bearer ${adminLogin.body.data.access_token}` };
    const csv = [
      'hostname,technology_type,environment,criticality,source_external_id',
      `cmdb-host-${Date.now()},linux,dev,low,ext-cmdb-1`
    ].join('\n');
    const res = await request(server.baseUrl, '/api/v1/imports/cmdb', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ csv })
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.ok(res.body.data.imported >= 1);
  } finally {
    await server.close();
  }
});

test('P1: SIEM emit writes JSONL file', async () => {
  const dir = siemDir();
  fs.mkdirSync(dir, { recursive: true });
  const result = await emitSiem({ event_type: 'finding.create', severity: 'critical', finding_id: 'test' });
  assert.ok(fs.existsSync(result.file));
  const content = fs.readFileSync(result.file, 'utf8');
  assert.match(content, /finding\.create/);
});

test('P1: stub ticket creates LAB external_ticket_id', async () => {
  const server = await startTestServer();
  try {
    const adminLogin = await login(server.baseUrl, 'security.admin');
    const auth = { Authorization: `Bearer ${adminLogin.body.data.access_token}` };
    let findingId;
    const existing = await db.query('SELECT id FROM findings LIMIT 1');
    if (existing.rows[0]) {
      findingId = existing.rows[0].id;
    } else {
      const ctx = await db.query(`
        SELECT a.id AS asset_id, c.id AS control_id, p.id AS policy_id, pv.id AS policy_version_id
        FROM assets a
        CROSS JOIN controls c
        JOIN policy_versions pv ON pv.id = c.policy_version_id
        JOIN policies p ON p.id = pv.policy_id
        WHERE a.hostname = 'linux-bad-01'
        LIMIT 1
      `);
      assert.ok(ctx.rows[0], 'seed asset/control required');
      const inserted = await db.query(
        `INSERT INTO findings (
           asset_id, control_id, policy_id, policy_version_id, severity, status, risk_score
         ) VALUES ($1, $2, $3, $4, 'high', 'open', 80)
         RETURNING id`,
        [ctx.rows[0].asset_id, ctx.rows[0].control_id, ctx.rows[0].policy_id, ctx.rows[0].policy_version_id]
      );
      findingId = inserted.rows[0].id;
    }
    const ticket = await request(server.baseUrl, `/api/v1/findings/${findingId}/ticket`, {
      method: 'POST',
      headers: auth,
      body: '{}'
    });
    assert.equal(ticket.status, 201, JSON.stringify(ticket.body));
    assert.match(ticket.body.data.external_ticket_id, /^LAB-\d+$/);
  } finally {
    await server.close();
  }
});

test('P1: report schedule create + processDueReportSchedules', async () => {
  const server = await startTestServer();
  try {
    const adminLogin = await login(server.baseUrl, 'security.admin');
    const auth = { Authorization: `Bearer ${adminLogin.body.data.access_token}` };
    const created = await request(server.baseUrl, '/api/v1/report-schedules', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        report_type: 'compliance',
        format: 'csv',
        cron_expression: '0 * * * *',
        recipients: ['auditor@example.invalid']
      })
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const scheduleId = created.body.data.id;
    // Isolate: other due schedules can fill FOR UPDATE … LIMIT 5 and starve this one.
    await db.query('UPDATE report_schedules SET enabled = false WHERE id <> $1', [scheduleId]);
    await db.query(
      `UPDATE report_schedules SET enabled = true, next_run_at = now() - interval '1 minute' WHERE id = $1`,
      [scheduleId]
    );
    const n = await processDueReportSchedules(db.pool);
    assert.ok(n >= 1);
    const reports = await db.query(
      `SELECT id, status FROM reports WHERE generated_by = $1 ORDER BY created_at DESC LIMIT 1`,
      [created.body.data.created_by]
    );
    assert.ok(reports.rows[0]);
    const notes = await db.query(
      `SELECT id FROM notification_events WHERE event_type = 'report.scheduled' AND metadata->>'schedule_id' = $1`,
      [scheduleId]
    );
    assert.ok(notes.rows.length >= 1, 'notification_events should be queued for recipients');

    // Drain report file generation
    for (let i = 0; i < 5; i += 1) {
      const done = await processNextReport(db.pool);
      if (done) break;
    }
    const ready = await db.query('SELECT status, file_location FROM reports WHERE id = $1', [reports.rows[0].id]);
    assert.equal(ready.rows[0].status, 'completed');
    assert.ok(ready.rows[0].file_location);
    assert.ok(fs.existsSync(path.resolve(process.env.REPORT_STORE_PATH, ready.rows[0].file_location)));
  } finally {
    await server.close();
  }
});

test('P1: integration worker polls Postgres jobs', async () => {
  const job = await enqueueIntegrationJob(db.pool, 'siem_forward', {
    event: { event_type: 'test.integration', severity: 'high' }
  });
  assert.ok(job.id);
  let done = false;
  for (let i = 0; i < 10; i += 1) {
    await processNextIntegrationJob(db.pool);
    const row = await db.query('SELECT status FROM integration_jobs WHERE id = $1', [job.id]);
    if (row.rows[0]?.status === 'completed' || row.rows[0]?.status === 'failed') {
      done = true;
      assert.equal(row.rows[0].status, 'completed');
      break;
    }
  }
  assert.equal(done, true, 'integration job should be claimed and completed');
});

test('P1: MFA enroll encrypts secret', async () => {
  const server = await startTestServer();
  try {
    const adminLogin = await login(server.baseUrl, 'security.admin');
    const auth = { Authorization: `Bearer ${adminLogin.body.data.access_token}` };
    const enrolled = await request(server.baseUrl, '/api/v1/auth/mfa/enroll', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ secret: 'JBSWY3DPEHPK3PXP' })
    });
    assert.equal(enrolled.status, 201, JSON.stringify(enrolled.body));
    assert.ok(enrolled.body.data.otpauth_secret);
    const row = await db.query(
      'SELECT mfa_secret_encrypted, mfa_enabled FROM app_users WHERE username = $1',
      ['security.admin']
    );
    assert.equal(row.rows[0].mfa_enabled, true);
    assert.notEqual(row.rows[0].mfa_secret_encrypted, 'JBSWY3DPEHPK3PXP');
    assert.match(row.rows[0].mfa_secret_encrypted, /:/);
  } finally {
    await server.close();
  }
});

test('P1: asset owner cannot scan another owners asset', async () => {
  const server = await startTestServer();
  try {
    const adminLogin = await login(server.baseUrl, 'security.admin');
    const adminTok = adminLogin.body.data.access_token;
    const created = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminTok}` },
      body: JSON.stringify({
        hostname: `acl-scan-${Date.now()}`,
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'low',
        owner_user_id: adminLogin.body.data.user.id
      })
    });
    assert.equal(created.status, 201);
    const ownerLogin = await login(server.baseUrl, 'asset.owner');
    const denied = await request(server.baseUrl, '/api/v1/scans', {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerLogin.body.data.access_token}` },
      body: JSON.stringify({
        policy_version_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002',
        asset_ids: [created.body.data.id]
      })
    });
    assert.equal(denied.status, 403);
  } finally {
    await server.close();
  }
});

test('P1: worker heartbeat appears in /metrics', async () => {
  await upsertWorkerHeartbeat(db.pool, 'test-scanner-hb', 'scanner');
  const server = await startTestServer();
  try {
    const res = await fetch(`${server.baseUrl}/metrics`);
    const text = await res.text();
    assert.match(text, /aegis_worker_heartbeat_seconds\{worker="test-scanner-hb"\}/);
  } finally {
    await server.close();
  }
});

test('P1: login rate limit returns 429', async () => {
  resetRateLimits();
  const server = await startTestServer();
  try {
    const ip = `ratelimit-test-${Date.now()}`;
    let saw429 = false;
    for (let i = 0; i < 25; i += 1) {
      const res = await request(server.baseUrl, '/api/v1/auth/login', {
        method: 'POST',
        headers: { 'X-Forwarded-For': ip },
        body: JSON.stringify({ username: 'security.admin', password: 'wrong' })
      });
      if (res.status === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true);
  } finally {
    await server.close();
    resetRateLimits();
  }
});

test('P1: /metrics returns prometheus text', async () => {
  const server = await startTestServer();
  try {
    const res = await fetch(`${server.baseUrl}/metrics`);
    assert.equal(res.status, 200);
    const text = await res.text();
    assert.match(text, /aegis_http_requests_total/);
    assert.match(text, /aegis_job_queue_depth/);
  } finally {
    await server.close();
  }
});

test('P1: APP_ENV=prod refuses default JWT_SECRET', () => {
  const root = path.resolve(__dirname, '../..');
  const script = `
    process.env.APP_ENV = 'prod';
    process.env.JWT_SECRET = 'change-me-in-dev-only';
    process.env.CREDENTIAL_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.PORT = '0';
    require(${JSON.stringify(path.join(root, 'apps/api-server/src/server.js'))});
  `;
  const result = spawnSync(process.execPath, ['-e', script], {
    cwd: root,
    encoding: 'utf8',
    timeout: 5000,
    env: { ...process.env, APP_ENV: 'prod', JWT_SECRET: 'change-me-in-dev-only' }
  });
  assert.notEqual(result.status, 0);
  assert.match(`${result.stderr}${result.stdout}`, /JWT_SECRET|Refusing to start/i);
});
