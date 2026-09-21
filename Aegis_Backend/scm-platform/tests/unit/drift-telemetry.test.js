const assert = require('node:assert/strict');
const test = require('node:test');
const { mapActiveDirectoryGroups } = require('../../packages/integrations/idp');
const { ingestDriftEvent } = require('../../apps/api-server/src/drift');

test('idp maps Active Directory groups to Aegis RBAC personas', () => {
  const adminRoles = mapActiveDirectoryGroups(['CN=SecOps_Engineers,OU=IT', 'CN=Auditors']);
  assert.ok(adminRoles.includes('Security Admin'));
  assert.ok(adminRoles.includes('Auditor'));

  const riskRoles = mapActiveDirectoryGroups(['CN=Risk_Approvers,OU=Risk']);
  assert.ok(riskRoles.includes('Risk Approver'));

  const fallbackRoles = mapActiveDirectoryGroups(['CN=Random_Staff']);
  assert.deepEqual(fallbackRoles, ['Asset Owner']);
});

test('ingestDriftEvent validates required identifiers', async () => {
  const mockDb = { query: async () => ({ rows: [] }) };
  await assert.rejects(
    async () => ingestDriftEvent(mockDb, null, { path: '/etc/ssh/sshd_config' }),
    /Must provide asset_id, hostname, or ip_address/
  );
});

test('ingestDriftEvent detects asset and queues high-priority scan job', async () => {
  const queries = [];
  const mockDb = {
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (sql.includes('FROM assets')) {
        return { rows: [{ id: 'asset-123', hostname: 'target-web-01' }] };
      }
      if (sql.includes('FROM controls')) {
        return {
          rows: [
            { id: 'ctrl-ssh-01', control_code: 'CIS-LNX-SSH-01', policy_version_id: 'ver-1' }
          ]
        };
      }
      if (sql.includes('FROM findings')) {
        return { rows: [{ id: 'find-001', status: 'closed' }] };
      }
      if (sql.includes('INSERT INTO scan_batches')) {
        return { rows: [{ id: 'batch-drift-1' }] };
      }
      if (sql.includes('INSERT INTO scan_jobs')) {
        return { rows: [{ id: 'job-drift-1' }] };
      }
      return { rows: [] };
    }
  };

  const result = await ingestDriftEvent(mockDb, null, {
    hostname: 'target-web-01',
    path: '/etc/ssh/sshd_config',
    event_type: 'CONFIG_FILE_MODIFIED',
    actor: 'admin'
  });

  assert.equal(result.success, true);
  assert.equal(result.drift_detected, true);
  assert.equal(result.asset.hostname, 'target-web-01');
  assert.equal(result.matched_controls_count, 1);
  assert.equal(result.scan_job_id, 'job-drift-1');
  assert.equal(result.affected_findings.length, 1);
  assert.equal(result.affected_findings[0].status, 'reopened');
});
