/**
 * Live Linux SSH plugin — allowlisted commands over SSH2.
 * Inject `transport` for unit tests: { exec(command) => Promise<{stdout,stderr,code}> }
 */
const ALLOWED_RULES = {
  ssh_permit_root_login: {
    command: "grep -E '^PermitRootLogin' /etc/ssh/sshd_config | awk '{print $2}' | head -1",
    parse: (stdout) => ({ PermitRootLogin: String(stdout).trim().toLowerCase() || 'yes' })
  },
  ssh_password_authentication: {
    command: "grep -E '^PasswordAuthentication' /etc/ssh/sshd_config | awk '{print $2}' | head -1",
    parse: (stdout) => ({ PasswordAuthentication: String(stdout).trim().toLowerCase() || 'yes' })
  },
  password_max_days: {
    command: "grep -E '^PASS_MAX_DAYS' /etc/login.defs | awk '{print $2}' | head -1",
    parse: (stdout) => ({ PASS_MAX_DAYS: Number(String(stdout).trim()) || 99999 })
  },
  auditd_enabled: {
    command: "systemctl is-enabled auditd 2>/dev/null || echo disabled",
    parse: (stdout) => ({ auditd: String(stdout).trim().includes('enabled') ? 'enabled' : 'disabled' })
  },
  firewall_enabled: {
    command: "(systemctl is-active ufw 2>/dev/null || systemctl is-active firewalld 2>/dev/null || echo inactive)",
    parse: (stdout) => ({ firewall: String(stdout).trim() === 'active' ? 'enabled' : 'disabled' })
  }
};

function deepEqual(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

async function defaultSshExec({ host, port, username, secret, command, timeoutMs }) {
  let Client;
  try {
    Client = require('ssh2').Client;
  } catch {
    throw new Error('ssh2 package required for live SSH scanning');
  }
  return new Promise((resolve, reject) => {
    const conn = new Client();
    const timer = setTimeout(() => {
      conn.end();
      reject(new Error('ssh timeout'));
    }, timeoutMs || 15000);
    conn.on('ready', () => {
      conn.exec(command, (err, stream) => {
        if (err) {
          clearTimeout(timer);
          conn.end();
          reject(err);
          return;
        }
        let stdout = '';
        let stderr = '';
        stream.on('close', (code) => {
          clearTimeout(timer);
          conn.end();
          resolve({ stdout, stderr, code: code ?? 0 });
        }).on('data', (d) => { stdout += d.toString(); })
          .stderr.on('data', (d) => { stderr += d.toString(); });
      });
    }).on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    }).connect({
      host,
      port: port || 22,
      username,
      password: secret,
      readyTimeout: timeoutMs || 15000
    });
  });
}

async function connect({ asset, credential }) {
  const host = asset.ip_address || asset.fqdn || asset.hostname;
  const port = Number(asset.tags?.ssh_port) || 22;
  await defaultSshExec({
    host,
    port,
    username: credential.username,
    secret: credential.secret,
    command: 'echo ok',
    timeoutMs: Number(process.env.SCANNER_CONNECT_TIMEOUT_MS) || 15000
  });
  return { host, port };
}

async function disconnect() {
  return {};
}

async function collect({ asset, control, credential, transport }) {
  const logic = typeof control.check_logic === 'string'
    ? JSON.parse(control.check_logic)
    : (control.check_logic || {});
  const rule = logic.rule;
  const spec = ALLOWED_RULES[rule];
  if (!spec) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: `unsupported ssh-linux rule: ${rule}` },
      collection_method: 'ssh'
    };
  }
  if (!credential?.secret && !transport) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: 'missing credential for SSH' },
      collection_method: 'ssh'
    };
  }
  const host = asset.ip_address || asset.fqdn || asset.hostname;
  const exec = transport?.exec
    || ((command) => defaultSshExec({
      host,
      port: Number(asset.tags?.ssh_port) || 22,
      username: credential.username,
      secret: credential.secret,
      command
    }));

  try {
    const { stdout, stderr, code } = await exec(spec.command);
    const actual = spec.parse(stdout);
    const expected = typeof control.expected_value === 'string'
      ? JSON.parse(control.expected_value)
      : (control.expected_value || {});
    return {
      result: deepEqual(actual, expected) ? 'pass' : 'fail',
      actual_value: actual,
      evidence: {
        source: 'ssh-linux',
        host,
        rule,
        command: spec.command,
        stdout: String(stdout).slice(0, 2000),
        stderr: String(stderr).slice(0, 500),
        exit_code: code,
        actual,
        expected
      },
      collection_method: 'ssh'
    };
  } catch (err) {
    return {
      result: 'error',
      actual_value: null,
      evidence: { error: err.message, host, rule },
      collection_method: 'ssh'
    };
  }
}

async function evaluate(opts) {
  return collect(opts);
}

module.exports = {
  name: 'ssh-linux',
  evaluate,
  collect,
  connect,
  disconnect,
  ALLOWED_RULES
};
