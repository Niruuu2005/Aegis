/**
 * Shared worker heartbeat upsert for /metrics.
 */
async function upsertWorkerHeartbeat(db, workerId, kind = 'worker') {
  if (!db || !workerId) return;
  await db.query(
    `INSERT INTO worker_heartbeats (worker_id, kind, last_seen_at)
     VALUES ($1, $2, now())
     ON CONFLICT (worker_id) DO UPDATE SET kind = EXCLUDED.kind, last_seen_at = now()`,
    [workerId, kind]
  );
}

async function listWorkerHeartbeats(db) {
  const res = await db.query('SELECT worker_id, kind, last_seen_at FROM worker_heartbeats');
  return res.rows;
}

module.exports = {
  upsertWorkerHeartbeat,
  listWorkerHeartbeats
};
