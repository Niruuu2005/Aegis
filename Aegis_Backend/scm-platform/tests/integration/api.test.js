const assert = require('node:assert/strict');
const test = require('node:test');
const { before } = require('node:test');
const fs = require('node:fs');
const path = require('path');
const db = require('../../apps/api-server/src/db');
const { createApp } = require('../../apps/api-server/src/app');
const { loadConfig } = require('../../apps/api-server/src/config');
const { processNextJob, processExpiredExceptions, processDueSchedules } = require('../../apps/scanner-worker');
const { processNextReport } = require('../../apps/report-worker');
const { assertDbReady } = require('../helpers/db-preflight');

process.env.CREDENTIAL_KEY = process.env.CREDENTIAL_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.REPORT_STORE_PATH = process.env.REPORT_STORE_PATH || path.resolve(__dirname, '../../data/reports');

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
  return {
    status: response.status,
    body: text ? JSON.parse(text) : null
  };
}

async function login(baseUrl, username, password = 'ChangeMe123!') {
  const response = await request(baseUrl, '/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });
  assert.equal(response.status, 200, JSON.stringify(response.body));
  return response.body.data.access_token;
}

test('Integration: login rejects invalid credentials', async () => {
  const server = await startTestServer();
  try {
    const bad = await request(server.baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: 'security.admin', password: 'wrong' })
    });
    assert.equal(bad.status, 401);
  } finally {
    await server.close();
  }
});

test('Integration: scan → findings → exception → report loop', async () => {
  const server = await startTestServer();
  try {
    const adminToken = await login(server.baseUrl, 'security.admin');
    const approverToken = await login(server.baseUrl, 'risk.approver');
    const auth = { Authorization: `Bearer ${adminToken}` };

    // Use seeded published policy + fixture assets when present; otherwise create
    let policyVersionId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002';
    let goodAssetId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001';
    let badAssetId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0002';

    const seededVersion = await db.query('SELECT id FROM policy_versions WHERE id = $1', [policyVersionId]);
    if (!seededVersion.rows[0]) {
      const policy = await request(server.baseUrl, '/api/v1/policies', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          name: `Loop Policy ${Date.now()}`,
          technology_type: 'linux',
          change_summary: 'loop'
        })
      });
      assert.equal(policy.status, 201);
      policyVersionId = policy.body.data.latest_version.id;
      await request(server.baseUrl, `/api/v1/policy-versions/${policyVersionId}/controls`, {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          control_code: 'LINUX-SSH-01',
          title: 'SSH PermitRootLogin disabled',
          severity: 'critical',
          expected_value: { PermitRootLogin: 'no' },
          check_logic: { plugin: 'fixture-linux', rule: 'ssh_permit_root_login', fixture_key: 'hostname' }
        })
      });
      await request(server.baseUrl, `/api/v1/policy-versions/${policyVersionId}/publish`, {
        method: 'POST',
        headers: auth
      });

      const good = await request(server.baseUrl, '/api/v1/assets', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          hostname: 'linux-good-01',
          technology_type: 'linux',
          environment: 'dev',
          criticality: 'medium',
          owner_user_id: '00000000-0000-0000-0000-000000000001',
          tags: { fixture: 'pass' }
        })
      });
      const bad = await request(server.baseUrl, '/api/v1/assets', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          hostname: 'linux-bad-01',
          technology_type: 'linux',
          environment: 'prod',
          criticality: 'high',
          owner_user_id: '00000000-0000-0000-0000-000000000001',
          fallback_owner_user_id: '00000000-0000-0000-0000-000000000002',
          tags: { fixture: 'fail' }
        })
      });
      goodAssetId = good.body.data.id;
      badAssetId = bad.body.data.id;
    }

    const scan = await request(server.baseUrl, '/api/v1/scans', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        policy_version_id: policyVersionId,
        asset_ids: [goodAssetId, badAssetId],
        trigger_type: 'manual'
      })
    });
    assert.equal(scan.status, 201, JSON.stringify(scan.body));
    assert.ok(scan.body.data.jobs.length >= 2);

    let processed = 0;
    for (let i = 0; i < 10; i += 1) {
      const did = await processNextJob();
      if (did) processed += 1;
      if (processed >= 2) break;
    }
    assert.ok(processed >= 2, 'expected scanner to process both jobs');

    const findings = await request(server.baseUrl, '/api/v1/findings?status=open', {
      headers: auth
    });
    assert.equal(findings.status, 200);
    assert.ok(findings.body.data.length >= 1, 'expected open findings from failing fixture');

    const findingId = findings.body.data[0].id;
    const exc = await request(server.baseUrl, '/api/v1/exceptions', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        finding_id: findingId,
        reason: 'Temporary waiver',
        business_justification: 'Migration window',
        compensating_control: 'Network ACL',
        valid_until: new Date(Date.now() + 86400000).toISOString()
      })
    });
    assert.equal(exc.status, 201, JSON.stringify(exc.body));

    const approve = await request(server.baseUrl, `/api/v1/exceptions/${exc.body.data.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${approverToken}` },
      body: JSON.stringify({ comments: 'ok for now' })
    });
    assert.equal(approve.status, 200);

    await db.query(
      `UPDATE exception_requests SET valid_until = now() - interval '1 hour' WHERE id = $1`,
      [exc.body.data.id]
    );
    const expiredCount = await processExpiredExceptions();
    assert.ok(expiredCount >= 1, 'expected expiry job to process exception');
    const expired = await db.query('SELECT status FROM exception_requests WHERE id = $1', [exc.body.data.id]);
    assert.equal(expired.rows[0].status, 'expired');
    const findingStatus = await db.query('SELECT status FROM findings WHERE id = $1', [findingId]);
    assert.equal(findingStatus.rows[0].status, 'reopened');
    const notify = await db.query(
      `SELECT recipient FROM notification_events WHERE event_type = 'exception.expired' ORDER BY created_at DESC LIMIT 1`
    );
    const ownerEmail = await db.query(
      `SELECT u.email FROM findings f JOIN app_users u ON u.id = f.owner_user_id WHERE f.id = $1`,
      [findingId]
    );
    assert.equal(notify.rows[0]?.recipient, ownerEmail.rows[0].email);
    assert.match(notify.rows[0].recipient, /@example\.invalid$/);

    const hourly = await request(server.baseUrl, '/api/v1/scan-schedules', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        name: 'hourly-fixture',
        policy_version_id: policyVersionId,
        asset_ids: [goodAssetId],
        cron_expression: '0 * * * *'
      })
    });
    assert.equal(hourly.status, 201, JSON.stringify(hourly.body));
    const nextRun = new Date(hourly.body.data.next_run_at);
    const deltaMs = nextRun.getTime() - Date.now();
    assert.ok(deltaMs > 0, 'next_run_at must be in the future');
    assert.ok(deltaMs < 61 * 60 * 1000, 'hourly cron must advance to next hour, not +1 day');

    const badScheduleId = 'cccccccc-cccc-cccc-cccc-cccccccc0001';
    await db.query('DELETE FROM scan_schedules WHERE id = $1', [badScheduleId]);
    await db.query(
      `INSERT INTO scan_schedules (id, name, policy_version_id, asset_ids, cron_expression, enabled, next_run_at, created_by)
       VALUES ($1, 'broken', $2, '[]'::jsonb, 'not-a-cron', true, now() - interval '1 minute', $3)`,
      [badScheduleId, policyVersionId, '00000000-0000-0000-0000-000000000001']
    );
    await processDueSchedules();
    const disabled = await db.query('SELECT enabled, next_run_at FROM scan_schedules WHERE id = $1', [badScheduleId]);
    assert.equal(disabled.rows[0].enabled, false);

    const badFormat = await request(server.baseUrl, '/api/v1/reports', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ type: 'compliance', format: 'xlsx' })
    });
    assert.equal(badFormat.status, 400);

    const cred = await request(server.baseUrl, `/api/v1/assets/${badAssetId}/credentials`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ label: 'ssh', username: 'scan', secret: 'never-leak-me' })
    });
    assert.equal(cred.status, 201, JSON.stringify(cred.body));
    assert.equal(cred.body.data.secret, undefined);
    assert.equal(cred.body.data.secret_encrypted, undefined);
    const credList = await request(server.baseUrl, `/api/v1/assets/${badAssetId}/credentials`, { headers: auth });
    assert.equal(credList.status, 200);
    assert.equal(credList.body.data[0].secret_encrypted, undefined);

    const dashboard = await request(server.baseUrl, '/api/v1/dashboard', { headers: auth });
    assert.equal(dashboard.status, 200);
    assert.ok(dashboard.body.data);

    fs.mkdirSync(process.env.REPORT_STORE_PATH, { recursive: true });
    const report = await request(server.baseUrl, '/api/v1/reports', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ type: 'compliance', format: 'csv', filters: {} })
    });
    assert.equal(report.status, 202, JSON.stringify(report.body));

    let reportDone = false;
    for (let i = 0; i < 5; i += 1) {
      reportDone = await processNextReport();
      if (reportDone) break;
    }
    assert.ok(reportDone, 'report worker should complete');

    const reportMeta = await request(server.baseUrl, `/api/v1/reports/${report.body.data.id}`, { headers: auth });
    assert.equal(reportMeta.status, 200);
    assert.equal(reportMeta.body.data.status, 'completed');
    assert.ok(reportMeta.body.data.file_location);

    const filePath = path.join(process.env.REPORT_STORE_PATH, reportMeta.body.data.file_location);
    assert.ok(fs.existsSync(filePath), `report file missing at ${filePath}`);
  } finally {
    await server.close();
  }
});
