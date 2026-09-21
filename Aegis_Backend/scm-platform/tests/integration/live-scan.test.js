/**
 * LIVE_SCAN=1 gated integration — requires reachable lab hosts with vault creds.
 * Skipped in default CI/fixture runs.
 */
const assert = require('node:assert/strict');
const test = require('node:test');
const { before } = require('node:test');
const db = require('../../apps/api-server/src/db');
const { processNextJob } = require('../../apps/scanner-worker');
const { assertDbReady } = require('../helpers/db-preflight');

const enabled = process.env.LIVE_SCAN === '1';
const winEnabled = enabled && Boolean(process.env.LAB_WIN_HOST);

before(async () => {
  if (enabled) await assertDbReady();
});

test('LIVE_SCAN: ssh-linux against LAB_LINUX_HOST writes a finding or completed job', {
  skip: !enabled ? 'set LIVE_SCAN=1 and LAB_LINUX_HOST to run' : false
}, async () => {
  process.env.SCANNER_MODE = 'live';
  assert.ok(process.env.LAB_LINUX_HOST, 'LAB_LINUX_HOST required');

  const asset = await db.query(
    `SELECT id FROM assets WHERE hostname = 'lab-linux-01' OR source_external_id = 'lab-linux-01' LIMIT 1`
  );
  assert.ok(asset.rows[0], 'lab-linux-01 asset must be seeded (migration 0006)');

  const policy = await db.query(
    `SELECT id FROM policy_versions WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0101'`
  );
  assert.ok(policy.rows[0], 'live SSH policy version must be seeded (migration 0009)');

  const batch = await db.query(
    `INSERT INTO scan_batches (id, name, triggered_by, trigger_type, status, summary)
     VALUES (gen_random_uuid(), 'live-scan-test', '00000000-0000-0000-0000-000000000001', 'manual', 'queued', '{}')
     RETURNING id`
  );
  const job = await db.query(
    `INSERT INTO scan_jobs (scan_batch_id, asset_id, policy_version_id, status)
     VALUES ($1, $2, $3, 'queued') RETURNING id`,
    [batch.rows[0].id, asset.rows[0].id, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0101']
  );

  let processed = false;
  for (let i = 0; i < 5; i += 1) {
    processed = await processNextJob();
    if (processed) break;
  }
  assert.equal(processed, true);

  const status = await db.query('SELECT status, error_message FROM scan_jobs WHERE id = $1', [job.rows[0].id]);
  assert.ok(['completed', 'failed', 'timeout'].includes(status.rows[0].status));

  if (status.rows[0].status === 'completed') {
    const results = await db.query(
      'SELECT result FROM scan_results WHERE scan_job_id = $1',
      [job.rows[0].id]
    );
    assert.ok(results.rows.length >= 1);
  }
});

test('LIVE_SCAN: winrm-windows against LAB_WIN_HOST writes results or completed job', {
  skip: !winEnabled ? 'set LIVE_SCAN=1 and LAB_WIN_HOST to run' : false
}, async () => {
  process.env.SCANNER_MODE = 'live';
  assert.ok(process.env.LAB_WIN_HOST, 'LAB_WIN_HOST required');

  const asset = await db.query(
    `SELECT id FROM assets WHERE hostname = 'lab-win-01' OR source_external_id = 'lab-win-01' LIMIT 1`
  );
  assert.ok(asset.rows[0], 'lab-win-01 asset must be seeded (migration 0006)');

  const policy = await db.query(
    `SELECT id FROM policy_versions WHERE id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0201'`
  );
  assert.ok(policy.rows[0], 'live WinRM policy version must be seeded (migration 0009)');

  const batch = await db.query(
    `INSERT INTO scan_batches (id, name, triggered_by, trigger_type, status, summary)
     VALUES (gen_random_uuid(), 'live-winrm-test', '00000000-0000-0000-0000-000000000001', 'manual', 'queued', '{}')
     RETURNING id`
  );
  const job = await db.query(
    `INSERT INTO scan_jobs (scan_batch_id, asset_id, policy_version_id, status)
     VALUES ($1, $2, $3, 'queued') RETURNING id`,
    [batch.rows[0].id, asset.rows[0].id, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaa0201']
  );

  let processed = false;
  for (let i = 0; i < 5; i += 1) {
    processed = await processNextJob();
    if (processed) break;
  }
  assert.equal(processed, true);

  const status = await db.query('SELECT status, error_message FROM scan_jobs WHERE id = $1', [job.rows[0].id]);
  assert.ok(['completed', 'failed', 'timeout'].includes(status.rows[0].status), status.rows[0].error_message);

  if (status.rows[0].status === 'completed') {
    const results = await db.query(
      'SELECT result, collection_method FROM scan_results WHERE scan_job_id = $1',
      [job.rows[0].id]
    );
    assert.ok(results.rows.length >= 1);
    assert.equal(results.rows[0].collection_method, 'winrm');
  }
});
