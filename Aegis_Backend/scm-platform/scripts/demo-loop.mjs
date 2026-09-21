#!/usr/bin/env node
/**
 * P0 fixture MVP demo loop proof.
 *
 * Default: start an embedded API against DATABASE_URL and drive
 * Asset → Scan → Finding → Exception (SoD + expiry) → Report.
 *
 * Against Compose (API already up, same DB):
 *   DEMO_BASE_URL=http://127.0.0.1:8080 node scripts/demo-loop.mjs
 *
 * Requires migrated Postgres (0001–0005) and CREDENTIAL_KEY.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

process.env.CREDENTIAL_KEY =
  process.env.CREDENTIAL_KEY ||
  '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
process.env.REPORT_STORE_PATH =
  process.env.REPORT_STORE_PATH || path.join(root, 'data', 'reports');
process.env.FEATURE_AUTH_REQUIRED = process.env.FEATURE_AUTH_REQUIRED || 'true';
process.env.FEATURE_LOCAL_AUTH = process.env.FEATURE_LOCAL_AUTH || 'true';

const db = require('../apps/api-server/src/db');
const { createApp } = require('../apps/api-server/src/app');
const { loadConfig } = require('../apps/api-server/src/config');
const { processNextJob, processExpiredExceptions } = require('../apps/scanner-worker');
const { processNextReport } = require('../apps/report-worker');

const PASSWORD = 'ChangeMe123!';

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
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: response.status, body };
}

async function login(baseUrl, username) {
  const res = await request(baseUrl, '/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password: PASSWORD })
  });
  assert.equal(res.status, 200, `login ${username}: ${JSON.stringify(res.body)}`);
  return res.body.data.access_token;
}

async function startEmbedded() {
  const config = loadConfig({ PORT: '0' });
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

async function main() {
  fs.mkdirSync(process.env.REPORT_STORE_PATH, { recursive: true });

  const external = process.env.DEMO_BASE_URL;
  let close = async () => {};
  let baseUrl = external;

  if (!baseUrl) {
    const embedded = await startEmbedded();
    baseUrl = embedded.baseUrl;
    close = embedded.close;
    console.log(`demo-loop: embedded API at ${baseUrl}`);
  } else {
    console.log(`demo-loop: external API at ${baseUrl}`);
  }

  try {
    const ready = await request(baseUrl, '/health/ready');
    assert.equal(ready.status, 200, JSON.stringify(ready.body));
    assert.equal(ready.body.data.dependencies.database, 'connected');
    assert.equal(ready.body.data.dependencies.queue, 'unused_db_poll');
    console.log('ok: /health/ready (DB only)');

    const adminToken = await login(baseUrl, 'security.admin');
    const approverToken = await login(baseUrl, 'risk.approver');
    const auth = { Authorization: `Bearer ${adminToken}` };

    let policyVersionId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0002';
    let goodAssetId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0001';
    let badAssetId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbb0002';

    const seeded = await db.query('SELECT id FROM policy_versions WHERE id = $1 AND status = $2', [
      policyVersionId,
      'published'
    ]);
    if (!seeded.rows[0]) {
      const policy = await request(baseUrl, '/api/v1/policies', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          name: `Demo Loop Policy ${Date.now()}`,
          technology_type: 'linux',
          change_summary: 'demo-loop'
        })
      });
      assert.equal(policy.status, 201, JSON.stringify(policy.body));
      policyVersionId = policy.body.data.latest_version.id;
      await request(baseUrl, `/api/v1/policy-versions/${policyVersionId}/controls`, {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          control_code: 'LINUX-SSH-01',
          title: 'SSH PermitRootLogin disabled',
          severity: 'critical',
          expected_value: { PermitRootLogin: 'no' },
          check_logic: {
            plugin: 'fixture-linux',
            rule: 'ssh_permit_root_login',
            fixture_key: 'hostname'
          }
        })
      });
      const published = await request(baseUrl, `/api/v1/policy-versions/${policyVersionId}/publish`, {
        method: 'POST',
        headers: auth
      });
      assert.equal(published.status, 200, JSON.stringify(published.body));

      const good = await request(baseUrl, '/api/v1/assets', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          hostname: `linux-good-demo-${Date.now()}`,
          technology_type: 'linux',
          environment: 'dev',
          criticality: 'medium',
          owner_user_id: '00000000-0000-0000-0000-000000000001',
          tags: { fixture: 'pass' }
        })
      });
      const bad = await request(baseUrl, '/api/v1/assets', {
        method: 'POST',
        headers: auth,
        body: JSON.stringify({
          hostname: `linux-bad-demo-${Date.now()}`,
          technology_type: 'linux',
          environment: 'prod',
          criticality: 'high',
          owner_user_id: '00000000-0000-0000-0000-000000000001',
          fallback_owner_user_id: '00000000-0000-0000-0000-000000000002',
          tags: { fixture: 'fail' }
        })
      });
      assert.equal(good.status, 201, JSON.stringify(good.body));
      assert.equal(bad.status, 201, JSON.stringify(bad.body));
      goodAssetId = good.body.data.id;
      badAssetId = bad.body.data.id;
      console.log('ok: created policy + fixture assets (seeds absent)');
    } else {
      console.log('ok: seeded policy + fixture assets');
    }

    const scan = await request(baseUrl, '/api/v1/scans', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        policy_version_id: policyVersionId,
        asset_ids: [goodAssetId, badAssetId],
        trigger_type: 'manual'
      })
    });
    assert.equal(scan.status, 201, JSON.stringify(scan.body));
    const batchId = scan.body.data.id;

    let processed = 0;
    for (let i = 0; i < 20; i += 1) {
      if (await processNextJob()) processed += 1;
      if (processed >= 2) break;
    }
    assert.ok(processed >= 2, 'scanner did not process jobs');

    let completed = false;
    for (let i = 0; i < 30; i += 1) {
      const batch = await request(baseUrl, `/api/v1/scans/${batchId}`, { headers: auth });
      if (batch.body?.data?.status === 'completed') {
        completed = true;
        break;
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(completed, 'scan batch did not complete');
    console.log('ok: scan completed');

    const findings = await request(baseUrl, '/api/v1/findings?status=open', { headers: auth });
    assert.equal(findings.status, 200);
    const badFinding = findings.body.data.find((f) => f.asset_id === badAssetId)
      || findings.body.data[0];
    assert.ok(badFinding, 'expected open finding on bad host');
    console.log('ok: findings on failing fixture');

    const exc = await request(baseUrl, '/api/v1/exceptions', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({
        finding_id: badFinding.id,
        reason: 'Demo waiver',
        business_justification: 'demo-loop',
        compensating_control: 'ACL',
        valid_until: new Date(Date.now() + 86400000).toISOString()
      })
    });
    assert.equal(exc.status, 201, JSON.stringify(exc.body));
    const exceptionId = exc.body.data.id;

    const selfApprove = await request(baseUrl, `/api/v1/exceptions/${exceptionId}/approve`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ comments: 'should fail SoD' })
    });
    assert.equal(selfApprove.status, 409, `SoD self-approve must fail: ${JSON.stringify(selfApprove.body)}`);
    console.log('ok: SoD blocks self-approve');

    const approve = await request(baseUrl, `/api/v1/exceptions/${exceptionId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${approverToken}` },
      body: JSON.stringify({ comments: 'approved for demo' })
    });
    assert.equal(approve.status, 200, JSON.stringify(approve.body));
    console.log('ok: risk.approver approved');

    await db.query(
      `UPDATE exception_requests SET valid_until = now() - interval '1 hour' WHERE id = $1`,
      [exceptionId]
    );
    const expiredCount = await processExpiredExceptions();
    assert.ok(expiredCount >= 1);
    const expired = await db.query('SELECT status FROM exception_requests WHERE id = $1', [exceptionId]);
    assert.equal(expired.rows[0].status, 'expired');
    const findingRow = await db.query('SELECT status FROM findings WHERE id = $1', [badFinding.id]);
    assert.equal(findingRow.rows[0].status, 'reopened');
    console.log('ok: exception expiry reopened finding');

    const report = await request(baseUrl, '/api/v1/reports', {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ type: 'compliance', format: 'csv', filters: {} })
    });
    assert.equal(report.status, 202, JSON.stringify(report.body));

    let reportDone = false;
    for (let i = 0; i < 10; i += 1) {
      reportDone = await processNextReport();
      if (reportDone) break;
    }
    assert.ok(reportDone, 'report worker did not complete');

    const reportMeta = await request(baseUrl, `/api/v1/reports/${report.body.data.id}`, {
      headers: auth
    });
    assert.equal(reportMeta.body.data.status, 'completed');
    const filePath = path.join(process.env.REPORT_STORE_PATH, reportMeta.body.data.file_location);
    assert.ok(fs.existsSync(filePath), `missing report file ${filePath}`);
    console.log('ok: report file written');

    console.log('\nP0 demo-loop PASSED');
  } finally {
    await close();
    try {
      await db.pool.end();
    } catch {
      /* ignore */
    }
  }
}

main().catch((err) => {
  console.error('demo-loop FAILED:', err.message || err);
  process.exit(1);
});
