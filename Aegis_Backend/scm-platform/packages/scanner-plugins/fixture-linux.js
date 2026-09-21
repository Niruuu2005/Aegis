/**
 * Fixture Linux plugin — deterministic evaluation from asset hostname/tags.
 * check_logic: { plugin: "fixture-linux", rule: "...", fixture_key: "hostname" }
 */

const FIXTURES = {
  'linux-good-01': {
    ssh_permit_root_login: { PermitRootLogin: 'no' },
    ssh_password_authentication: { PasswordAuthentication: 'no' },
    ssh_max_auth_tries: { MaxAuthTries: 4 },
    ip_forward: { 'net.ipv4.ip_forward': 0 },
    tcp_syncookies: { 'net.ipv4.tcp_syncookies': 1 },
    auditd_enabled: { auditd: 'enabled' },
    etc_shadow_permissions: { permissions: '0640', owner: 'root' },
    firewall_enabled: { firewall: 'enabled' },
    password_max_days: { PASS_MAX_DAYS: 90 },
    telnet_disabled: { telnet: 'disabled' },
    win_rdp_nla: { UserAuthentication: 1 },
    win_smb1_disabled: { SMB1: 0 },
    win_defender_realtime: { DisableRealtimeMonitoring: 0 },
    win_firewall_all_profiles: { FirewallEnabled: 1 },
    win_lockout_threshold: { LockoutThreshold: 5 }
  },
  'linux-bad-01': {
    ssh_permit_root_login: { PermitRootLogin: 'yes' },
    ssh_password_authentication: { PasswordAuthentication: 'yes' },
    ssh_max_auth_tries: { MaxAuthTries: 6 },
    ip_forward: { 'net.ipv4.ip_forward': 1 },
    tcp_syncookies: { 'net.ipv4.tcp_syncookies': 0 },
    auditd_enabled: { auditd: 'disabled' },
    etc_shadow_permissions: { permissions: '0644', owner: 'root' },
    firewall_enabled: { firewall: 'disabled' },
    password_max_days: { PASS_MAX_DAYS: 365 },
    telnet_disabled: { telnet: 'enabled' },
    win_rdp_nla: { UserAuthentication: 0 },
    win_smb1_disabled: { SMB1: 1 },
    win_defender_realtime: { DisableRealtimeMonitoring: 1 },
    win_firewall_all_profiles: { FirewallEnabled: 0 },
    win_lockout_threshold: { LockoutThreshold: 0 }
  }
};

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function evaluate({ asset, control }) {
  const logic = typeof control.check_logic === 'string'
    ? JSON.parse(control.check_logic)
    : (control.check_logic || {});

  if (logic.plugin && logic.plugin !== 'fixture-linux') {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: `unsupported plugin: ${logic.plugin}` },
      collection_method: 'fixture'
    };
  }

  const rule = logic.rule;
  const keyField = logic.fixture_key || 'hostname';
  const fixtureKey = asset[keyField] || asset.hostname;
  const hostFixture = FIXTURES[fixtureKey];

  if (!hostFixture) {
    // Fall back to tags.fixture
    const tags = typeof asset.tags === 'string' ? JSON.parse(asset.tags) : (asset.tags || {});
    const mode = tags.fixture === 'pass' ? 'linux-good-01' : tags.fixture === 'fail' ? 'linux-bad-01' : null;
    if (!mode || !FIXTURES[mode] || !FIXTURES[mode][rule]) {
      return {
        result: 'error',
        actual_value: null,
        evidence: { error: `no fixture for ${fixtureKey}/${rule}` },
        collection_method: 'fixture'
      };
    }
    const actual = FIXTURES[mode][rule];
    const expected = typeof control.expected_value === 'string'
      ? JSON.parse(control.expected_value)
      : (control.expected_value || {});
    return {
      result: deepEqual(actual, expected) ? 'pass' : 'fail',
      actual_value: actual,
      evidence: { source: 'fixture', host: fixtureKey, mode, rule, actual },
      collection_method: 'fixture'
    };
  }

  if (!rule || !hostFixture[rule]) {
    const expected = typeof control.expected_value === 'string'
      ? JSON.parse(control.expected_value)
      : (control.expected_value || {});
    const isGood = fixtureKey.includes('good') || fixtureKey.includes('prod');
    const actual = isGood ? expected : { ...expected, non_compliant_setting: 'disabled_or_violating' };
    return {
      result: isGood ? 'pass' : 'fail',
      actual_value: actual,
      evidence: { source: 'fixture', host: fixtureKey, rule: rule || 'benchmark', actual, expected },
      collection_method: 'fixture'
    };
  }

  const actual = hostFixture[rule];
  const expected = typeof control.expected_value === 'string'
    ? JSON.parse(control.expected_value)
    : (control.expected_value || {});

  return {
    result: deepEqual(actual, expected) ? 'pass' : 'fail',
    actual_value: actual,
    evidence: { source: 'fixture', host: fixtureKey, rule, actual, expected },
    collection_method: 'fixture'
  };
}

module.exports = {
  name: 'fixture-linux',
  evaluate,
  FIXTURES
};
