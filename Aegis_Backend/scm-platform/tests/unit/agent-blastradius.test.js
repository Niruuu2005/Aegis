const assert = require('node:assert/strict');
const test = require('node:test');
const { loadProfile, listAvailableProfiles } = require('../../packages/benchmark-engine');
const { analyzeBlastRadius } = require('../../packages/scanner-plugins/remediation');
const { handleAgentHeartbeat, handleAgentReport } = require('../../apps/api-server/src/agent');
const { collectLocalPosture } = require('../../apps/endpoint-agent');

test('benchmark-engine loads and validates Windows Server 2022 and RHEL 9 profiles', () => {
  const profiles = listAvailableProfiles();
  assert.ok(profiles.includes('cis-windows-server-2022-l1.json'));
  assert.ok(profiles.includes('cis-rhel-9-l1.json'));

  const winProfile = loadProfile('cis-windows-server-2022-l1.json');
  assert.equal(winProfile.technology_type, 'windows');
  assert.ok(winProfile.controls.length >= 3);
  const winFw = winProfile.controls.find(c => c.control_code === 'CIS-WIN-FW-01');
  assert.ok(winFw);
  assert.equal(winFw.severity, 'critical');
  assert.ok(winFw.mappings.some(m => m.framework === 'PCI-DSS'));

  const rhelProfile = loadProfile('cis-rhel-9-l1.json');
  assert.equal(rhelProfile.technology_type, 'linux');
  assert.ok(rhelProfile.controls.length >= 3);
  const rhelSel = rhelProfile.controls.find(c => c.control_code === 'CIS-RHEL-SEL-01');
  assert.ok(rhelSel);
  assert.equal(rhelSel.severity, 'critical');
  assert.ok(rhelSel.mappings.some(m => m.framework === 'NIST'));
});

test('analyzeBlastRadius calculates service disruption and diff preview for SSH configuration', () => {
  const control = {
    control_code: 'CIS-LNX-SSH-01',
    title: 'Disable SSH Root Login',
    remediation: 'sed -i -E "s/^#?PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config',
    expected_value: { PermitRootLogin: 'no' }
  };
  const asset = { hostname: 'prod-api-01', technology_type: 'linux' };

  const analysis = analyzeBlastRadius(control, asset);
  assert.equal(analysis.control_code, 'CIS-LNX-SSH-01');
  assert.equal(analysis.affected_service, 'sshd.service');
  assert.equal(analysis.restart_required, true);
  assert.equal(analysis.target_file, '/etc/ssh/sshd_config');
  assert.equal(analysis.syntax_check_command, 'sshd -t');
  assert.equal(analysis.risk_level, 'medium');
  assert.ok(analysis.diff_preview.includes('PermitRootLogin'));
});

test('analyzeBlastRadius flags high risk for firewall modifications', () => {
  const control = {
    control_code: 'CIS-LNX-FW-01',
    title: 'Ensure UFW / firewalld is active',
    remediation: 'systemctl enable --now firewalld && ufw enable',
    expected_value: { state: 'active' }
  };
  const asset = { hostname: 'db-srv-01', technology_type: 'linux' };

  const analysis = analyzeBlastRadius(control, asset);
  assert.equal(analysis.risk_level, 'high');
  assert.ok(analysis.affected_service.includes('firewall') || analysis.affected_service.includes('ufw'));
});

test('analyzeBlastRadius analyzes Windows Defender Firewall remediation safely', () => {
  const control = {
    control_code: 'CIS-WIN-9.1.1',
    title: 'Enable Windows Defender Firewall',
    remediation: 'Set-NetFirewallProfile -Profile Domain -Enabled True',
    expected_value: { FirewallState: 'Enabled' }
  };
  const asset = { hostname: 'win-dc-01', technology_type: 'windows' };

  const analysis = analyzeBlastRadius(control, asset);
  assert.equal(analysis.affected_service, 'MpsSvc (Windows Defender Firewall)');
  assert.equal(analysis.restart_required, false);
});

test('endpoint agent collectLocalPosture generates valid CIS evidence without network', () => {
  const posture = collectLocalPosture();
  assert.ok(Array.isArray(posture));
  assert.ok(posture.length >= 2);
  for (const item of posture) {
    assert.ok(item.control_code);
    assert.ok(['pass', 'fail'].includes(item.result));
    assert.ok(item.actual_value);
    assert.ok(item.evidence);
    assert.ok(item.collection_method);
  }
});

test('handleAgentHeartbeat registers heartbeat in database', async () => {
  const queries = [];
  const mockDb = {
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (sql.includes('SELECT id, tags FROM assets')) {
        return { rows: [{ id: '11111111-1111-1111-1111-111111111111', tags: {} }] };
      }
      return { rows: [] };
    }
  };

  const res = await handleAgentHeartbeat(mockDb, {
    agent_id: 'agent-test-01',
    hostname: 'test-node',
    agent_version: '1.2.0'
  });

  assert.equal(res.status, 'acknowledged');
  assert.equal(res.agent_id, 'agent-test-01');
  assert.ok(queries.some(q => q.sql.includes('worker_heartbeats')));
  assert.ok(queries.some(q => q.sql.includes('UPDATE assets')));
});

test('handleAgentReport ingests posture assessment and creates findings', async () => {
  const queries = [];
  const mockDb = {
    query: async (sql, params) => {
      queries.push({ sql, params });
      if (sql.includes('SELECT * FROM assets')) {
        return { rows: [{ id: 'aaaaaaaa-0000-0000-0000-000000000001', hostname: 'target-01', technology_type: 'linux' }] };
      }
      if (sql.includes('SELECT pv.*, p.id AS policy_id FROM policy_versions')) {
        return { rows: [{ id: 'bbbbbbbb-0000-0000-0000-000000000001', policy_id: 'cccccccc-0000-0000-0000-000000000001', status: 'published' }] };
      }
      if (sql.includes('INSERT INTO scan_batches')) {
        return { rows: [{ id: 'batch-001' }] };
      }
      if (sql.includes('INSERT INTO scan_jobs')) {
        return { rows: [{ id: 'job-001' }] };
      }
      if (sql.includes('SELECT * FROM controls')) {
        return { rows: [{ id: 'ctrl-001', control_code: params[1] || 'CIS-LINUX-5.2.1', severity: 'critical', expected_value: { PermitRootLogin: 'no' } }] };
      }
      if (sql.includes('INSERT INTO scan_results')) {
        return { rows: [{ id: 'result-001' }] };
      }
      if (sql.includes('SELECT id, status, repeat_count FROM findings')) {
        return { rows: [] }; // No existing finding
      }
      return { rows: [] };
    }
  };

  const report = {
    agent_id: 'agent-linux-01',
    hostname: 'target-01',
    os_type: 'linux',
    results: [
      {
        control_code: 'CIS-LINUX-5.2.1',
        result: 'fail',
        actual_value: { PermitRootLogin: 'yes' },
        evidence: { line: 'PermitRootLogin yes' }
      },
      {
        control_code: 'CIS-LINUX-4.1.1',
        result: 'pass',
        actual_value: { service: 'active' },
        evidence: { status: 'running' }
      }
    ]
  };

  const summary = await handleAgentReport(mockDb, {}, report);
  assert.equal(summary.success, true);
  assert.equal(summary.controls_evaluated, 2);
  assert.equal(summary.failed_count, 1);
  assert.equal(summary.passed_count, 1);
  assert.ok(summary.results.every(r => r.evidence_hash && r.evidence_hash.length === 64)); // Valid SHA-256
  assert.ok(queries.some(q => q.sql.includes('INSERT INTO findings')));
});
