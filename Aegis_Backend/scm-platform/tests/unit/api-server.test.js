const assert = require('node:assert/strict');
const test = require('node:test');
const { before, beforeEach } = require('node:test');
const db = require('../../apps/api-server/src/db');
const { createApp } = require('../../apps/api-server/src/app');
const { loadConfig } = require('../../apps/api-server/src/config');
const { assertDbReady } = require('../helpers/db-preflight');

before(async () => {
  await assertDbReady();
});

function startTestServer(overrides = {}) {
  const config = loadConfig({ PORT: '0', FEATURE_AUTH_REQUIRED: 'false', ...overrides });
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

async function request(baseUrl, path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });
  const text = await response.text();
  return {
    status: response.status,
    headers: response.headers,
    body: text ? JSON.parse(text) : null
  };
}

async function login(baseUrl, username = 'security.admin', password = 'ChangeMe123!') {
  const response = await request(baseUrl, '/api/v1/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password })
  });
  assert.equal(response.status, 200);
  return response.body.data.access_token;
}

beforeEach(async () => {
  await db.query(`
    TRUNCATE TABLE
      notification_events,
      finding_comments,
      exception_approvals,
      exception_requests,
      findings,
      scan_results,
      scan_jobs,
      scan_batches,
      scan_schedules,
      scan_credentials,
      controls,
      policy_versions,
      policies,
      asset_group_members,
      asset_groups,
      assets,
      audit_events,
      reports
    CASCADE
  `);
});

test('health endpoints return live and ready states', async () => {
  const server = await startTestServer();
  try {
    const live = await request(server.baseUrl, '/health/live');
    assert.equal(live.status, 200);
    assert.equal(live.body.data.status, 'live');

    const ready = await request(server.baseUrl, '/health/ready');
    assert.equal(ready.status, 200);
    assert.equal(ready.body.data.status, 'ready');
    assert.equal(ready.body.data.mode, 'mvp');
    assert.equal(ready.body.data.dependencies.database, 'connected');
    assert.equal(ready.body.data.dependencies.queue, 'unused_db_poll');
  } finally {
    await server.close();
  }
});



test('policy draft lifecycle creates editable version history and audit events', async () => {
  const server = await startTestServer();
  try {
    const create = await request(server.baseUrl, '/api/v1/policies', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Linux Server Baseline',
        technology_type: 'linux',
        description: 'Initial Linux hardening draft',
        change_summary: 'Initial baseline'
      })
    });

    assert.equal(create.status, 201);
    assert.equal(create.body.data.status, 'draft');
    assert.equal(create.body.data.versions.length, 1);
    assert.equal(create.body.data.latest_version.version_number, 1);
    assert.equal(create.body.data.latest_version.change_summary, 'Initial baseline');

    const policyId = create.body.data.id;
    const patch = await request(server.baseUrl, `/api/v1/policies/${policyId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: 'Linux Server Baseline Draft',
        description: 'Updated policy metadata',
        change_summary: 'Ignored policy-level field'
      })
    });

    assert.equal(patch.status, 200);
    assert.equal(patch.body.data.name, 'Linux Server Baseline Draft');
    assert.equal(patch.body.data.change_summary, undefined);
    assert.equal(patch.body.data.versions[0].change_summary, 'Initial baseline');

    const createVersion = await request(server.baseUrl, `/api/v1/policies/${policyId}/versions`, {
      method: 'POST',
      body: JSON.stringify({ change_summary: 'Draft review pass' })
    });

    assert.equal(createVersion.status, 201);
    assert.equal(createVersion.body.data.version_number, 2);
    assert.equal(createVersion.body.data.status, 'draft');

    const versionId = createVersion.body.data.id;
    const updateVersion = await request(server.baseUrl, `/api/v1/policy-versions/${versionId}`, {
      method: 'PATCH',
      body: JSON.stringify({ change_summary: 'Reviewed draft changes' })
    });

    assert.equal(updateVersion.status, 200);
    assert.equal(updateVersion.body.data.change_summary, 'Reviewed draft changes');

    const read = await request(server.baseUrl, `/api/v1/policies/${policyId}`);
    assert.equal(read.status, 200);
    assert.equal(read.body.data.versions.length, 2);
    assert.equal(read.body.data.latest_version.id, versionId);
    assert.equal(read.body.data.latest_version.change_summary, 'Reviewed draft changes');

    const list = await request(server.baseUrl, '/api/v1/policies?technology_type=linux&status=draft');
    assert.equal(list.status, 200);
    assert.equal(list.body.pagination.total, 1);

    const policyAudit = await request(server.baseUrl, '/api/v1/audit-events?object_type=policy');
    assert.equal(policyAudit.status, 200);
    assert.equal(policyAudit.body.pagination.total, 2);

    const versionAudit = await request(server.baseUrl, '/api/v1/audit-events?object_type=policy_version');
    assert.equal(versionAudit.status, 200);
    assert.equal(versionAudit.body.pagination.total, 2);
    assert.deepEqual(versionAudit.body.data.map((event) => event.action), ['policy_version.update', 'policy_version.create']);
  } finally {
    await server.close();
  }
});

test('policy validation rejects unsupported technology and empty version summaries', async () => {
  const server = await startTestServer();
  try {
    const invalidPolicy = await request(server.baseUrl, '/api/v1/policies', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Unsupported Baseline',
        technology_type: 'mainframe'
      })
    });

    assert.equal(invalidPolicy.status, 400);
    assert.equal(invalidPolicy.body.error.code, 'VALIDATION_ERROR');
    assert.ok(invalidPolicy.body.error.details.some((item) => item.field === 'technology_type'));

    const create = await request(server.baseUrl, '/api/v1/policies', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Windows Server Baseline',
        technology_type: 'windows'
      })
    });

    const invalidVersion = await request(server.baseUrl, `/api/v1/policies/${create.body.data.id}/versions`, {
      method: 'POST',
      body: JSON.stringify({ change_summary: '' })
    });

    assert.equal(invalidVersion.status, 400);
    assert.equal(invalidVersion.body.error.code, 'VALIDATION_ERROR');
    assert.ok(invalidVersion.body.error.details.some((item) => item.field === 'change_summary'));
  } finally {
    await server.close();
  }
});

test('RBAC denies policy writes without policy permissions', async () => {
  const server = await startTestServer({ FEATURE_AUTH_REQUIRED: 'true' });
  try {
    const auditorToken = await login(server.baseUrl, 'auditor', 'ChangeMe123!');
    const response = await request(server.baseUrl, '/api/v1/policies', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auditorToken}`
      },
      body: JSON.stringify({
        name: 'Auditor Draft',
        technology_type: 'linux'
      })
    });

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'FORBIDDEN');
  } finally {
    await server.close();
  }
});

test('asset lifecycle creates, lists, reads, patches, decommissions, and audits', async () => {
  const server = await startTestServer();
  try {
    const create = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      body: JSON.stringify({
        hostname: 'prod-linux-01',
        fqdn: 'prod-linux-01.example.com',
        ip_address: '10.10.1.20',
        technology_type: 'linux',
        environment: 'prod',
        criticality: 'critical',
        owner_user_id: '11111111-1111-1111-1111-111111111111',
        fallback_owner_user_id: '22222222-2222-2222-2222-222222222222',
        tags: { pci: true }
      })
    });
    assert.equal(create.status, 201);
    assert.equal(create.body.data.hostname, 'prod-linux-01');

    const assetId = create.body.data.id;
    const list = await request(server.baseUrl, '/api/v1/assets?environment=prod');
    assert.equal(list.status, 200);
    assert.equal(list.body.pagination.total, 1);

    const read = await request(server.baseUrl, `/api/v1/assets/${assetId}`);
    assert.equal(read.status, 200);
    assert.equal(read.body.data.id, assetId);

    const patch = await request(server.baseUrl, `/api/v1/assets/${assetId}`, {
      method: 'PATCH',
      body: JSON.stringify({ criticality: 'high' })
    });
    assert.equal(patch.status, 200);
    assert.equal(patch.body.data.criticality, 'high');

    const inject = await request(server.baseUrl, `/api/v1/assets/${assetId}`, {
      method: 'PATCH',
      body: JSON.stringify({ '1=1;--': 'x', hostname: 'should-not-apply' })
    });
    assert.equal(inject.status, 400);
    const afterInject = await request(server.baseUrl, `/api/v1/assets/${assetId}`);
    assert.equal(afterInject.body.data.hostname, 'prod-linux-01');

    const decommission = await request(server.baseUrl, `/api/v1/assets/${assetId}`, {
      method: 'DELETE'
    });
    assert.equal(decommission.status, 204);

    const audit = await request(server.baseUrl, '/api/v1/audit-events');
    assert.equal(audit.status, 200);
    assert.equal(audit.body.pagination.total, 3);
  } finally {
    await server.close();
  }
});

test('production asset requires fallback owner', async () => {
  const server = await startTestServer();
  try {
    const create = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      body: JSON.stringify({
        hostname: 'prod-linux-02',
        technology_type: 'linux',
        environment: 'prod',
        criticality: 'critical',
        owner_user_id: '11111111-1111-1111-1111-111111111111'
      })
    });
    assert.equal(create.status, 400);
    assert.equal(create.body.error.code, 'VALIDATION_ERROR');
    assert.ok(create.body.error.details.some((item) => item.field === 'fallback_owner_user_id'));
  } finally {
    await server.close();
  }
});

test('invalid JSON returns validation envelope', async () => {
  const server = await startTestServer();
  try {
    const response = await fetch(`${server.baseUrl}/api/v1/assets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{not valid'
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'VALIDATION_ERROR');
  } finally {
    await server.close();
  }
});

test('local login issues bearer token with roles and permissions', async () => {
  const server = await startTestServer({ FEATURE_AUTH_REQUIRED: 'true' });
  try {
    const response = await request(server.baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        username: 'security.admin',
        password: 'ChangeMe123!'
      })
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.token_type, 'Bearer');
    assert.equal(typeof response.body.data.access_token, 'string');
    assert.ok(response.body.data.user.roles.includes('Security Admin'));
    assert.ok(response.body.data.user.permissions.includes('asset.write'));
  } finally {
    await server.close();
  }
});

test('protected routes require bearer token when auth is enabled', async () => {
  const server = await startTestServer({ FEATURE_AUTH_REQUIRED: 'true' });
  try {
    const response = await request(server.baseUrl, '/api/v1/assets');
    assert.equal(response.status, 401);
    assert.equal(response.body.error.code, 'UNAUTHORIZED');
  } finally {
    await server.close();
  }
});

test('RBAC denies users without required permission', async () => {
  const server = await startTestServer({ FEATURE_AUTH_REQUIRED: 'true' });
  try {
    const auditorToken = await login(server.baseUrl, 'auditor', 'ChangeMe123!');
    const response = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auditorToken}`
      },
      body: JSON.stringify({
        hostname: 'dev-linux-02',
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'medium',
        owner_user_id: '11111111-1111-1111-1111-111111111111'
      })
    });

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, 'FORBIDDEN');
  } finally {
    await server.close();
  }
});

test('authorized user can create asset when auth is enabled', async () => {
  const server = await startTestServer({ FEATURE_AUTH_REQUIRED: 'true' });
  try {
    const token = await login(server.baseUrl);
    const response = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify({
        hostname: 'dev-linux-03',
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'medium',
        owner_user_id: '11111111-1111-1111-1111-111111111111'
      })
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.data.hostname, 'dev-linux-03');
  } finally {
    await server.close();
  }
});

test('audit events can be filtered by action and object type', async () => {
  const server = await startTestServer();
  try {
    const create = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      body: JSON.stringify({
        hostname: 'dev-linux-04',
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'medium',
        owner_user_id: '11111111-1111-1111-1111-111111111111'
      })
    });
    assert.equal(create.status, 201);

    const filtered = await request(server.baseUrl, '/api/v1/audit-events?action=asset.create&object_type=asset');
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.pagination.total, 1);
    assert.equal(filtered.body.data[0].action, 'asset.create');
    assert.equal(filtered.body.data[0].object_type, 'asset');
    assert.equal(filtered.body.data[0].request_id.length > 0, true);
  } finally {
    await server.close();
  }
});

test('login audit event is searchable when audit permission is present', async () => {
  const server = await startTestServer({ FEATURE_AUTH_REQUIRED: 'true' });
  try {
    const token = await login(server.baseUrl, 'auditor', 'ChangeMe123!');
    const response = await request(server.baseUrl, '/api/v1/audit-events?action=auth.login', {
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.pagination.total, 1);
    assert.equal(response.body.data[0].action, 'auth.login');
    assert.equal(response.body.data[0].actor_username, 'auditor');
  } finally {
    await server.close();
  }
});

test('static asset group returns explicit members', async () => {
  const server = await startTestServer();
  try {
    const createAsset = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      body: JSON.stringify({
        hostname: 'group-linux-01',
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'medium',
        owner_user_id: '11111111-1111-1111-1111-111111111111'
      })
    });
    const assetId = createAsset.body.data.id;

    const createGroup = await request(server.baseUrl, '/api/v1/asset-groups', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Static Linux Group',
        type: 'static',
        asset_ids: [assetId]
      })
    });

    assert.equal(createGroup.status, 201);
    assert.equal(createGroup.body.data.member_count, 1);
    assert.equal(createGroup.body.data.members[0].id, assetId);
  } finally {
    await server.close();
  }
});

test('dynamic asset group matches environment technology criticality status and tags', async () => {
  const server = await startTestServer();
  try {
    await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      body: JSON.stringify({
        hostname: 'pci-linux-01',
        technology_type: 'linux',
        environment: 'prod',
        criticality: 'critical',
        owner_user_id: '11111111-1111-1111-1111-111111111111',
        fallback_owner_user_id: '22222222-2222-2222-2222-222222222222',
        tags: { pci: true }
      })
    });

    await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      body: JSON.stringify({
        hostname: 'nonpci-linux-01',
        technology_type: 'linux',
        environment: 'prod',
        criticality: 'critical',
        owner_user_id: '11111111-1111-1111-1111-111111111111',
        fallback_owner_user_id: '22222222-2222-2222-2222-222222222222',
        tags: { pci: false }
      })
    });

    const createGroup = await request(server.baseUrl, '/api/v1/asset-groups', {
      method: 'POST',
      body: JSON.stringify({
        name: 'PCI Production Linux',
        type: 'dynamic',
        query: {
          technology_type: 'linux',
          environment: 'prod',
          criticality: 'critical',
          status: 'active',
          tags: { pci: true }
        }
      })
    });

    assert.equal(createGroup.status, 201);
    assert.equal(createGroup.body.data.member_count, 1);
    assert.equal(createGroup.body.data.members[0].hostname, 'pci-linux-01');
  } finally {
    await server.close();
  }
});

test('list seeded users correctly', async () => {
  const server = await startTestServer();
  try {
    const list = await request(server.baseUrl, '/api/v1/users');
    assert.equal(list.status, 200);
    assert.ok(list.body.data.length >= 3);
    assert.ok(list.body.data.some((u) => u.username === 'security.admin'));
  } finally {
    await server.close();
  }
});

test('create and list controls for policy versions', async () => {
  const server = await startTestServer();
  try {
    // 1. Create a policy version
    const createPolicy = await request(server.baseUrl, '/api/v1/policies', {
      method: 'POST',
      body: JSON.stringify({
        name: 'Controls Test Baseline',
        technology_type: 'linux',
        change_summary: 'Initial baseline'
      })
    });
    assert.equal(createPolicy.status, 201);
    const versionId = createPolicy.body.data.latest_version.id;

    // 2. Add control to the policy version
    const createControl = await request(server.baseUrl, `/api/v1/policy-versions/${versionId}/controls`, {
      method: 'POST',
      body: JSON.stringify({
        control_code: 'SSH-01',
        title: 'Disable SSH Root Login',
        description: 'Verify root login is disabled in sshd_config',
        severity: 'high',
        expected_value: { PermitRootLogin: 'no' },
        check_logic: { grep: 'PermitRootLogin' }
      })
    });
    assert.equal(createControl.status, 201);
    assert.equal(createControl.body.data.control_code, 'SSH-01');

    // 3. List controls for the policy version
    const listControls = await request(server.baseUrl, `/api/v1/policy-versions/${versionId}/controls`);
    assert.equal(listControls.status, 200);
    assert.equal(listControls.body.data.length, 1);
    assert.equal(listControls.body.data[0].control_code, 'SSH-01');
  } finally {
    await server.close();
  }
});

test('request exception via finding and review with decision aliases', async () => {
  const server = await startTestServer({ FEATURE_AUTH_REQUIRED: 'true' });
  try {
    const ownerToken = await login(server.baseUrl, 'asset.owner', 'ChangeMe123!');
    const approverToken = await login(server.baseUrl, 'risk.approver', 'ChangeMe123!');
    const adminToken = await login(server.baseUrl, 'security.admin', 'ChangeMe123!');

    const createAsset = await request(server.baseUrl, '/api/v1/assets', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        hostname: 'test-host-exc',
        technology_type: 'linux',
        environment: 'dev',
        criticality: 'medium',
        owner_user_id: '00000000-0000-0000-0000-000000000003'
      })
    });
    assert.equal(createAsset.status, 201);
    const assetId = createAsset.body.data.id;

    const createPolicy = await request(server.baseUrl, '/api/v1/policies', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        name: 'Exception Test Policy',
        technology_type: 'linux',
        change_summary: 'Initial baseline'
      })
    });
    const policyId = createPolicy.body.data.id;
    const versionId = createPolicy.body.data.latest_version.id;

    const createControl = await request(server.baseUrl, `/api/v1/policy-versions/${versionId}/controls`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        control_code: 'EXP-01',
        title: 'Check SSH Port',
        severity: 'low'
      })
    });
    const controlId = createControl.body.data.id;

    const findingId = '99999999-9999-9999-9999-999999999999';
    await db.query(`
      INSERT INTO findings (id, asset_id, control_id, policy_id, policy_version_id, severity, status, owner_user_id)
      VALUES ($1, $2, $3, $4, $5, 'low', 'open', '00000000-0000-0000-0000-000000000003')
    `, [findingId, assetId, controlId, policyId, versionId]);

    const createExc = await request(server.baseUrl, `/api/v1/findings/${findingId}/exceptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        reason: 'Legacy app constraint',
        business_justification: 'Required for operations',
        compensating_control: 'Port restricted in firewall',
        valid_until: new Date(Date.now() + 86400000).toISOString()
      })
    });
    assert.equal(createExc.status, 201);
    assert.equal(createExc.body.data.status, 'requested');
    const exceptionId = createExc.body.data.id;

    const selfApprove = await request(server.baseUrl, `/api/v1/exceptions/${exceptionId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ comments: 'self approve' })
    });
    assert.equal(selfApprove.status, 409);

    const approve = await request(server.baseUrl, `/api/v1/exceptions/${exceptionId}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${approverToken}` },
      body: JSON.stringify({ comments: 'Approved by risk approver' })
    });
    assert.equal(approve.status, 200);
    assert.equal(approve.body.data.status, 'approved');

    const revoke = await request(server.baseUrl, `/api/v1/exceptions/${exceptionId}/revoke`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${approverToken}` },
      body: JSON.stringify({})
    });
    assert.equal(revoke.status, 200);
    assert.equal(revoke.body.data.status, 'revoked');
    const findingAfterRevoke = await db.query('SELECT status FROM findings WHERE id = $1', [findingId]);
    assert.equal(findingAfterRevoke.rows[0].status, 'reopened');

    const createControl2 = await request(server.baseUrl, `/api/v1/policy-versions/${versionId}/controls`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({
        control_code: 'EXP-02',
        title: 'Check SSH Port 2',
        severity: 'low'
      })
    });
    const controlId2 = createControl2.body.data.id;

    const findingId2 = '88888888-8888-8888-8888-888888888888';
    await db.query(`
      INSERT INTO findings (id, asset_id, control_id, policy_id, policy_version_id, severity, status, owner_user_id)
      VALUES ($1, $2, $3, $4, $5, 'low', 'open', '00000000-0000-0000-0000-000000000003')
    `, [findingId2, assetId, controlId2, policyId, versionId]);

    const createExc2 = await request(server.baseUrl, `/api/v1/findings/${findingId2}/exceptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${ownerToken}` },
      body: JSON.stringify({
        reason: 'Legacy constraint 2',
        business_justification: 'Required',
        compensating_control: 'None',
        valid_until: new Date(Date.now() + 86400000).toISOString()
      })
    });
    assert.equal(createExc2.status, 201);
    const exceptionId2 = createExc2.body.data.id;

    const reject = await request(server.baseUrl, `/api/v1/exceptions/${exceptionId2}/reject`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${approverToken}` },
      body: JSON.stringify({ comments: 'Rejected due to risk' })
    });
    assert.equal(reject.status, 200);
    assert.equal(reject.body.data.status, 'rejected');
  } finally {
    await server.close();
  }
});
