const { randomUUID } = require('node:crypto');
const { buildDynamicAssetFilter } = require('./dynamic-query');
const { assertAssetAccess } = require('./object-access');

async function createScanBatch(db, input, actor) {
  const client = await db.getClient();
  try {
    await client.query('BEGIN');

    const versionRes = await client.query(
      'SELECT id, status FROM policy_versions WHERE id = $1',
      [input.policy_version_id]
    );
    const version = versionRes.rows[0];
    if (!version) {
      const err = new Error('policy version not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (version.status !== 'published') {
      const err = new Error('only published policy versions can be scanned');
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    let assetIds = Array.isArray(input.asset_ids) ? [...input.asset_ids] : [];

    if (input.asset_group_id) {
      const groupRes = await client.query('SELECT * FROM asset_groups WHERE id = $1', [input.asset_group_id]);
      const group = groupRes.rows[0];
      if (!group) {
        const err = new Error('asset group not found');
        err.code = 'NOT_FOUND';
        throw err;
      }

      let members = [];
      if (group.type === 'static') {
        const mRes = await client.query(
          'SELECT asset_id FROM asset_group_members WHERE asset_group_id = $1',
          [input.asset_group_id]
        );
        members = mRes.rows.map((r) => r.asset_id);
      } else if (group.type === 'dynamic' && group.query) {
        const filter = buildDynamicAssetFilter(group.query);
        const dmRes = await client.query(`SELECT id FROM assets WHERE 1=1${filter.sql}`, filter.values);
        members = dmRes.rows.map((r) => r.id);
      }
      assetIds = [...new Set([...assetIds, ...members])];
    }

    if (assetIds.length === 0) {
      const err = new Error('at least one asset_id or a non-empty asset_group_id is required');
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    for (const assetId of assetIds) {
      const assetRes = await client.query('SELECT * FROM assets WHERE id = $1', [assetId]);
      const asset = assetRes.rows[0];
      if (!asset) {
        const err = new Error(`asset not found: ${assetId}`);
        err.code = 'NOT_FOUND';
        throw err;
      }
      assertAssetAccess(actor, asset, 'read');
    }

    const batchId = randomUUID();
    const batchQuery = `
      INSERT INTO scan_batches (id, name, triggered_by, trigger_type, priority, summary)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING *
    `;
    const batchRes = await client.query(batchQuery, [
      batchId,
      input.name || `Scan ${new Date().toISOString()}`,
      actor.id,
      input.trigger_type || 'manual',
      input.priority || 'normal',
      JSON.stringify({
        target_assets: assetIds,
        policy_version: input.policy_version_id,
        asset_group_id: input.asset_group_id || null
      })
    ]);
    const batch = batchRes.rows[0];

    for (const assetId of assetIds) {
      await client.query(
        `
        INSERT INTO scan_jobs (scan_batch_id, asset_id, policy_version_id, status)
        VALUES ($1, $2, $3, 'queued')
      `,
        [batchId, assetId, input.policy_version_id]
      );
    }

    await client.query('COMMIT');

    const jobsRes = await db.query('SELECT * FROM scan_jobs WHERE scan_batch_id = $1', [batchId]);
    return { ...batch, jobs: jobsRes.rows };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { createScanBatch };
