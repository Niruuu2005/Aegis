const { Pool } = require('pg');
const { randomUUID } = require('crypto');
const path = require('path');
const { evaluateControl, getPlugin, scannerMode } = require('../../packages/scanner-plugins');
const { evaluateFinding, slaDueAt } = require('../../packages/risk-engine');
const { hashEvidence, maskSecrets } = require('../api-server/src/crypto');
const { nextRunAfter } = require('../api-server/src/cron');
const { buildDynamicAssetFilter } = require('../api-server/src/dynamic-query');
const { resolveSecret } = require('../../packages/integrations/vault');
const { emit: emitSiem } = require('../../packages/integrations/siem');
const { upsertWorkerHeartbeat } = require('../api-server/src/worker-heartbeat');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL ||
    `postgres://${process.env.DB_USER || 'scm'}:${process.env.DB_PASSWORD || 'scm'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'scm'}`
});

const WORKER_ID = process.env.WORKER_ID || process.env.SCANNER_WORKER_ID || `scanner-${randomUUID()}`;
const WORKER_ZONE = process.env.WORKER_ZONE ? process.env.WORKER_ZONE.trim().toLowerCase() : null;
const POLL_INTERVAL_MS = Number(process.env.SCANNER_POLL_MS || 2000);
const JOB_TIMEOUT_MS = Number(process.env.SCANNER_JOB_TIMEOUT_SECONDS || 900) * 1000;

function applyLabHostOverrides(asset) {
  if (!asset || scannerMode() !== 'live') return asset;
  const tags = typeof asset.tags === 'string' ? JSON.parse(asset.tags || '{}') : (asset.tags || {});
  const next = { ...asset, tags: { ...tags } };
  if (asset.source_external_id === 'lab-linux-01' || asset.hostname === 'lab-linux-01') {
    if (process.env.LAB_LINUX_HOST) {
      next.ip_address = process.env.LAB_LINUX_HOST;
      next.fqdn = process.env.LAB_LINUX_HOST;
    }

    function assertLiveScanTarget(asset) {
      if (scannerMode() !== 'live') return;
      const tags = typeof asset.tags === 'string' ? JSON.parse(asset.tags || '{}') : (asset.tags || {});
      if (tags.live_scan_authorized !== true) {
        throw new Error(`live scan target is not administratively authorized: ${asset.hostname || asset.id}`);
      }
    }
    if (process.env.LAB_LINUX_SSH_PORT) {
      next.tags.ssh_port = String(process.env.LAB_LINUX_SSH_PORT);
    }
  }
  if (asset.source_external_id === 'lab-win-01' || asset.hostname === 'lab-win-01') {
    if (process.env.LAB_WIN_HOST) {
      next.ip_address = process.env.LAB_WIN_HOST;
      next.fqdn = process.env.LAB_WIN_HOST;
    }
    if (process.env.LAB_WIN_WINRM_PORT) {
      next.tags.winrm_port = String(process.env.LAB_WIN_WINRM_PORT);
    }
  }
  return next;
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => {
        const err = new Error(`${label || 'job'} timed out after ${ms}ms`);
        err.code = 'TIMEOUT';
        reject(err);
      }, ms);
    })
  ]);
}

function pluginNameFromControl(control) {
  const logic = typeof control.check_logic === 'string'
    ? JSON.parse(control.check_logic || '{}')
    : (control.check_logic || {});
  return logic.plugin || 'fixture-linux';
}

async function resolveCredential(client, asset) {
  return resolveSecret({ client, assetId: asset.id, asset });
}

async function setJobStatus(client, jobId, status) {
  await client.query(
    `UPDATE scan_jobs SET status = $1, updated_at = now() WHERE id = $2`,
    [status, jobId]
  );
}

async function upsertFinding(client, { asset, control, policyId, policyVersionId, resultId, evaluation }) {
  const active = await client.query(
    `SELECT id, status, repeat_count FROM findings
     WHERE asset_id = $1 AND control_id = $2 AND policy_version_id = $3
       AND status IN ('open','assigned','in_progress','exception_requested','exception_approved','fixed_pending_validation','reopened')
     LIMIT 1`,
    [asset.id, control.id, policyVersionId]
  );

  if (active.rows[0]) {
    const finding = active.rows[0];
    if (finding.status === 'fixed_pending_validation') {
      await client.query(
        `UPDATE findings SET status = 'reopened', closed_at = NULL, latest_scan_result_id = $1,
         last_detected_at = now(), updated_at = now() WHERE id = $2`,
        [resultId, finding.id]
      );
      return finding.id;
    }
    await client.query(
      `UPDATE findings SET repeat_count = repeat_count + 1, last_detected_at = now(),
       latest_scan_result_id = $1, risk_score = $2, risk_explanation = $3, updated_at = now()
       WHERE id = $4`,
      [resultId, evaluation.risk_score, JSON.stringify(evaluation.risk_explanation), finding.id]
    );
    return finding.id;
  }

  const insert = await client.query(
    `INSERT INTO findings (
      asset_id, control_id, policy_id, policy_version_id, latest_scan_result_id,
      status, severity, risk_score, risk_explanation, owner_user_id, sla_due_at
    ) VALUES ($1,$2,$3,$4,$5,'open',$6,$7,$8,$9,$10) RETURNING id`,
    [
      asset.id,
      control.id,
      policyId,
      policyVersionId,
      resultId,
      evaluation.severity,
      evaluation.risk_score,
      JSON.stringify(evaluation.risk_explanation),
      asset.owner_user_id,
      slaDueAt(evaluation.severity)
    ]
  );
  return insert.rows[0].id;
}

async function refreshBatchStatus(client, batchId) {
  const stats = await client.query(
    `SELECT
       COUNT(*) FILTER (WHERE status IN ('queued','running','assigned_to_worker','credential_resolved','connecting','collecting_evidence','evaluating_controls','uploading_results')) AS pending,
       COUNT(*) FILTER (WHERE status = 'failed' OR status = 'timeout') AS failed,
       COUNT(*) FILTER (WHERE status = 'cancelled') AS cancelled,
       COUNT(*) FILTER (WHERE status = 'completed') AS completed,
       COUNT(*) AS total
     FROM scan_jobs WHERE scan_batch_id = $1`,
    [batchId]
  );
  const row = stats.rows[0];
  if (Number(row.pending) > 0) {
    await client.query(
      `UPDATE scan_batches SET status = 'running', started_at = COALESCE(started_at, now()), updated_at = now() WHERE id = $1`,
      [batchId]
    );
    return;
  }

  let status = 'completed';
  if (Number(row.failed) > 0 && Number(row.completed) > 0) status = 'completed_with_errors';
  else if (Number(row.failed) > 0 && Number(row.completed) === 0) status = 'failed';
  else if (Number(row.cancelled) === Number(row.total)) status = 'cancelled';

  await client.query(
    `UPDATE scan_batches SET status = $1, completed_at = now(), updated_at = now() WHERE id = $2`,
    [status, batchId]
  );
}

async function processNextJob() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let query = `
      SELECT j.id, j.asset_id, j.policy_version_id, j.scan_batch_id
      FROM scan_jobs j
      JOIN assets a ON a.id = j.asset_id
      WHERE j.status = 'queued'
    `;
    const params = [];
    if (WORKER_ZONE) {
      params.push(WORKER_ZONE);
      query += ` AND (LOWER(COALESCE(a.tags->>'zone', a.tags->>'network_zone', '')) = $1)`;
    }
    query += `
      ORDER BY j.created_at ASC
      FOR UPDATE OF j SKIP LOCKED
      LIMIT 1
    `;

    const res = await client.query(query, params);

    if (res.rows.length === 0) {
      await client.query('COMMIT');
      return false;
    }

    const job = res.rows[0];
    console.log(`[${WORKER_ID}] Claimed job ${job.id} for asset ${job.asset_id}`);

    await client.query(
      `UPDATE scan_jobs SET status = 'assigned_to_worker', worker_id = $1, started_at = now(), updated_at = now() WHERE id = $2`,
      [WORKER_ID, job.id]
    );
    await client.query(
      `UPDATE scan_batches SET status = 'running', started_at = COALESCE(started_at, now()), updated_at = now() WHERE id = $1`,
      [job.scan_batch_id]
    );
    await client.query('COMMIT');

    try {
      await client.query('BEGIN');

      const assetRes = await client.query('SELECT * FROM assets WHERE id = $1', [job.asset_id]);
      let asset = assetRes.rows[0];
      if (!asset) throw new Error('asset not found');
      asset = applyLabHostOverrides(asset);
      assertLiveScanTarget(asset);

      const versionRes = await client.query(
        'SELECT pv.*, p.id AS policy_id FROM policy_versions pv JOIN policies p ON p.id = pv.policy_id WHERE pv.id = $1',
        [job.policy_version_id]
      );
      const version = versionRes.rows[0];
      if (!version || version.status !== 'published') throw new Error('policy version not published');

      const controlsRes = await client.query(
        'SELECT * FROM controls WHERE policy_version_id = $1 AND enabled = true ORDER BY control_code',
        [job.policy_version_id]
      );

      await setJobStatus(client, job.id, 'credential_resolved');
      const credential = await resolveCredential(client, asset);

      const runJob = async () => {
        await setJobStatus(client, job.id, 'connecting');
        const livePlugins = new Set();
        for (const control of controlsRes.rows) {
          const name = pluginNameFromControl(control);
          if ((name === 'ssh-linux' || name === 'winrm-windows') && scannerMode() === 'live' && credential?.secret) {
            livePlugins.add(name);
          }
        }
        for (const name of livePlugins) {
          const plugin = getPlugin(name);
          if (typeof plugin.connect === 'function') {
            await plugin.connect({ asset, credential });
          }
        }

        await setJobStatus(client, job.id, 'collecting_evidence');
        await setJobStatus(client, job.id, 'evaluating_controls');

        for (const control of controlsRes.rows) {
          const evaluation = await evaluateControl({ asset, control, credential });
          const maskedEvidence = {
            ...maskSecrets(evaluation.evidence || {}),
            execution_mode: scannerMode()
          };
          const evidenceHash = hashEvidence({
            expected: control.expected_value,
            actual: evaluation.actual_value,
            evidence: maskedEvidence
          });

          await setJobStatus(client, job.id, 'uploading_results');

          const resultInsert = await client.query(
            `INSERT INTO scan_results (
              scan_job_id, control_id, result, expected_value, actual_value,
              evidence, evidence_hash, collection_method, scanner_identity, collected_at
            ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,now())
            ON CONFLICT (scan_job_id, control_id) DO UPDATE SET
              result = EXCLUDED.result,
              actual_value = EXCLUDED.actual_value,
              evidence = EXCLUDED.evidence,
              evidence_hash = EXCLUDED.evidence_hash,
              collected_at = now()
            RETURNING id`,
            [
              job.id,
              control.id,
              evaluation.result,
              JSON.stringify(control.expected_value || {}),
              JSON.stringify(evaluation.actual_value),
              JSON.stringify(maskedEvidence),
              evidenceHash,
              evaluation.collection_method || scannerMode(),
              WORKER_ID
            ]
          );
          const resultId = resultInsert.rows[0].id;

          if (evaluation.result === 'fail') {
            const risk = evaluateFinding(control, asset);
            const findingId = await upsertFinding(client, {
              asset,
              control,
              policyId: version.policy_id,
              policyVersionId: job.policy_version_id,
              resultId,
              evaluation: risk
            });
          if (['critical', 'high'].includes(control.severity)) {
            try {
              await client.query(
                `INSERT INTO integration_jobs (job_type, payload, status)
                 VALUES ('siem_forward', $1, 'queued')`,
                [JSON.stringify({
                  event: {
                    event_type: 'finding.create',
                    finding_id: findingId,
                    severity: control.severity,
                    asset_id: asset.id,
                    hostname: asset.hostname
                  }
                })]
              );
            } catch (_) {
              try {
                await emitSiem({
                  event_type: 'finding.create',
                  finding_id: findingId,
                  severity: control.severity,
                  asset_id: asset.id,
                  hostname: asset.hostname
                });
              } catch (__) { /* non-fatal */ }
            }
          }
          } else if (evaluation.result === 'pass') {
            const pending = await client.query(
              `SELECT id FROM findings
               WHERE asset_id = $1 AND control_id = $2 AND policy_version_id = $3
                 AND status IN ('open', 'assigned', 'in_progress', 'exception_approved',
                                'fixed_pending_validation', 'reopened') LIMIT 1`,
              [asset.id, control.id, job.policy_version_id]
            );
            if (pending.rows[0]) {
              await client.query(
                `UPDATE findings SET status = 'closed', closed_at = now(), latest_scan_result_id = $1, updated_at = now() WHERE id = $2`,
                [resultId, pending.rows[0].id]
              );
            }
          }
        }

        for (const name of livePlugins) {
          const plugin = getPlugin(name);
          if (typeof plugin.disconnect === 'function') {
            try { await plugin.disconnect(); } catch (_) { /* ignore */ }
          }
        }
      };

      await withTimeout(runJob(), JOB_TIMEOUT_MS, `scan job ${job.id}`);

      await client.query(
        `UPDATE scan_jobs SET status = 'completed', completed_at = now(), updated_at = now() WHERE id = $1`,
        [job.id]
      );
      await refreshBatchStatus(client, job.scan_batch_id);
      await client.query('COMMIT');
      console.log(`[${WORKER_ID}] Completed job ${job.id}`);
      return true;
    } catch (err) {
      await client.query('ROLLBACK');
      await client.query('BEGIN');
      const status = err.code === 'TIMEOUT' ? 'timeout' : 'failed';
      await client.query(
        `UPDATE scan_jobs SET status = $1, error_code = $2, error_message = $3, completed_at = now(), updated_at = now() WHERE id = $4`,
        [status, status === 'timeout' ? 'TIMEOUT' : 'SCAN_ERROR', String(err.message || err).slice(0, 500), job.id]
      );
      await refreshBatchStatus(client, job.scan_batch_id);
      await client.query('COMMIT');
      console.error(`[${WORKER_ID}] Job ${job.id} ${status}:`, err.message);
      return true;
    }
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    console.error(`[${WORKER_ID}] Error processing job:`, err);
    return false;
  } finally {
    client.release();
  }
}

async function processExpiredExceptions() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(`
      SELECT er.id, er.finding_id, u.email AS owner_email
      FROM exception_requests er
      JOIN findings f ON f.id = er.finding_id
      LEFT JOIN app_users u ON u.id = f.owner_user_id
      WHERE er.status = 'approved' AND er.valid_until < now()
      FOR UPDATE OF er SKIP LOCKED
    `);
    const fallbackRecipient = process.env.SMTP_FROM || 'aegis@local.dev';
    for (const row of res.rows) {
      await client.query(
        `UPDATE exception_requests SET status = 'expired', updated_at = now() WHERE id = $1`,
        [row.id]
      );
      await client.query(
        `UPDATE findings SET status = 'reopened', updated_at = now() WHERE id = $1 AND status = 'exception_approved'`,
        [row.finding_id]
      );
      await client.query(
        `INSERT INTO audit_events (actor_user_id, action, object_type, object_id, after_value)
         VALUES (NULL, 'exception.expire', 'exception_request', $1, $2)`,
        [row.id, JSON.stringify({ finding_id: row.finding_id, status: 'expired' })]
      );
      const recipient = row.owner_email || fallbackRecipient;
      await client.query(
        `INSERT INTO notification_events (event_type, recipient, subject, body, metadata)
         VALUES ('exception.expired', $1, 'Exception expired', $2, $3)`,
        [
          recipient,
          `Exception ${row.id} expired; finding ${row.finding_id} reopened.`,
          JSON.stringify({ exception_id: row.id, finding_id: row.finding_id })
        ]
      );
    }
    await client.query('COMMIT');
    return res.rows.length;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`[${WORKER_ID}] expiry job error:`, err.message);
    return 0;
  } finally {
    client.release();
  }
}

async function processDueSchedules() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(`
      SELECT * FROM scan_schedules
      WHERE enabled = true AND (next_run_at IS NULL OR next_run_at <= now())
      ORDER BY next_run_at ASC NULLS FIRST
      FOR UPDATE SKIP LOCKED
      LIMIT 5
    `);

    for (const schedule of res.rows) {
      let nextRunIso;
      try {
        nextRunIso = nextRunAfter(schedule.cron_expression, new Date()).toISOString();
      } catch (err) {
        console.error(`[${WORKER_ID}] invalid cron on schedule ${schedule.id}:`, err.message);
        await client.query(
          `UPDATE scan_schedules SET enabled = false, updated_at = now() WHERE id = $1`,
          [schedule.id]
        );
        continue;
      }

      const assetIds = Array.isArray(schedule.asset_ids) ? schedule.asset_ids : [];
      let targets = [...assetIds];
      if (schedule.asset_group_id) {
        const groupRes = await client.query('SELECT * FROM asset_groups WHERE id = $1', [schedule.asset_group_id]);
        const group = groupRes.rows[0];
        if (group?.type === 'static') {
          const members = await client.query(
            `SELECT asset_id FROM asset_group_members WHERE asset_group_id = $1`,
            [schedule.asset_group_id]
          );
          targets = [...new Set([...targets, ...members.rows.map((r) => r.asset_id)])];
        } else if (group?.type === 'dynamic' && group.query) {
          try {
            const filter = buildDynamicAssetFilter(group.query);
            const members = await client.query(`SELECT id FROM assets WHERE 1=1${filter.sql}`, filter.values);
            targets = [...new Set([...targets, ...members.rows.map((r) => r.id)])];
          } catch (err) {
            console.error(`[${WORKER_ID}] dynamic group filter failed for schedule ${schedule.id}:`, err.message);
          }
        }
      }
      if (targets.length === 0) {
        await client.query(
          `UPDATE scan_schedules SET last_run_at = now(), next_run_at = $1, updated_at = now() WHERE id = $2`,
          [nextRunIso, schedule.id]
        );
        continue;
      }

      const batchId = randomUUID();
      await client.query(
        `INSERT INTO scan_batches (id, name, triggered_by, trigger_type, status, summary)
         VALUES ($1, $2, $3, 'scheduled', 'queued', $4)`,
        [
          batchId,
          schedule.name || `Scheduled ${schedule.id}`,
          schedule.created_by,
          JSON.stringify({ schedule_id: schedule.id, target_assets: targets })
        ]
      );
      for (const assetId of targets) {
        await client.query(
          `INSERT INTO scan_jobs (scan_batch_id, asset_id, policy_version_id, status)
           VALUES ($1,$2,$3,'queued') ON CONFLICT DO NOTHING`,
          [batchId, assetId, schedule.policy_version_id]
        );
      }
      await client.query(
        `UPDATE scan_schedules SET last_run_at = now(), next_run_at = $1, updated_at = now() WHERE id = $2`,
        [nextRunIso, schedule.id]
      );
    }
    await client.query('COMMIT');
    return res.rows.length;
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(`[${WORKER_ID}] schedule error:`, err.message);
    return 0;
  } finally {
    client.release();
  }
}

async function loop() {
  console.log(`[${WORKER_ID}] Scanner worker started in zone: ${WORKER_ZONE || 'all'}. cwd=${process.cwd()} plugins=${path.resolve(__dirname, '../../packages/scanner-plugins')}`);
  while (true) {
    try {
      await upsertWorkerHeartbeat(pool, WORKER_ID, 'scanner');
    } catch (_) { /* non-fatal */ }
    const processed = await processNextJob();
    await processExpiredExceptions();
    await processDueSchedules();
    if (!processed) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  }
}

process.on('SIGINT', async () => {
  console.log('Shutting down gracefully...');
  await pool.end();
  process.exit(0);
});

if (require.main === module) {
  loop();
}

module.exports = {
  processNextJob,
  processExpiredExceptions,
  processDueSchedules,
  pool
};
