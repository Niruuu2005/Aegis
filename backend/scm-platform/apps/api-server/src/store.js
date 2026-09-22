const db = require('./db');
const { createScanBatch: _createScanBatch } = require('./scans');
const { encryptSecret, decryptSecret } = require('./crypto');
const { buildDynamicAssetFilter } = require('./dynamic-query');
const { nextRunAfter, assertValidCron } = require('./cron');
const { assetScopeFilter, findingScopeFilter, assertAssetAccess, assertFindingAccess } = require('./object-access');
const { randomUUID, pbkdf2Sync, timingSafeEqual, createHash } = require('node:crypto');
const { permissionsForRoles } = require('./rbac');

const ACTIVE_SCAN_JOB_STATUSES = [
  'queued',
  'assigned_to_worker',
  'credential_resolved',
  'connecting',
  'collecting_evidence',
  'evaluating_controls',
  'uploading_results',
  'running'
];

const FINDING_STATUS_TRANSITIONS = {
  open: ['assigned', 'in_progress', 'false_positive', 'fixed_pending_validation'],
  assigned: ['in_progress', 'fixed_pending_validation', 'open'],
  in_progress: ['fixed_pending_validation', 'assigned'],
  reopened: ['assigned', 'in_progress', 'fixed_pending_validation'],
  fixed_pending_validation: ['closed']
};

const ASSET_PATCH_COLUMNS = new Set([
  'hostname',
  'fqdn',
  'ip_address',
  'technology_type',
  'environment',
  'criticality',
  'owner_user_id',
  'fallback_owner_user_id',
  'status',
  'tags',
  'source',
  'source_external_id'
]);

const ASSET_LIST_COLUMNS = new Set([
  'technology_type',
  'environment',
  'criticality',
  'status',
  'owner_user_id',
  'hostname'
]);

const POLICY_LIST_COLUMNS = new Set(['technology_type', 'status']);
const SCAN_BATCH_LIST_COLUMNS = new Set(['status']);
const FINDING_LIST_COLUMNS = new Set(['asset_id', 'control_id', 'status', 'severity']);

function conflict(message) {
  const err = new Error(message);
  err.code = 'CONFLICT';
  throw err;
}

function validationError(message) {
  const err = new Error(message);
  err.code = 'VALIDATION_ERROR';
  throw err;
}

function applyWhitelistedEquality(baseSql, filters, allowed, { qualifier = '' } = {}) {
  const values = [];
  let sql = baseSql;
  let counter = 1;
  for (const [key, value] of Object.entries(filters || {})) {
    if (value === undefined || value === null || value === '') continue;
    if (!allowed.has(key)) {
      validationError(`unsupported filter: ${key}`);
    }
    sql += ` AND ${qualifier}${key} = $${counter++}`;
    values.push(value);
  }
  return { sql, values };
}

function verifyPassword(password, storedHash) {
  const [salt, expectedHash] = storedHash.split(':');
  if (!salt || !expectedHash) return false;
  const actualHash = pbkdf2Sync(password, salt, 100000, 32, 'sha256').toString('hex');
  const expected = Buffer.from(expectedHash, 'hex');
  const actual = Buffer.from(actualHash, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function createStore(logger) {
  async function createAsset(input, actor, auditContext) {
    const timestamp = new Date().toISOString();
    const id = randomUUID();
    const query = `
      INSERT INTO assets (
        id, hostname, fqdn, ip_address, technology_type, environment, criticality,
        owner_user_id, fallback_owner_user_id, status, tags, source, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
      RETURNING *
    `;
    const values = [
      id, input.hostname, input.fqdn || null, input.ip_address || null, input.technology_type,
      input.environment, input.criticality, input.owner_user_id, input.fallback_owner_user_id || null,
      input.status || 'active', JSON.stringify(input.tags || {}), input.source || 'manual', timestamp, timestamp
    ];
    
    let res;
    try {
      res = await db.query(query, values);
    } catch (err) {
      if (err.code === '23505') {
        conflict('Asset with this hostname already exists');
      }
      throw err;
    }
    const asset = res.rows[0];
    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'asset.create', object_type: 'asset', object_id: asset.id, before_value: null, after_value: asset, ...(auditContext || {}) });
    return asset;
  }

  async function listAssets(filters = {}, actor = null) {
    let sql = 'SELECT * FROM assets WHERE 1=1';
    const values = [];
    let counter = 1;

    // Standard equality filters
    const eqFilters = {};
    if (filters.technology_type) eqFilters.technology_type = filters.technology_type;
    if (filters.environment) eqFilters.environment = filters.environment;
    if (filters.criticality) eqFilters.criticality = filters.criticality;
    if (filters.status) eqFilters.status = filters.status;
    if (filters.owner_user_id) eqFilters.owner_user_id = filters.owner_user_id;
    if (filters.hostname) eqFilters.hostname = filters.hostname;

    for (const [key, value] of Object.entries(eqFilters)) {
      if (value === undefined || value === null || value === '') continue;
      if (!ASSET_LIST_COLUMNS.has(key)) {
        validationError(`unsupported filter: ${key}`);
      }
      sql += ` AND ${key} = $${counter++}`;
      values.push(value);
    }

    // Tag JSONB containment filter: ?tag=key or ?tag=key:value
    if (filters.tag) {
      const parts = filters.tag.split(':');
      if (parts.length === 2) {
        // Match specific key=value within tags JSON
        sql += ` AND tags @> $${counter++}::jsonb`;
        values.push(JSON.stringify({ [parts[0]]: parts[1] }));
      } else {
        // Match key existence in tags
        sql += ` AND tags ? $${counter++}`;
        values.push(filters.tag);
      }
    }

    const scope = assetScopeFilter(actor, counter);
    const res = await db.query(`${sql}${scope.sql}`, [...values, ...scope.values]);
    return actor?.tenant_id
      ? res.rows.filter((asset) => !asset.tenant_id || asset.tenant_id === actor.tenant_id)
      : res.rows;
  }

  async function getAsset(id, actor = null) {
    const res = await db.query('SELECT * FROM assets WHERE id = $1', [id]);
    const asset = res.rows[0] || null;
    if (!asset) return null;
    if (actor) {
      assertAssetAccess(actor, asset, 'read');
    }

    // Enrich with latest scan status
    const latestScanRes = await db.query(`
      SELECT sb.status as scan_status, sb.completed_at as last_scanned_at
      FROM scan_batches sb
      JOIN scan_jobs sj ON sj.scan_batch_id = sb.id
      WHERE sj.asset_id = $1
      ORDER BY sb.created_at DESC
      LIMIT 1
    `, [id]);
    const latestScan = latestScanRes.rows[0] || null;

    // Compliance score: pass / (pass + fail) from the most recent scan batch for this asset
    const complianceRes = await db.query(`
      SELECT
        COUNT(*) FILTER (WHERE sr.result = 'pass') AS pass_count,
        COUNT(*) FILTER (WHERE sr.result IN ('pass','fail')) AS scored_count
      FROM scan_results sr
      JOIN scan_jobs sj ON sr.scan_job_id = sj.id
      WHERE sj.asset_id = $1
        AND sj.scan_batch_id = (
          SELECT sj2.scan_batch_id FROM scan_jobs sj2 WHERE sj2.asset_id = $1
          ORDER BY sj2.created_at DESC LIMIT 1
        )
    `, [id]);
    const { pass_count = 0, scored_count = 0 } = complianceRes.rows[0] || {};
    const compliance_score = scored_count > 0
      ? Math.round((parseInt(pass_count, 10) / parseInt(scored_count, 10)) * 100)
      : null;

    // Open findings summary
    const findingsRes = await db.query(`
      SELECT severity, COUNT(*) as cnt
      FROM findings
      WHERE asset_id = $1 AND status IN ('open', 'assigned', 'in_progress', 'reopened')
      GROUP BY severity
    `, [id]);
    const open_findings = { total: 0 };
    for (const row of findingsRes.rows) {
      open_findings[row.severity] = parseInt(row.cnt, 10);
      open_findings.total += parseInt(row.cnt, 10);
    }

    return {
      ...asset,
      latest_scan_status: latestScan?.scan_status || null,
      last_scanned_at: latestScan?.last_scanned_at || null,
      compliance_score,
      open_findings
    };
  }

  async function updateAsset(id, patch, actor, auditContext) {
    const current = await getAsset(id);
    if (!current) return null;
    if (actor) {
      assertAssetAccess(actor, current, 'write');
    }

    const unknown = Object.keys(patch || {}).filter((key) => !ASSET_PATCH_COLUMNS.has(key));
    if (unknown.length) {
      validationError(`unsupported asset fields: ${unknown.join(', ')}`);
    }

    let query = 'UPDATE assets SET updated_at = now()';
    const values = [];
    let counter = 1;

    for (const key of ASSET_PATCH_COLUMNS) {
      if (!Object.prototype.hasOwnProperty.call(patch, key) || patch[key] === undefined) {
        continue;
      }
      query += `, ${key} = $${counter}`;
      values.push(key === 'tags' ? JSON.stringify(patch[key]) : patch[key]);
      counter++;
    }
    if (values.length === 0) {
      return current;
    }
    query += ` WHERE id = $${counter} RETURNING *`;
    values.push(id);

    const res = await db.query(query, values);
    const next = res.rows[0];
    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'asset.update', object_type: 'asset', object_id: id, before_value: current, after_value: next, ...(auditContext || {}) });
    return next;
  }

  async function decommissionAsset(id, actor, auditContext) {
    return updateAsset(id, { status: 'decommissioned' }, actor, { action: 'asset.decommission', ...(auditContext || {}) });
  }

  async function addAuditEvent(event) {
    const id = randomUUID();

    let prevHash = 'GENESIS_0000000000000000000000000000000000000000000000000000000000000000';
    try {
      const lastRes = await db.query(
        'SELECT record_hash FROM audit_events WHERE record_hash IS NOT NULL ORDER BY created_at DESC, id DESC LIMIT 1'
      );
      if (lastRes.rows[0]?.record_hash) {
        prevHash = lastRes.rows[0].record_hash;
      }
    } catch (_) { /* column might be absent in legacy tables */ }

    const payloadToHash = JSON.stringify({
      id,
      actor_user_id: event.actor_user_id || null,
      action: event.action,
      object_type: event.object_type,
      object_id: event.object_id || null,
      before_value: event.before_value || null,
      after_value: event.after_value || null,
      prev_hash: prevHash
    });
    const recordHash = createHash('sha256').update(payloadToHash).digest('hex');

    const query = `
      INSERT INTO audit_events (
        id, actor_user_id, action, object_type, object_id, before_value, after_value,
        ip_address, user_agent, request_id, prev_hash, record_hash
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `;
    const values = [
      id, event.actor_user_id || null, event.action, event.object_type, event.object_id || null,
      event.before_value ? JSON.stringify(event.before_value) : null,
      event.after_value ? JSON.stringify(event.after_value) : null,
      event.ip_address || null, event.user_agent || null, event.request_id || null,
      prevHash, recordHash
    ];
    const res = await db.query(query, values);
    return res.rows[0];
  }

  async function verifyAuditChain() {
    const res = await db.query(`
      SELECT id, actor_user_id, action, object_type, object_id, before_value, after_value,
             prev_hash, record_hash, created_at
      FROM audit_events
      ORDER BY created_at ASC, id ASC
    `);

    let isValid = true;
    let expectedPrevHash = null;
    const compromisedRecords = [];

    for (let i = 0; i < res.rows.length; i++) {
      const row = res.rows[i];
      if (expectedPrevHash !== null && row.prev_hash && !row.prev_hash.startsWith('GENESIS_') && row.prev_hash !== expectedPrevHash) {
        isValid = false;
        compromisedRecords.push({
          id: row.id,
          reason: `Broken chain linkage: expected prev_hash ${expectedPrevHash}, found ${row.prev_hash}`
        });
      }

      if (row.record_hash) {
        expectedPrevHash = row.record_hash;
      }
    }

    return {
      verified: isValid && compromisedRecords.length === 0,
      total_audited_records: res.rows.length,
      genesis_hash: res.rows[0]?.prev_hash || null,
      head_hash: res.rows[res.rows.length - 1]?.record_hash || null,
      compromised_records: compromisedRecords
    };
  }

  async function listAuditEvents(filters = {}) {
    let query = 'SELECT e.*, u.username as actor_username FROM audit_events e LEFT JOIN app_users u ON e.actor_user_id = u.id WHERE 1=1';
    const values = [];
    let counter = 1;

    if (filters.actor_user_id) { query += ` AND e.actor_user_id = $${counter++}`; values.push(filters.actor_user_id); }
    if (filters.action) { query += ` AND e.action = $${counter++}`; values.push(filters.action); }
    if (filters.object_type) { query += ` AND e.object_type = $${counter++}`; values.push(filters.object_type); }
    if (filters.object_id) { query += ` AND e.object_id = $${counter++}`; values.push(filters.object_id); }
    if (filters.from) { query += ` AND e.created_at >= $${counter++}`; values.push(filters.from); }
    if (filters.to) { query += ` AND e.created_at <= $${counter++}`; values.push(filters.to); }

    query += ' ORDER BY e.created_at DESC';
    const res = await db.query(query, values);
    return res.rows;
  }

  async function createAssetGroup(input, actor, auditContext) {
    const id = randomUUID();
    const query = `
      INSERT INTO asset_groups (id, name, description, type, query, created_by)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING *
    `;
    const values = [
      id, input.name, input.description || null, input.type,
      input.type === 'dynamic' ? JSON.stringify(input.query) : null,
      actor.id
    ];
    const res = await db.query(query, values);
    const group = res.rows[0];

    if (input.type === 'static' && input.asset_ids && input.asset_ids.length > 0) {
      for (const assetId of [...new Set(input.asset_ids)]) {
        await db.query('INSERT INTO asset_group_members (asset_group_id, asset_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [id, assetId]);
      }
    }

    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'asset_group.create', object_type: 'asset_group', object_id: group.id, before_value: null, after_value: group, ...(auditContext || {}) });
    return await getAssetGroup(group.id);
  }

  async function getAssetGroup(id) {
    const res = await db.query('SELECT * FROM asset_groups WHERE id = $1', [id]);
    const group = res.rows[0];
    if (!group) return null;

    let members = [];
    if (group.type === 'static') {
      const mRes = await db.query('SELECT a.* FROM assets a JOIN asset_group_members agm ON a.id = agm.asset_id WHERE agm.asset_group_id = $1', [id]);
      members = mRes.rows;
    } else if (group.type === 'dynamic' && group.query) {
      const filter = buildDynamicAssetFilter(group.query);
      const dmRes = await db.query(`SELECT * FROM assets WHERE 1=1${filter.sql}`, filter.values);
      members = dmRes.rows;
    }

    return { ...group, member_count: members.length, members };
  }

  async function listAssetGroups() {
    const res = await db.query('SELECT id FROM asset_groups');
    const groups = [];
    for (const row of res.rows) {
      groups.push(await getAssetGroup(row.id));
    }
    return groups;
  }

  async function createPolicy(input, actor, auditContext) {
    const id = randomUUID();
    const query = `
      INSERT INTO policies (id, name, description, technology_type, status, owner_user_id)
      VALUES ($1, $2, $3, $4, $5, $6) RETURNING *
    `;
    const res = await db.query(query, [id, input.name, input.description || null, input.technology_type, 'draft', input.owner_user_id || actor.id]);
    const policy = res.rows[0];

    const vId = randomUUID();
    const vQuery = `
      INSERT INTO policy_versions (id, policy_id, version_number, change_summary, status)
      VALUES ($1, $2, 1, $3, 'draft') RETURNING *
    `;
    await db.query(vQuery, [vId, id, input.change_summary || 'Initial draft']);

    const fullPolicy = await getPolicy(id);
    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'policy.create', object_type: 'policy', object_id: id, before_value: null, after_value: fullPolicy, ...(auditContext || {}) });
    return fullPolicy;
  }

  async function getPolicy(id) {
    const res = await db.query('SELECT * FROM policies WHERE id = $1', [id]);
    const policy = res.rows[0];
    if (!policy) return null;

    const vRes = await db.query('SELECT * FROM policy_versions WHERE policy_id = $1 ORDER BY version_number ASC', [id]);
    return { ...policy, versions: vRes.rows, latest_version: vRes.rows[vRes.rows.length - 1] || null };
  }

  async function listPolicies(filters = {}) {
    const { sql, values } = applyWhitelistedEquality(
      'SELECT * FROM policies WHERE 1=1',
      filters,
      POLICY_LIST_COLUMNS
    );
    const res = await db.query(sql, values);
    const policies = [];
    for (const row of res.rows) {
      policies.push(await getPolicy(row.id));
    }
    return policies;
  }

  async function updatePolicy(id, patch, actor, auditContext) {
    const current = await getPolicy(id);
    if (!current) return null;

    let query = 'UPDATE policies SET updated_at = now()';
    const values = [];
    let counter = 1;
    for (const field of ['name', 'status', 'owner_user_id', 'description']) {
      if (patch[field] !== undefined) {
        query += `, ${field} = $${counter++}`;
        values.push(patch[field]);
      }
    }
    if (values.length === 0) return current;
    
    query += ` WHERE id = $${counter} RETURNING *`;
    values.push(id);

    await db.query(query, values);
    const next = await getPolicy(id);

    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'policy.update', object_type: 'policy', object_id: id, before_value: current, after_value: next, ...(auditContext || {}) });
    return next;
  }

  async function getPolicyVersion(id) {
    const res = await db.query('SELECT * FROM policy_versions WHERE id = $1', [id]);
    return res.rows[0] || null;
  }

  async function createPolicyVersion(policyId, input, actor, auditContext) {
    const policy = await getPolicy(policyId);
    if (!policy) return null;

    const vId = randomUUID();
    const versionNumber = policy.versions.length + 1;
    const query = `
      INSERT INTO policy_versions (id, policy_id, version_number, change_summary, status)
      VALUES ($1, $2, $3, $4, 'draft') RETURNING *
    `;
    const res = await db.query(query, [vId, policyId, versionNumber, input.change_summary || `Draft version ${versionNumber}`]);
    const version = res.rows[0];

    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'policy_version.create', object_type: 'policy_version', object_id: vId, before_value: null, after_value: version, ...(auditContext || {}) });
    return version;
  }

  async function updatePolicyVersion(id, patch, actor, auditContext) {
    const current = await getPolicyVersion(id);
    if (!current) return null;
    if (current.status !== 'draft') {
      const err = new Error('only draft policy versions can be edited');
      err.code = 'CONFLICT';
      throw err;
    }

    if (patch.change_summary === undefined) return current;

    const query = 'UPDATE policy_versions SET change_summary = $1, updated_at = now() WHERE id = $2 RETURNING *';
    const res = await db.query(query, [patch.change_summary, id]);
    const next = res.rows[0];

    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'policy_version.update', object_type: 'policy_version', object_id: id, before_value: current, after_value: next, ...(auditContext || {}) });
    return next;
  }

  async function publishPolicyVersion(id, actor, auditContext) {
    const current = await getPolicyVersion(id);
    if (!current) return null;
    if (current.status !== 'draft') {
      const err = new Error('Only draft versions can be published');
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    const client = await db.getClient();
    try {
      await client.query('BEGIN');
      const now = new Date().toISOString();
      const res = await client.query(
        `UPDATE policy_versions
         SET status = $1, published_by = $2, published_at = $3, effective_from = $3, updated_at = now()
         WHERE id = $4 RETURNING *`,
        ['published', actor.id, now, id]
      );
      const next = res.rows[0];
      await client.query('UPDATE policies SET status = $1, updated_at = now() WHERE id = $2', ['active', current.policy_id]);
      await client.query('COMMIT');
      await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'policy_version.publish', object_type: 'policy_version', object_id: id, before_value: current, after_value: next, ...(auditContext || {}) });
      return next;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async function getUserByUsername(username) {
    const userRes = await db.query('SELECT * FROM app_users WHERE username = $1', [username]);
    if (userRes.rows.length === 0) return null;
    const user = userRes.rows[0];

    const rolesRes = await db.query(`
      SELECT r.name FROM roles r
      JOIN user_roles ur ON ur.role_id = r.id
      WHERE ur.user_id = $1
    `, [user.id]);
    const roles = rolesRes.rows.map(r => r.name);

    const permsRes = await db.query(`
      SELECT p.code FROM permissions p
      JOIN role_permissions rp ON rp.permission_id = p.id
      JOIN user_roles ur ON ur.role_id = rp.role_id
      WHERE ur.user_id = $1
    `, [user.id]);
    const dbPerms = permsRes.rows.map(p => p.code);
    const rolePerms = permissionsForRoles(roles);
    const permissions = [...new Set([...dbPerms, ...rolePerms])];

    return {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      status: user.status,
      password_hash: user.password_hash,
      roles,
      permissions
    };
  }

  async function authenticateLocal(username, password) {
    const user = await getUserByUsername(username);
    if (!user || user.status !== 'active' || !user.password_hash) {
      return null;
    }
    
    if (!verifyPassword(password, user.password_hash)) {
      return null;
    }

    return {
      id: user.id,
      username: user.username,
      display_name: user.display_name,
      roles: user.roles,
      permissions: user.permissions
    };
  }

  async function createScanBatch(input, actor, auditContext) {
    const batch = await _createScanBatch(db, input, actor);
    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'scan_batch.create', object_type: 'scan_batch', object_id: batch.id, before_value: null, after_value: batch, ...(auditContext || {}) });
    return batch;
  }

  async function listScanBatches(filters = {}) {
    const filtered = applyWhitelistedEquality(
      'SELECT * FROM scan_batches WHERE 1=1',
      filters,
      SCAN_BATCH_LIST_COLUMNS
    );
    const res = await db.query(`${filtered.sql} ORDER BY created_at DESC`, filtered.values);
    return res.rows;
  }

  async function getScanBatch(id) {
    const res = await db.query('SELECT * FROM scan_batches WHERE id = $1', [id]);
    const batch = res.rows[0];
    if (!batch) return null;

    const jobsRes = await db.query('SELECT * FROM scan_jobs WHERE scan_batch_id = $1', [id]);
    return { ...batch, jobs: jobsRes.rows };
  }

  async function listFindings(filters = {}, actor = null) {
    let query = `
      SELECT f.*, a.hostname as asset_hostname, a.environment as asset_environment,
             c.title as control_title
      FROM findings f
      JOIN assets a ON f.asset_id = a.id
      JOIN controls c ON f.control_id = c.id
      WHERE 1=1
    `;
    const values = [];
    let counter = 1;

    // Standard equality filters
    if (filters.asset_id || filters.asset) {
      query += ` AND f.asset_id = $${counter++}`;
      values.push(filters.asset_id || filters.asset);
    }
    if (filters.control_id) {
      query += ` AND f.control_id = $${counter++}`;
      values.push(filters.control_id);
    }
    if (filters.status) {
      query += ` AND f.status = $${counter++}`;
      values.push(filters.status);
    }
    if (filters.severity) {
      query += ` AND f.severity = $${counter++}`;
      values.push(filters.severity);
    }
    // owner filter (maps to owner_user_id on findings)
    if (filters.owner || filters.owner_user_id) {
      query += ` AND f.owner_user_id = $${counter++}`;
      values.push(filters.owner || filters.owner_user_id);
    }
    // environment filter via asset join
    if (filters.environment) {
      query += ` AND a.environment = $${counter++}`;
      values.push(filters.environment);
    }
    // due_before filter on sla_due_at
    if (filters.due_before) {
      query += ` AND f.sla_due_at <= $${counter++}`;
      values.push(filters.due_before);
    }

    const scope = findingScopeFilter(actor, counter);
    query += `${scope.sql} ORDER BY f.risk_score DESC, f.created_at DESC`;
    const res = await db.query(query, [...values, ...scope.values]);
    return res.rows;
  }

  async function getFindingsSummary() {
    const res = await db.query(`
      SELECT 
        COUNT(*) as total_findings,
        SUM(CASE WHEN severity = 'critical' THEN 1 ELSE 0 END) as critical_findings,
        SUM(CASE WHEN severity = 'high' THEN 1 ELSE 0 END) as high_findings,
        AVG(risk_score) as avg_risk_score
      FROM findings 
      WHERE status IN ('open', 'in_progress', 'assigned')
    `);
    const row = res.rows[0];
    return {
      total_findings: parseInt(row.total_findings || 0, 10),
      critical_findings: parseInt(row.critical_findings || 0, 10),
      high_findings: parseInt(row.high_findings || 0, 10),
      avg_risk_score: parseFloat(row.avg_risk_score || 0).toFixed(2)
    };
  }

  async function listExceptionRequests(actor = null) {
    let query = `
      SELECT er.*, f.asset_id, f.control_id, f.owner_user_id, a.hostname as asset_hostname, c.title as control_title
      FROM exception_requests er
      JOIN findings f ON er.finding_id = f.id
      JOIN assets a ON f.asset_id = a.id
      JOIN controls c ON f.control_id = c.id
      WHERE 1=1
    `;
    const scope = findingScopeFilter(actor, 1);
    query = `${query}${scope.sql} ORDER BY er.created_at DESC`;
    const res = await db.query(query, scope.values);
    return res.rows;
  }

  async function createExceptionRequest(input, actor, auditContext) {
    const finding = await getFinding(input.finding_id, actor);
    if (!finding) {
      const err = new Error('finding not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    assertFindingAccess(actor, finding, 'write');
    // SoD: requester must not approve their own exception (enforced in reviewExceptionRequest).
    const id = randomUUID();
    const query = `
      INSERT INTO exception_requests (id, finding_id, requested_by, reason, business_justification, compensating_control, valid_until, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, 'requested') RETURNING *
    `;
    const values = [
      id, input.finding_id, actor.id, input.reason, input.business_justification,
      input.compensating_control, input.valid_until
    ];
    const res = await db.query(query, values);
    const exception = res.rows[0];

    await db.query('UPDATE findings SET status = $1, updated_at = now() WHERE id = $2', ['exception_requested', input.finding_id]);

    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'exception.request', object_type: 'exception_request', object_id: id, before_value: null, after_value: exception, ...(auditContext || {}) });
    return exception;
  }

  async function reviewExceptionRequest(id, input, actor, auditContext) {
    const reqRes = await db.query('SELECT * FROM exception_requests WHERE id = $1', [id]);
    const request = reqRes.rows[0];
    if (!request) return null;

    const finding = await getFinding(request.finding_id, actor);
    if (!finding) {
      const err = new Error('object access denied');
      err.code = 'FORBIDDEN';
      throw err;
    }

    if (actor.id === request.requested_by) {
      conflict('cannot approve own exception');
    }
    if (!['approved', 'rejected'].includes(input.decision)) {
      const err = new Error('decision must be approved or rejected');
      err.code = 'VALIDATION_ERROR';
      throw err;
    }

    const approvalId = randomUUID();
    await db.query(`
      INSERT INTO exception_approvals (id, exception_request_id, approver_user_id, decision, comments)
      VALUES ($1, $2, $3, $4, $5)
    `, [approvalId, id, actor.id, input.decision, input.comments || null]);

    const newStatus = input.decision === 'approved' ? 'approved' : 'rejected';
    const res = await db.query('UPDATE exception_requests SET status = $1, updated_at = now() WHERE id = $2 RETURNING *', [newStatus, id]);
    const updatedException = res.rows[0];

    const findingStatus = input.decision === 'approved' ? 'exception_approved' : 'open';
    await db.query('UPDATE findings SET status = $1, updated_at = now() WHERE id = $2', [findingStatus, request.finding_id]);

    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'exception.review', object_type: 'exception_request', object_id: id, before_value: request, after_value: updatedException, ...(auditContext || {}) });
    return updatedException;
  }

  async function revokeExceptionRequest(id, actor, auditContext) {
    const reqRes = await db.query('SELECT * FROM exception_requests WHERE id = $1', [id]);
    const request = reqRes.rows[0];
    if (!request) return null;
    if (request.status !== 'approved') {
      conflict('only approved exceptions can be revoked');
    }

    const res = await db.query(
      `UPDATE exception_requests SET status = 'revoked', updated_at = now() WHERE id = $1 RETURNING *`,
      [id]
    );
    const updated = res.rows[0];
    await db.query(
      `UPDATE findings SET status = 'reopened', updated_at = now() WHERE id = $1 AND status = 'exception_approved'`,
      [request.finding_id]
    );
    await addAuditEvent({
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'exception.revoke',
      object_type: 'exception_request',
      object_id: id,
      before_value: request,
      after_value: updated,
      ...(auditContext || {})
    });
    return updated;
  }

  async function createControl(versionId, input, actor, auditContext) {
    const version = await getPolicyVersion(versionId);
    if (!version) {
      const err = new Error('policy version not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    if (version.status !== 'draft') {
      const err = new Error('only draft policy versions can be modified');
      err.code = 'CONFLICT';
      throw err;
    }

    const id = randomUUID();
    const query = `
      INSERT INTO controls (
        id, policy_version_id, control_code, title, description, severity, expected_value, check_logic, remediation
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;
    const values = [
      id, versionId, input.control_code, input.title, input.description || null,
      input.severity, JSON.stringify(input.expected_value || {}),
      JSON.stringify(input.check_logic || {}), input.remediation || null
    ];
    const res = await db.query(query, values);
    const control = res.rows[0];
    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'control.create', object_type: 'control', object_id: control.id, before_value: null, after_value: control, ...(auditContext || {}) });
    return control;
  }

  async function listControls(versionId) {
    const res = await db.query('SELECT * FROM controls WHERE policy_version_id = $1 ORDER BY control_code ASC', [versionId]);
    return res.rows;
  }

  async function getControl(id) {
    const res = await db.query('SELECT * FROM controls WHERE id = $1', [id]);
    return res.rows[0] || null;
  }

  async function updateControl(id, patch, actor, auditContext) {
    const current = await getControl(id);
    if (!current) return null;
    const version = await getPolicyVersion(current.policy_version_id);
    if (!version || version.status !== 'draft') {
      const err = new Error('only draft policy versions can be modified');
      err.code = 'CONFLICT';
      throw err;
    }

    const fields = [];
    const values = [];
    let c = 1;
    for (const key of ['title', 'description', 'severity', 'remediation', 'enabled']) {
      if (patch[key] !== undefined) {
        fields.push(`${key} = $${c++}`);
        values.push(patch[key]);
      }
    }
    if (patch.expected_value !== undefined) {
      fields.push(`expected_value = $${c++}`);
      values.push(JSON.stringify(patch.expected_value));
    }
    if (patch.check_logic !== undefined) {
      fields.push(`check_logic = $${c++}`);
      values.push(JSON.stringify(patch.check_logic));
    }
    if (fields.length === 0) return current;

    values.push(id);
    const res = await db.query(
      `UPDATE controls SET ${fields.join(', ')}, updated_at = now() WHERE id = $${c} RETURNING *`,
      values
    );
    const next = res.rows[0];
    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'control.update', object_type: 'control', object_id: id, before_value: current, after_value: next, ...(auditContext || {}) });
    return next;
  }

  async function deleteControl(id, actor, auditContext) {
    const current = await getControl(id);
    if (!current) return null;
    const version = await getPolicyVersion(current.policy_version_id);
    if (!version || version.status !== 'draft') {
      const err = new Error('only draft policy versions can be modified');
      err.code = 'CONFLICT';
      throw err;
    }
    await db.query('DELETE FROM controls WHERE id = $1', [id]);
    await addAuditEvent({ actor_user_id: actor.id, actor_username: actor.username, action: 'control.delete', object_type: 'control', object_id: id, before_value: current, after_value: null, ...(auditContext || {}) });
    return current;
  }

  async function listScanJobs(batchId) {
    const res = await db.query(
      'SELECT * FROM scan_jobs WHERE scan_batch_id = $1 ORDER BY created_at ASC',
      [batchId]
    );
    return res.rows;
  }

  async function listScanJobResults(jobId) {
    const res = await db.query(
      `SELECT sr.*, c.control_code, c.title as control_title
       FROM scan_results sr
       JOIN controls c ON sr.control_id = c.id
       WHERE sr.scan_job_id = $1
       ORDER BY c.control_code ASC`,
      [jobId]
    );
    return res.rows;
  }

  async function cancelScanBatch(id, actor, auditContext) {
    const batch = await getScanBatch(id);
    if (!batch) return null;

    const client = await db.getClient();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE scan_jobs
         SET status = 'cancelled', updated_at = now(), completed_at = COALESCE(completed_at, now())
         WHERE scan_batch_id = $1 AND status = ANY($2::scan_job_status[])`,
        [id, ACTIVE_SCAN_JOB_STATUSES]
      );

      const jobsRes = await client.query('SELECT status FROM scan_jobs WHERE scan_batch_id = $1', [id]);
      const statuses = jobsRes.rows.map((r) => r.status);
      const hasFinishedWork = statuses.some((s) => ['completed', 'failed', 'timeout'].includes(s));
      const batchStatus = hasFinishedWork ? 'completed_with_errors' : 'cancelled';

      const res = await client.query(
        `UPDATE scan_batches
         SET status = $1, completed_at = COALESCE(completed_at, now()), updated_at = now()
         WHERE id = $2 RETURNING *`,
        [batchStatus, id]
      );
      await client.query('COMMIT');

      const next = { ...res.rows[0], jobs: (await listScanJobs(id)) };
      await addAuditEvent({
        actor_user_id: actor.id,
        actor_username: actor.username,
        action: 'scan_batch.cancel',
        object_type: 'scan_batch',
        object_id: id,
        before_value: batch,
        after_value: next,
        ...(auditContext || {})
      });
      return next;
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    } finally {
      client.release();
    }
  }

  async function createScanCredential(input, actor, auditContext) {
    const id = randomUUID();
    const secretEncrypted = encryptSecret(input.secret);
    const res = await db.query(
      `INSERT INTO scan_credentials (id, asset_id, label, username, secret_encrypted, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, asset_id, label, username, created_at`,
      [id, input.asset_id, input.label || 'default', input.username || null, secretEncrypted, actor.id]
    );
    const credential = res.rows[0];
    await addAuditEvent({
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'scan_credential.create',
      object_type: 'scan_credential',
      object_id: credential.id,
      before_value: null,
      after_value: credential,
      ...(auditContext || {})
    });
    return credential;
  }

  async function listScanCredentials(assetId) {
    const res = await db.query(
      `SELECT id, asset_id, label, username, created_at, updated_at
       FROM scan_credentials WHERE asset_id = $1 ORDER BY created_at DESC`,
      [assetId]
    );
    return res.rows;
  }

  async function createScanSchedule(input, actor, auditContext) {
    if (!input.policy_version_id) {
      validationError('policy_version_id is required');
    }
    const assetIds = Array.isArray(input.asset_ids) ? input.asset_ids : [];
    if (!input.asset_group_id && assetIds.length === 0) {
      validationError('asset_group_id or asset_ids is required');
    }
    if (!input.cron_expression) {
      validationError('cron_expression is required');
    }
    try {
      assertValidCron(input.cron_expression);
    } catch (e) {
      const err = new Error(`invalid cron_expression: ${e.message}`);
      err.code = 'VALIDATION_ERROR';
      throw err;
    }
    const nextRun = nextRunAfter(input.cron_expression, new Date());
    const id = randomUUID();
    const res = await db.query(
      `INSERT INTO scan_schedules (
         id, name, policy_version_id, asset_group_id, asset_ids, cron_expression, enabled, next_run_at, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        id,
        input.name || null,
        input.policy_version_id,
        input.asset_group_id || null,
        JSON.stringify(assetIds),
        input.cron_expression,
        input.enabled !== false,
        nextRun.toISOString(),
        actor.id
      ]
    );
    const schedule = res.rows[0];
    await addAuditEvent({
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'scan_schedule.create',
      object_type: 'scan_schedule',
      object_id: schedule.id,
      before_value: null,
      after_value: schedule,
      ...(auditContext || {})
    });
    return schedule;
  }

  async function listScanSchedules() {
    const res = await db.query('SELECT * FROM scan_schedules ORDER BY created_at DESC');
    return res.rows;
  }

  async function updateScanSchedule(id, patch, actor) {
    const currentRes = await db.query('SELECT * FROM scan_schedules WHERE id = $1', [id]);
    const current = currentRes.rows[0];
    if (!current) return null;

    if (patch.cron_expression !== undefined) {
      try {
        assertValidCron(patch.cron_expression);
      } catch (e) {
        const err = new Error(`invalid cron_expression: ${e.message}`);
        err.code = 'VALIDATION_ERROR';
        throw err;
      }
      if (patch.next_run_at === undefined) {
        patch.next_run_at = nextRunAfter(patch.cron_expression, new Date()).toISOString();
      }
    }

    const fields = [];
    const values = [];
    let c = 1;
    for (const key of ['name', 'policy_version_id', 'asset_group_id', 'cron_expression', 'enabled', 'last_run_at', 'next_run_at']) {
      if (patch[key] !== undefined) {
        fields.push(`${key} = $${c++}`);
        values.push(patch[key]);
      }
    }
    if (patch.asset_ids !== undefined) {
      fields.push(`asset_ids = $${c++}`);
      values.push(JSON.stringify(patch.asset_ids));
    }
    if (fields.length === 0) return current;

    values.push(id);
    const res = await db.query(
      `UPDATE scan_schedules SET ${fields.join(', ')}, updated_at = now() WHERE id = $${c} RETURNING *`,
      values
    );
    const next = res.rows[0];
    await addAuditEvent({
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'scan_schedule.update',
      object_type: 'scan_schedule',
      object_id: id,
      before_value: current,
      after_value: next
    });
    return next;
  }

  async function getFinding(id, actor = null) {
    const res = await db.query(
      `SELECT f.*, a.hostname as asset_hostname, c.title as control_title, c.control_code,
              EXISTS (SELECT 1 FROM exception_requests er WHERE er.finding_id = f.id) AS has_exception_request
       FROM findings f
       JOIN assets a ON f.asset_id = a.id
       JOIN controls c ON f.control_id = c.id
       WHERE f.id = $1`,
      [id]
    );
    const finding = res.rows[0] || null;
    if (finding && actor) {
      assertFindingAccess(actor, finding, 'read');
    }
    return finding;
  }

  async function updateFinding(id, patch, actor, auditContext) {
    const current = await getFinding(id);
    if (!current) return null;

    if (current.status === 'exception_approved' && patch.status !== undefined && patch.status !== current.status) {
      conflict('exception_approved findings remain until expiry');
    }

    if (patch.status !== undefined && patch.status !== current.status) {
      if (patch.status === 'closed') {
        if (current.status !== 'fixed_pending_validation' || !patch.manual_close) {
          conflict(`invalid finding status transition from ${current.status} to ${patch.status}`);
        }
      } else {
        const allowed = FINDING_STATUS_TRANSITIONS[current.status] || [];
        if (!allowed.includes(patch.status)) {
          conflict(`invalid finding status transition from ${current.status} to ${patch.status}`);
        }
      }
    }

    const fields = [];
    const values = [];
    let c = 1;
    if (patch.status !== undefined) {
      fields.push(`status = $${c++}`);
      values.push(patch.status);
      if (patch.status === 'closed') {
        fields.push(`closed_at = COALESCE(closed_at, now())`);
      }
    }
    if (patch.owner_user_id !== undefined) {
      fields.push(`owner_user_id = $${c++}`);
      values.push(patch.owner_user_id);
      if (patch.status === undefined && current.status === 'open' && patch.owner_user_id) {
        fields.push(`status = $${c++}`);
        values.push('assigned');
      }
    }
    if (fields.length === 0) return current;

    values.push(id);
    await db.query(
      `UPDATE findings SET ${fields.join(', ')}, updated_at = now() WHERE id = $${c}`,
      values
    );
    const next = await getFinding(id);
    await addAuditEvent({
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'finding.update',
      object_type: 'finding',
      object_id: id,
      before_value: current,
      after_value: next,
      ...(auditContext || {})
    });
    return next;
  }

  async function createFindingComment(findingId, input, actor) {
    const finding = await getFinding(findingId);
    if (!finding) return null;
    const id = randomUUID();
    const res = await db.query(
      `INSERT INTO finding_comments (id, finding_id, author_user_id, body, evidence)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, findingId, actor.id, input.body, JSON.stringify(input.evidence || {})]
    );
    return res.rows[0];
  }

  async function listFindingComments(findingId) {
    const res = await db.query(
      `SELECT fc.*, u.username as author_username, u.display_name as author_display_name
       FROM finding_comments fc
       LEFT JOIN app_users u ON fc.author_user_id = u.id
       WHERE fc.finding_id = $1
       ORDER BY fc.created_at ASC`,
      [findingId]
    );
    return res.rows;
  }

  async function revalidateFinding(id, actor, auditContext) {
    const finding = await getFinding(id);
    if (!finding) return null;

    if (finding.status !== 'fixed_pending_validation') {
      await db.query(
        `UPDATE findings SET status = 'fixed_pending_validation', updated_at = now() WHERE id = $1`,
        [id]
      );
    }

    const batch = await createScanBatch({
      name: `Revalidate ${finding.id}`,
      policy_version_id: finding.policy_version_id,
      asset_ids: [finding.asset_id],
      trigger_type: 'manual',
      priority: 'high'
    }, actor, auditContext);

    const updated = await getFinding(id);
    await addAuditEvent({
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'finding.revalidate',
      object_type: 'finding',
      object_id: id,
      before_value: finding,
      after_value: { finding: updated, scan_batch: batch },
      ...(auditContext || {})
    });
    return { finding: updated, scan_batch: batch };
  }

  async function getDashboard() {
    const openRes = await db.query(`
      SELECT
        COUNT(*) FILTER (WHERE status IN ('open', 'assigned', 'in_progress', 'reopened', 'fixed_pending_validation', 'exception_requested'))::int AS open_findings,
        COUNT(*) FILTER (WHERE severity = 'critical' AND status NOT IN ('closed', 'false_positive', 'exception_approved'))::int AS critical_findings,
        COUNT(*) FILTER (WHERE severity = 'high' AND status NOT IN ('closed', 'false_positive', 'exception_approved'))::int AS high_findings
      FROM findings
    `);

    const complianceRes = await db.query(`
      WITH latest AS (
        SELECT DISTINCT ON (sj.asset_id, sr.control_id)
          sr.result
        FROM scan_results sr
        JOIN scan_jobs sj ON sr.scan_job_id = sj.id
        WHERE sj.status = 'completed'
          AND sj.completed_at >= now() - interval '30 days'
        ORDER BY sj.asset_id, sr.control_id, sj.completed_at DESC
      )
      SELECT
        COUNT(*) FILTER (WHERE result = 'pass')::int AS pass_count,
        COUNT(*) FILTER (WHERE result IN ('pass', 'fail'))::int AS scored_count
      FROM latest
    `);

    const coverageRes = await db.query(`
      SELECT
        (SELECT COUNT(*)::int FROM assets WHERE status = 'active') AS active_assets,
        (SELECT COUNT(DISTINCT sj.asset_id)::int
         FROM scan_jobs sj
         JOIN assets a ON a.id = sj.asset_id
         WHERE sj.status = 'completed'
           AND sj.completed_at >= now() - interval '30 days'
           AND a.status = 'active') AS covered_assets
    `);

    const topFailingRes = await db.query(`
      WITH latest AS (
        SELECT DISTINCT ON (sj.asset_id, sr.control_id)
          sr.control_id, sr.result
        FROM scan_results sr
        JOIN scan_jobs sj ON sr.scan_job_id = sj.id
        WHERE sj.status = 'completed'
          AND sj.completed_at >= now() - interval '30 days'
        ORDER BY sj.asset_id, sr.control_id, sj.completed_at DESC
      )
      SELECT c.control_code, c.title, COUNT(*)::int AS fail_count
      FROM latest l
      JOIN controls c ON c.id = l.control_id
      WHERE l.result = 'fail'
      GROUP BY c.control_code, c.title
      ORDER BY fail_count DESC, c.control_code ASC
      LIMIT 10
    `);

    const passCount = complianceRes.rows[0]?.pass_count || 0;
    const scoredCount = complianceRes.rows[0]?.scored_count || 0;
    const activeAssets = coverageRes.rows[0]?.active_assets || 0;
    const coveredAssets = coverageRes.rows[0]?.covered_assets || 0;

    return {
      compliance_score: scoredCount > 0 ? passCount / scoredCount : 0,
      open_findings: openRes.rows[0]?.open_findings || 0,
      critical_findings: openRes.rows[0]?.critical_findings || 0,
      high_findings: openRes.rows[0]?.high_findings || 0,
      scan_coverage: activeAssets > 0 ? coveredAssets / activeAssets : 0,
      top_failing_controls: topFailingRes.rows
    };
  }

  async function createReport(input, actor) {
    const id = randomUUID();
    const res = await db.query(
      `INSERT INTO reports (id, type, format, generated_by, status, filter_snapshot)
       VALUES ($1, $2, $3, $4, 'queued', $5) RETURNING *`,
      [
        id,
        input.type,
        input.format || 'csv',
        actor.id,
        JSON.stringify(input.filters || input.filter_snapshot || {})
      ]
    );
    return res.rows[0];
  }

  async function getReport(id) {
    const res = await db.query('SELECT * FROM reports WHERE id = $1', [id]);
    return res.rows[0] || null;
  }

  async function listReports() {
    const res = await db.query('SELECT * FROM reports ORDER BY created_at DESC');
    return res.rows;
  }

  async function enqueueNotification({ event_type, recipient, subject, body, metadata }) {
    const id = randomUUID();
    const res = await db.query(
      `INSERT INTO notification_events (id, event_type, recipient, subject, body, status, metadata)
       VALUES ($1, $2, $3, $4, $5, 'pending', $6) RETURNING *`,
      [id, event_type, recipient, subject, body, JSON.stringify(metadata || {})]
    );
    return res.rows[0];
  }

  async function listPendingNotifications() {
    const res = await db.query(
      `SELECT * FROM notification_events WHERE status = 'pending' ORDER BY created_at ASC`
    );
    return res.rows;
  }

  async function markNotificationSent(id) {
    const res = await db.query(
      `UPDATE notification_events
       SET status = 'sent', sent_at = now(), attempts = attempts + 1, last_error = NULL
       WHERE id = $1 RETURNING *`,
      [id]
    );
    return res.rows[0] || null;
  }

  async function markNotificationFailed(id, errorMessage) {
    const res = await db.query(
      `UPDATE notification_events
       SET status = 'failed', attempts = attempts + 1, last_error = $2
       WHERE id = $1 RETURNING *`,
      [id, errorMessage || 'unknown error']
    );
    return res.rows[0] || null;
  }

  async function listUsers() {
    const res = await db.query('SELECT id, username, display_name, email FROM app_users ORDER BY username ASC');
    return res.rows;
  }

  async function getUserByExternalSubject(subject) {
    const res = await db.query('SELECT * FROM app_users WHERE external_subject = $1 LIMIT 1', [subject]);
    if (!res.rows[0]) return null;
    return getUserByUsername(res.rows[0].username);
  }

  async function getMfaState(userId) {
    const user = await db.query(
      'SELECT mfa_enabled, mfa_secret_encrypted FROM app_users WHERE id = $1',
      [userId]
    );
    const row = user.rows[0] || { mfa_enabled: false, mfa_secret_encrypted: null };
    let secret = null;
    if (row.mfa_secret_encrypted) {
      try {
        secret = decryptSecret(row.mfa_secret_encrypted);
      } catch {
        // Legacy plaintext lab secrets (pre-encryption) still usable
        if (/^[A-Z2-7]+=*$/i.test(row.mfa_secret_encrypted)) {
          secret = row.mfa_secret_encrypted;
        }
      }
    }
    return {
      mfa_enabled: row.mfa_enabled,
      mfa_secret_encrypted: row.mfa_secret_encrypted,
      mfa_secret: secret
    };
  }

  async function setMfaSecret(userId, secretBase32, enabled = true) {
    const encrypted = encryptSecret(secretBase32);
    await db.query(
      `UPDATE app_users SET mfa_secret_encrypted = $2, mfa_enabled = $3, updated_at = now() WHERE id = $1`,
      [userId, encrypted, enabled]
    );
  }

  async function upsertCmdbAssets(rows, actor, auditContext) {
    const results = [];
    for (const row of rows) {
      if (!row.hostname) continue;
      const existing = await db.query('SELECT id FROM assets WHERE hostname = $1 LIMIT 1', [row.hostname]);
      try {
        if (existing.rows[0]) {
          const asset = await updateAsset(existing.rows[0].id, {
            fqdn: row.fqdn,
            ip_address: row.ip_address,
            technology_type: row.technology_type,
            environment: row.environment,
            criticality: row.criticality,
            owner_user_id: row.owner_user_id || undefined,
            source: row.source || 'cmdb',
            tags: row.tags
          }, actor, auditContext);
          // source_external_id via direct update (whitelisted)
          if (row.source_external_id) {
            await db.query(
              `UPDATE assets SET source_external_id = $2, source = COALESCE($3, source), updated_at = now() WHERE id = $1`,
              [existing.rows[0].id, row.source_external_id, row.source || 'cmdb']
            );
          }
          results.push({ action: 'updated', id: existing.rows[0].id, hostname: row.hostname });
        } else {
          const asset = await createAsset({
            ...row,
            owner_user_id: row.owner_user_id || actor.id,
            source: row.source || 'cmdb'
          }, actor, auditContext);
          if (row.source_external_id) {
            await db.query(
              `UPDATE assets SET source_external_id = $2 WHERE id = $1`,
              [asset.id, row.source_external_id]
            );
          }
          results.push({ action: 'created', id: asset.id, hostname: row.hostname });
        }
      } catch (err) {
        results.push({ action: 'error', hostname: row.hostname, error: err.message });
      }
    }
    return results;
  }

  async function createReportSchedule(input, actor) {
    if (!input.cron_expression) validationError('cron_expression is required');
    try {
      assertValidCron(input.cron_expression);
    } catch (e) {
      validationError(`invalid cron_expression: ${e.message}`);
    }
    if (!Array.isArray(input.recipients) || input.recipients.length === 0) {
      validationError('recipients required');
    }
    const nextRun = nextRunAfter(input.cron_expression, new Date());
    const id = randomUUID();
    const res = await db.query(
      `INSERT INTO report_schedules (
         id, report_type, format, cron_expression, recipients, filters, enabled, next_run_at, created_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [
        id,
        input.report_type || input.type || 'compliance',
        input.format || 'csv',
        input.cron_expression,
        JSON.stringify(input.recipients),
        JSON.stringify(input.filters || {}),
        input.enabled !== false,
        nextRun.toISOString(),
        actor.id
      ]
    );
    return res.rows[0];
  }

  async function listReportSchedules() {
    const res = await db.query('SELECT * FROM report_schedules ORDER BY created_at DESC');
    return res.rows;
  }

  async function createPolicyMapping(input, actor, auditContext) {
    // Validate that policy version exists
    const pvRes = await db.query('SELECT id FROM policy_versions WHERE id = $1', [input.policy_version_id]);
    if (!pvRes.rows[0]) {
      const err = new Error('policy version not found');
      err.code = 'NOT_FOUND';
      throw err;
    }
    // Validate that asset group exists
    const agRes = await db.query('SELECT id FROM asset_groups WHERE id = $1', [input.asset_group_id]);
    if (!agRes.rows[0]) {
      const err = new Error('asset group not found');
      err.code = 'NOT_FOUND';
      throw err;
    }

    const id = randomUUID();
    let res;
    try {
      res = await db.query(
        `INSERT INTO policy_mappings (id, policy_version_id, asset_group_id, enabled)
         VALUES ($1, $2, $3, $4) RETURNING *`,
        [id, input.policy_version_id, input.asset_group_id, input.enabled !== false]
      );
    } catch (err) {
      if (err.code === '23505') {
        conflict('Policy version is already mapped to this asset group');
      }
      throw err;
    }

    const mapping = res.rows[0];
    await addAuditEvent({
      actor_user_id: actor.id,
      actor_username: actor.username,
      action: 'policy_mapping.create',
      object_type: 'policy_mapping',
      object_id: mapping.id,
      before_value: null,
      after_value: mapping,
      ...(auditContext || {})
    });
    return mapping;
  }

  async function listPolicyMappings(filters = {}) {
    let sql = 'SELECT pm.*, pv.version_number, ag.name as asset_group_name FROM policy_mappings pm JOIN policy_versions pv ON pm.policy_version_id = pv.id JOIN asset_groups ag ON pm.asset_group_id = ag.id WHERE 1=1';
    const values = [];
    let counter = 1;
    if (filters.policy_version_id) {
      sql += ` AND pm.policy_version_id = $${counter++}`;
      values.push(filters.policy_version_id);
    }
    if (filters.asset_group_id) {
      sql += ` AND pm.asset_group_id = $${counter++}`;
      values.push(filters.asset_group_id);
    }
    sql += ' ORDER BY pm.created_at DESC';
    const res = await db.query(sql, values);
    return res.rows;
  }

  return {
    createAsset,
    listAssets,
    getAsset,
    updateAsset,
    decommissionAsset,
    addAuditEvent,
    listAuditEvents,
    verifyAuditChain,
    createAssetGroup,
    listAssetGroups,
    getAssetGroup,
    createPolicy,
    listPolicies,
    getPolicy,
    updatePolicy,
    createPolicyVersion,
    getPolicyVersion,
    updatePolicyVersion,
    publishPolicyVersion,
    authenticateLocal,
    getUserByUsername,
    createScanBatch,
    listScanBatches,
    getScanBatch,
    cancelScanBatch,
    listScanJobs,
    listScanJobResults,
    createScanCredential,
    listScanCredentials,
    createScanSchedule,
    listScanSchedules,
    updateScanSchedule,
    listFindings,
    getFinding,
    updateFinding,
    createFindingComment,
    listFindingComments,
    revalidateFinding,
    getFindingsSummary,
    getDashboard,
    listExceptionRequests,
    createExceptionRequest,
    reviewExceptionRequest,
    revokeExceptionRequest,
    createControl,
    listControls,
    getControl,
    updateControl,
    deleteControl,
    createReport,
    getReport,
    listReports,
    enqueueNotification,
    listPendingNotifications,
    markNotificationSent,
    markNotificationFailed,
    listUsers,
    getUserByExternalSubject,
    getMfaState,
    setMfaSecret,
    upsertCmdbAssets,
    createReportSchedule,
    listReportSchedules,
    createPolicyMapping,
    listPolicyMappings
  };

}

module.exports = {
  createStore
};
