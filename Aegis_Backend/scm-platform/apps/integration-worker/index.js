/**
 * Integration worker — polls Postgres integration_jobs (FOR UPDATE SKIP LOCKED)
 * plus writes heartbeat for /metrics.
 */
const path = require('node:path');
const fs = require('node:fs');
const { Pool } = require('pg');
const { emit: emitSiem, siemDir } = require('../../packages/integrations/siem');
const { upsertWorkerHeartbeat } = require('../api-server/src/worker-heartbeat');

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    `postgres://${process.env.DB_USER || 'scm'}:${process.env.DB_PASSWORD || 'scm'}@${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'scm'}`
});

const WORKER_ID = process.env.WORKER_ID || 'integration-lab-01';
const POLL_MS = Number(process.env.INTEGRATION_POLL_MS || 5000);

async function enqueueIntegrationJob(db, jobType, payload = {}) {
  const res = await db.query(
    `INSERT INTO integration_jobs (job_type, payload, status)
     VALUES ($1, $2, 'queued') RETURNING *`,
    [jobType, JSON.stringify(payload)]
  );
  return res.rows[0];
}

async function processNextIntegrationJob(dbPool = pool) {
  const client = await dbPool.connect();
  try {
    await client.query('BEGIN');
    const res = await client.query(`
      SELECT * FROM integration_jobs
      WHERE status = 'queued'
      ORDER BY created_at ASC
      FOR UPDATE SKIP LOCKED
      LIMIT 1
    `);
    if (!res.rows[0]) {
      await client.query('COMMIT');
      return false;
    }
    const job = res.rows[0];
    await client.query(
      `UPDATE integration_jobs SET status = 'running', worker_id = $1, attempts = attempts + 1, updated_at = now() WHERE id = $2`,
      [WORKER_ID, job.id]
    );
    await client.query('COMMIT');

    try {
      const payload = typeof job.payload === 'string' ? JSON.parse(job.payload) : (job.payload || {});
      if (job.job_type === 'siem_forward') {
        await emitSiem(payload.event || payload);
      } else if (job.job_type === 'noop' || job.job_type === 'heartbeat') {
        // intentional no-op for lab queue proof
      } else {
        throw new Error(`unknown integration job_type: ${job.job_type}`);
      }
      await dbPool.query(
        `UPDATE integration_jobs SET status = 'completed', completed_at = now(), updated_at = now() WHERE id = $1`,
        [job.id]
      );
    } catch (err) {
      await dbPool.query(
        `UPDATE integration_jobs SET status = 'failed', last_error = $1, updated_at = now() WHERE id = $2`,
        [String(err.message).slice(0, 500), job.id]
      );
    }
    return true;
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    console.error(`[${WORKER_ID}] process error:`, err.message);
    return false;
  } finally {
    client.release();
  }
}

async function tick() {
  fs.mkdirSync(siemDir(), { recursive: true });
  const heartbeatPath = path.join(siemDir(), 'integration-worker.heartbeat');
  fs.writeFileSync(heartbeatPath, JSON.stringify({
    worker_id: WORKER_ID,
    at: new Date().toISOString()
  }));
  try {
    await upsertWorkerHeartbeat(pool, WORKER_ID, 'integration');
  } catch (_) { /* table may not exist yet */ }
  const processed = await processNextIntegrationJob();
  return processed;
}

async function loop() {
  console.log(`[${WORKER_ID}] Integration worker started (Postgres job poll)`);
  while (true) {
    try {
      const processed = await tick();
      if (!processed) {
        await new Promise((r) => setTimeout(r, POLL_MS));
      }
    } catch (err) {
      console.error(`[${WORKER_ID}] tick failed:`, err.message);
      await new Promise((r) => setTimeout(r, POLL_MS));
    }
  }
}

if (require.main === module) {
  loop();
}

module.exports = {
  tick,
  processNextIntegrationJob,
  enqueueIntegrationJob,
  pool
};
