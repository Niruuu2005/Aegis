const crypto = require('node:crypto');
const { upsertWorkerHeartbeat } = require('./worker-heartbeat');

/**
 * Handle endpoint agent heartbeat
 */
async function handleAgentHeartbeat(db, body) {
  const agentId = body.agent_id || body.hostname;
  if (!agentId) {
    const err = new Error('agent_id or hostname is required');
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  // Record heartbeat in worker_heartbeats
  await upsertWorkerHeartbeat(db, `agent:${agentId}`, 'endpoint_agent');

  // If asset exists, update its updated_at / tags
  if (body.hostname) {
    const assetRes = await db.query(
      'SELECT id, tags FROM assets WHERE LOWER(hostname) = LOWER($1)',
      [body.hostname]
    );
    if (assetRes.rows[0]) {
      const asset = assetRes.rows[0];
      const tags = asset.tags || {};
      tags.last_agent_heartbeat = new Date().toISOString();
      tags.agent_id = agentId;
      if (body.agent_version) tags.agent_version = body.agent_version;
      await db.query(
        'UPDATE assets SET tags = $1, updated_at = now() WHERE id = $2',
        [JSON.stringify(tags), asset.id]
      );
    }
  }

  return {
    status: 'acknowledged',
    agent_id: agentId,
    timestamp: new Date().toISOString()
  };
}

/**
 * Handle endpoint agent posture scan report
 */
async function handleAgentReport(db, store, body, context = {}) {
  const { agent_id, hostname, os_type, policy_name, policy_version_id, results } = body;

  if (!Array.isArray(results) || results.length === 0) {
    const err = new Error('results array is required and must not be empty');
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  const host = hostname || agent_id;
  if (!host) {
    const err = new Error('hostname or agent_id is required');
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  // 1. Locate or auto-register asset
  let assetRes = await db.query(
    'SELECT * FROM assets WHERE LOWER(hostname) = LOWER($1) OR id::text = $1',
    [host]
  );
  let asset = assetRes.rows[0];
  if (!asset) {
    const techType = (os_type || '').toLowerCase().includes('win') ? 'windows' : 'linux';
    let defaultOwner = '00000000-0000-0000-0000-000000000001';
    try {
      const u = await db.query("SELECT id FROM app_users WHERE status = 'active' ORDER BY created_at ASC LIMIT 1");
      if (u.rows[0]?.id) defaultOwner = u.rows[0].id;
    } catch (_) {}

    const newAssetRes = await db.query(
      `INSERT INTO assets (hostname, technology_type, environment, criticality, status, owner_user_id, tags)
       VALUES ($1, $2, 'prod', 'medium', 'active', $3, $4)
       RETURNING *`,
      [host, techType, defaultOwner, JSON.stringify({ source: 'endpoint_agent', agent_id: agent_id || host })]
    );
    asset = newAssetRes.rows[0];
  }

  // 2. Identify policy version
  let version = null;
  if (policy_version_id) {
    const vRes = await db.query(
      `SELECT pv.*, p.id AS policy_id FROM policy_versions pv
       JOIN policies p ON p.id = pv.policy_id
       WHERE pv.id = $1 AND pv.status = 'published'
         AND (p.technology_type IS NULL OR p.technology_type = $2)`,
      [policy_version_id, asset.technology_type]
    );
    version = vRes.rows[0];
  } else if (policy_name) {
    const vRes = await db.query(
      `SELECT pv.*, p.id AS policy_id FROM policy_versions pv
       JOIN policies p ON p.id = pv.policy_id
       WHERE p.name ILIKE $1 AND pv.status = 'published'
       ORDER BY pv.created_at DESC LIMIT 1`,
      [`%${policy_name}%`]
    );
    version = vRes.rows[0];
  }

  if (!version && !policy_version_id && !policy_name) {
    const vRes = await db.query(
      `SELECT pv.*, p.id AS policy_id FROM policy_versions pv
       JOIN policies p ON p.id = pv.policy_id
       WHERE p.technology_type = $1 AND pv.status = 'published'
       ORDER BY pv.created_at DESC LIMIT 1`,
      [asset.technology_type]
    );
    version = vRes.rows[0];
  }

  if (!version) {
    const err = new Error('No eligible published policy version found for this asset and report');
    err.code = 'NOT_FOUND';
    throw err;
  }

  // 3. Create scan batch & scan job records
  const batchRes = await db.query(
    `INSERT INTO scan_batches (name, trigger_type, status, priority, started_at, completed_at)
     VALUES ($1, 'api', 'completed', 'normal', now(), now())
     RETURNING id`,
    [`Agent Assessment: ${asset.hostname}`]
  );
  const batchId = batchRes.rows[0].id;

  const jobRes = await db.query(
    `INSERT INTO scan_jobs (scan_batch_id, asset_id, policy_version_id, worker_id, status, started_at, completed_at)
     VALUES ($1, $2, $3, $4, 'completed', now(), now())
     RETURNING id`,
    [batchId, asset.id, version.id, `agent:${agent_id || host}`]
  );
  const jobId = jobRes.rows[0].id;

  // 4. Ingest each control evaluation
  let passedCount = 0;
  let failedCount = 0;
  const processedResults = [];

  for (const item of results) {
    const code = item.control_code;
    if (!code) {
      const err = new Error('every agent result must include control_code');
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    // Find control
    const ctrlRes = await db.query(
      `SELECT * FROM controls WHERE policy_version_id = $1 AND control_code = $2`,
      [version.id, code]
    );
    const control = ctrlRes.rows[0];
    if (!control || control.enabled === false) {
      const err = new Error(`control ${code} is not enabled in policy version ${version.id}`);
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    const state = (item.result || 'fail').toLowerCase() === 'pass' ? 'pass' : 'fail';
    const evidenceObj = item.evidence || {};
    const actualVal = item.actual_value !== undefined ? item.actual_value : {};
    const rawForHash = JSON.stringify({
      code,
      expected: control.expected_value,
      actual: actualVal,
      evidence: evidenceObj
    });
    const evidenceHash = crypto.createHash('sha256').update(rawForHash).digest('hex');

    // Insert scan_results
    const srRes = await db.query(
      `INSERT INTO scan_results (
         scan_job_id, control_id, result, expected_value, actual_value,
         evidence, evidence_hash, collection_method, scanner_identity, collected_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now())
       ON CONFLICT (scan_job_id, control_id) DO UPDATE SET
         result = EXCLUDED.result,
         actual_value = EXCLUDED.actual_value,
         evidence = EXCLUDED.evidence,
         evidence_hash = EXCLUDED.evidence_hash,
         collected_at = now()
       RETURNING id`,
      [
        jobId,
        control.id,
        state,
        JSON.stringify(control.expected_value || {}),
        JSON.stringify(actualVal),
        JSON.stringify(evidenceObj),
        evidenceHash,
        item.collection_method || 'agent-local',
        `agent:${agent_id || host}`
      ]
    );
    const resultId = srRes.rows[0].id;

    if (state === 'fail') {
      failedCount++;
      // Upsert finding
      const active = await db.query(
        `SELECT id, status, repeat_count FROM findings
         WHERE asset_id = $1 AND control_id = $2 AND policy_version_id = $3
           AND status IN ('open','assigned','in_progress','exception_requested','exception_approved','fixed_pending_validation','reopened')
         LIMIT 1`,
        [asset.id, control.id, version.id]
      );

      if (active.rows[0]) {
        const finding = active.rows[0];
        const nextStatus = finding.status === 'fixed_pending_validation' ? 'reopened' : finding.status;
        await db.query(
          `UPDATE findings SET repeat_count = repeat_count + 1, last_detected_at = now(),
           latest_scan_result_id = $1, status = $2,
           closed_at = CASE WHEN $2 = 'reopened' THEN NULL ELSE closed_at END,
           updated_at = now() WHERE id = $3`,
          [resultId, nextStatus, finding.id]
        );
      } else {
        await db.query(
          `INSERT INTO findings (
             asset_id, control_id, policy_id, policy_version_id, latest_scan_result_id,
             status, severity, risk_score, risk_explanation, owner_user_id, sla_due_at
           ) VALUES ($1, $2, $3, $4, $5, 'open', $6, $7, $8, $9, now() + interval '30 days')`,
          [
            asset.id,
            control.id,
            version.policy_id,
            version.id,
            resultId,
            control.severity || 'medium',
            50,
            JSON.stringify({ agent: agent_id || host, evaluated_at: new Date().toISOString() }),
            asset.owner_user_id || null
          ]
        );
      }
    } else {
      passedCount++;
      // If finding was pending validation, close it
      const pending = await db.query(
        `SELECT id FROM findings
         WHERE asset_id = $1 AND control_id = $2 AND policy_version_id = $3
           AND status IN ('open', 'assigned', 'in_progress', 'exception_approved',
                          'fixed_pending_validation', 'reopened')
         LIMIT 1`,
        [asset.id, control.id, version.id]
      );
      if (pending.rows[0]) {
        await db.query(
          `UPDATE findings SET status = 'closed', closed_at = now(), latest_scan_result_id = $1, updated_at = now()
           WHERE id = $2`,
          [resultId, pending.rows[0].id]
        );
      }
    }

    processedResults.push({ control_code: code, result: state, evidence_hash: evidenceHash });
  }

  // Update batch summary
  await db.query(
    `UPDATE scan_batches SET summary = $1 WHERE id = $2`,
    [JSON.stringify({ total: results.length, passed: passedCount, failed: failedCount }), batchId]
  );

  return {
    success: true,
    batch_id: batchId,
    job_id: jobId,
    asset: { id: asset.id, hostname: asset.hostname },
    policy_version_id: version.id,
    controls_evaluated: results.length,
    passed_count: passedCount,
    failed_count: failedCount,
    results: processedResults
  };
}

module.exports = {
  handleAgentHeartbeat,
  handleAgentReport
};
