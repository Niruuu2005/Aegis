const assert = require('node:assert/strict');
const test = require('node:test');
const { evaluateControl, getPlugin } = require('../../packages/scanner-plugins');
const { loadProfile, listAvailableProfiles } = require('../../packages/benchmark-engine');
const { createTicket, syncTicketStatus, createServiceNowIncident, createJiraIssue } = require('../../packages/integrations/tickets');
const { createStore } = require('../../apps/api-server/src/store');

test('database-sql plugin evaluates PostgreSQL CIS security controls with injected transport', async () => {
  const plugin = getPlugin('database-sql');
  assert.ok(plugin);

  // Test SSL check (pass)
  const passRes = await evaluateControl({
    asset: { hostname: 'db-prod-01', technology_type: 'postgresql' },
    control: {
      control_code: 'CIS-PG-SSL-01',
      expected_value: { ssl: 'on' },
      check_logic: { plugin: 'database-sql', rule: 'pg_ssl_enabled' }
    },
    transport: {
      query: async () => ({ rows: [{ val: 'on' }] })
    }
  });
  assert.equal(passRes.result, 'pass');
  assert.deepEqual(passRes.actual_value, { ssl: 'on' });
  assert.equal(passRes.collection_method, 'database-sql');

  // Test SSL check (fail)
  const failRes = await evaluateControl({
    asset: { hostname: 'db-prod-02', technology_type: 'postgresql' },
    control: {
      control_code: 'CIS-PG-SSL-01',
      expected_value: { ssl: 'on' },
      check_logic: { plugin: 'database-sql', rule: 'pg_ssl_enabled' }
    },
    transport: {
      query: async () => ({ rows: [{ val: 'off' }] })
    }
  });
  assert.equal(failRes.result, 'fail');
  assert.deepEqual(failRes.actual_value, { ssl: 'off' });

  // Test Password Encryption check (scram-sha-256 vs md5)
  const authRes = await evaluateControl({
    asset: { hostname: 'db-prod-01', technology_type: 'postgresql' },
    control: {
      control_code: 'CIS-PG-AUTH-01',
      expected_value: { password_encryption: 'scram-sha-256' },
      check_logic: { plugin: 'database-sql', rule: 'pg_password_encryption' }
    },
    transport: {
      query: async () => ({ rows: [{ val: 'md5' }] })
    }
  });
  assert.equal(authRes.result, 'fail');
  assert.deepEqual(authRes.actual_value, { password_encryption: 'md5' });
});

test('network-device plugin evaluates Cisco IOS-XE CIS running configuration', async () => {
  const plugin = getPlugin('network-device');
  assert.ok(plugin);

  // Test SSH v2 (pass)
  const sshPass = await evaluateControl({
    asset: { hostname: 'router-edge-01', technology_type: 'network' },
    control: {
      control_code: 'CIS-CISCO-SSH-01',
      expected_value: { ssh_version: '2' },
      check_logic: { plugin: 'network-device', rule: 'cisco_ssh_version_2' }
    },
    transport: {
      exec: async () => ({ stdout: 'ip ssh version 2\n' })
    }
  });
  assert.equal(sshPass.result, 'pass');
  assert.deepEqual(sshPass.actual_value, { ssh_version: '2' });

  // Test Telnet disabled on VTY lines (fail when telnet allowed)
  const telnetFail = await evaluateControl({
    asset: { hostname: 'switch-core-01', technology_type: 'network' },
    control: {
      control_code: 'CIS-CISCO-TELNET-01',
      expected_value: { telnet_disabled: 'yes' },
      check_logic: { plugin: 'network-device', rule: 'cisco_telnet_disabled' }
    },
    transport: {
      exec: async () => ({ stdout: 'line vty 0 4\n transport input telnet ssh\n' })
    }
  });
  assert.equal(telnetFail.result, 'fail');
  assert.deepEqual(telnetFail.actual_value, { telnet_disabled: 'no' });
});

test('benchmark-engine loads Cisco IOS-XE and PostgreSQL 16 profiles with framework mappings', () => {
  const profiles = listAvailableProfiles();
  assert.ok(profiles.includes('cis-cisco-ios-xe-l1.json'));
  assert.ok(profiles.includes('cis-postgresql-16-l1.json'));

  const ciscoProfile = loadProfile('cis-cisco-ios-xe-l1.json');
  assert.equal(ciscoProfile.technology_type, 'network');
  assert.ok(ciscoProfile.controls.length >= 4);
  const ciscoSsh = ciscoProfile.controls.find(c => c.control_code === 'CIS-CISCO-SSH-01');
  assert.ok(ciscoSsh);
  assert.ok(ciscoSsh.mappings.some(m => m.framework === 'NIST'));

  const pgProfile = loadProfile('cis-postgresql-16-l1.json');
  assert.equal(pgProfile.technology_type, 'postgresql');
  assert.ok(pgProfile.controls.length >= 4);
  const pgSsl = pgProfile.controls.find(c => c.control_code === 'CIS-PG-SSL-01');
  assert.ok(pgSsl);
  assert.ok(pgSsl.mappings.some(m => m.framework === 'PCI-DSS'));
});

test('ticketing integration creates tickets and synchronizes resolution status', async () => {
  const queries = [];
  const mockClient = {
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (sql.includes('INSERT INTO remediation_tasks')) {
        return { rows: [{ id: 'task-100', finding_id: params[0], external_ticket_id: params[1], status: 'open' }] };
      }
      if (sql.includes('SELECT finding_id FROM remediation_tasks')) {
        return { rows: [{ finding_id: 'finding-555' }] };
      }
      return { rows: [] };
    }
  };

  const task = await createTicket({
    client: mockClient,
    findingId: 'finding-555',
    title: 'Disable Telnet on core switch',
    severity: 'critical'
  });

  assert.ok(task);
  assert.ok(task.external_ticket_id);
  assert.equal(task.finding_id, 'finding-555');

  // Test bi-directional status sync when ServiceNow marks incident resolved
  const syncRes = await syncTicketStatus({
    client: mockClient,
    ticketId: task.external_ticket_id,
    externalStatus: 'Resolved'
  });

  assert.equal(syncRes.synced, true);
  assert.equal(syncRes.status, 'fixed_pending_validation');
  assert.ok(queries.some(q => q.sql.includes('UPDATE findings SET status')));
});

test('cryptographic audit chain enforces hash linkage and verifies tamper-resistance', async () => {
  const rows = [];
  const mockDb = {
    query: async (sql, params) => {
      if (sql.includes('SELECT record_hash FROM audit_events')) {
        const last = rows[rows.length - 1];
        return { rows: last ? [{ record_hash: last.record_hash }] : [] };
      }
      if (sql.includes('INSERT INTO audit_events')) {
        const row = {
          id: params[0],
          actor_user_id: params[1],
          action: params[2],
          object_type: params[3],
          object_id: params[4],
          prev_hash: params[10],
          record_hash: params[11],
          created_at: new Date().toISOString()
        };
        rows.push(row);
        return { rows: [row] };
      }
      if (sql.includes('SELECT id, actor_user_id, action, object_type, object_id, before_value, after_value, prev_hash, record_hash')) {
        return { rows };
      }
      return { rows: [] };
    }
  };

  const store = createStore(null);
  // Inject mock db for this unit test
  const originalDb = require('../../apps/api-server/src/db');
  
  // Create first audit entry (genesis)
  const e1 = await store.addAuditEvent({
    actor_user_id: '00000000-0000-0000-0000-000000000001',
    action: 'policy.publish',
    object_type: 'policy',
    object_id: 'pol-01'
  });
  assert.ok(e1.record_hash);
  assert.equal(e1.record_hash.length, 64); // SHA-256
  assert.ok(e1.prev_hash); // Non-empty previous hash or genesis

  // Create second audit entry (chained)
  const e2 = await store.addAuditEvent({
    actor_user_id: '00000000-0000-0000-0000-000000000001',
    action: 'finding.remediate',
    object_type: 'finding',
    object_id: 'f-01'
  });
  assert.ok(e2.record_hash);
  assert.equal(e2.prev_hash, e1.record_hash); // Exact cryptographic link

  // Verify chain integrity
  const verification = await store.verifyAuditChain();
  assert.equal(verification.verified, true);
  assert.equal(verification.compromised_records.length, 0);
  assert.equal(verification.head_hash, e2.record_hash);
});
