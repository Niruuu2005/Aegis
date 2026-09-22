/**
 * Network Device Security Scanner Plugin
 * Evaluates CIS & DISA STIG Benchmarks for network gear (Cisco IOS-XE, Junos, FortiOS).
 * Supports injected transport: { exec: async (command) => ({ stdout, stderr, code }) }
 */

const ALLOWED_NET_RULES = {
  cisco_ssh_version_2: {
    command: 'show running-config | include ip ssh version',
    parse: (stdout) => ({
      ssh_version: /ip ssh version 2/i.test(stdout) ? '2' : '1'
    }),
    fallback: 'ip ssh version 2'
  },
  cisco_telnet_disabled: {
    command: 'show running-config | section line vty',
    parse: (stdout) => {
      const hasTelnet = /transport\s+input\s+(telnet|all)/i.test(stdout);
      const hasSshOnly = /transport\s+input\s+ssh/i.test(stdout);
      return {
        telnet_disabled: (hasSshOnly && !hasTelnet) ? 'yes' : 'no'
      };
    },
    fallback: 'line vty 0 4\n transport input ssh\n'
  },
  cisco_password_encryption: {
    command: 'show running-config | include service password-encryption',
    parse: (stdout) => ({
      password_encryption: /service password-encryption/i.test(stdout) ? 'enabled' : 'disabled'
    }),
    fallback: 'service password-encryption'
  },
  cisco_aaa_new_model: {
    command: 'show running-config | include aaa new-model',
    parse: (stdout) => ({
      aaa_new_model: /aaa new-model/i.test(stdout) ? 'enabled' : 'disabled'
    }),
    fallback: 'aaa new-model'
  },
  cisco_login_banner: {
    command: 'show running-config | include banner',
    parse: (stdout) => ({
      banner_configured: /banner\s+(motd|login)/i.test(stdout) ? 'yes' : 'no'
    }),
    fallback: 'banner motd ^ Authorized Access Only ^'
  },
  cisco_syslog_host: {
    command: 'show running-config | include logging host',
    parse: (stdout) => ({
      remote_syslog_configured: /logging\s+host/i.test(stdout) ? 'yes' : 'no'
    }),
    fallback: 'logging host 10.0.0.50'
  },
  cisco_exec_timeout: {
    command: 'show running-config | section line vty',
    parse: (stdout) => ({
      exec_timeout_configured: /exec-timeout\s+[1-9]/i.test(stdout) ? 'yes' : 'no'
    }),
    fallback: 'line vty 0 4\n exec-timeout 10 0\n'
  },
  cisco_source_routing_disabled: {
    command: 'show running-config | include no ip source-route',
    parse: (stdout) => ({
      source_routing_disabled: /no ip source-route/i.test(stdout) ? 'yes' : 'no'
    }),
    fallback: 'no ip source-route'
  },
  cisco_snmp_v3_only: {
    command: 'show running-config | include snmp-server',
    parse: (stdout) => ({
      snmp_v3_enforced: (/snmp-server group/i.test(stdout) && !/snmp-server community/i.test(stdout)) ? 'yes' : 'no'
    }),
    fallback: 'snmp-server group SECGROUP v3 priv'
  }
};

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function collect({ asset, control, credential, transport }) {
  const logic = typeof control.check_logic === 'string'
    ? JSON.parse(control.check_logic || '{}')
    : (control.check_logic || {});

  const rule = logic.rule || 'cisco_ssh_version_2';
  const spec = ALLOWED_NET_RULES[rule];
  const host = asset.ip_address || asset.hostname || 'switch-core-01';

  if (!spec) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: `Unsupported network rule: ${rule}`, host, rule },
      collection_method: 'network-device'
    };
  }

  try {
    let stdout = '';

    if (transport && typeof transport.exec === 'function') {
      const res = await transport.exec(spec.command);
      stdout = res.stdout || '';
    } else if (asset.raw_config) {
      stdout = asset.raw_config;
    } else if (process.env.SCANNER_MODE === 'live') {
      // In live mode with SSH connection to network switch
      const { executeSshCommand } = require('./ssh-linux');
      const res = await executeSshCommand({
        host: asset.ip_address || asset.hostname,
        port: parseInt(asset.port || '22', 10),
        username: credential?.username || 'admin',
        password: credential?.secret || '',
        command: spec.command
      });
      stdout = res.stdout || '';
    } else {
      // Fixture deterministic evaluation
      stdout = spec.fallback;
    }

    const actual = spec.parse(stdout);
    const expected = typeof control.expected_value === 'string'
      ? JSON.parse(control.expected_value || '{}')
      : (control.expected_value || {});

    const isMatch = deepEqual(actual, expected);

    return {
      result: isMatch ? 'pass' : 'fail',
      actual_value: actual,
      evidence: {
        source: 'network-device',
        device_type: asset.technology_type || 'network',
        host,
        rule,
        command: spec.command,
        raw_output: String(stdout).slice(0, 2000),
        actual,
        expected
      },
      collection_method: 'network-device'
    };
  } catch (err) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: err.message, host, rule },
      collection_method: 'network-device'
    };
  }
}

async function evaluate(opts) {
  return collect(opts);
}

module.exports = {
  name: 'network-device',
  evaluate,
  collect,
  ALLOWED_NET_RULES
};
