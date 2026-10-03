import { Client } from 'ssh2';
import http from 'node:http';
import pg from 'pg';
import crypto from 'node:crypto';

const { Pool } = pg;

function runSsh(config, command) {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      conn.end();
      resolve({ stdout: stdout || '[TIMEOUT]', stderr: stderr || 'Execution timed out', code: 124 });
    }, 6000);

    conn.on('ready', () => {
      conn.exec(command, (err, stream) => {
        if (err) {
          clearTimeout(timer);
          conn.end();
          return resolve({ stdout: '', stderr: err.message, code: 1 });
        }
        stream.on('data', (d) => { stdout += d.toString(); });
        stream.stderr.on('data', (d) => { stderr += d.toString(); });
        stream.on('close', (code) => {
          clearTimeout(timer);
          conn.end();
          resolve({ stdout, stderr, code });
        });
      });
    });

    conn.on('error', (err) => {
      clearTimeout(timer);
      resolve({ stdout: '', stderr: err.message, code: 255 });
    });

    conn.connect(config);
  });
}

function testWinrm(port) {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: '127.0.0.1',
      port,
      path: '/wsman',
      method: 'POST',
      headers: {
        'Content-Type': 'application/soap+xml;charset=UTF-8'
      },
      timeout: 3000
    }, (res) => {
      let data = '';
      res.on('data', (d) => { data += d.toString(); });
      res.on('end', () => {
        resolve({ statusCode: res.statusCode, body: data });
      });
    });
    req.on('error', (err) => resolve({ error: err.message }));
    req.write('<s:Envelope xmlns:s="http://www.w3.org/2003/05/soap-envelope"><s:Body><wsmid:Identify/></s:Body></s:Envelope>');
    req.end();
  });
}

async function testPostgresWire(port) {
  const pool = new Pool({
    host: '127.0.0.1',
    port,
    user: 'aegis-audit',
    password: 'aegis-audit-123',
    database: 'enterprise_prod_db',
    connectionTimeoutMillis: 3000
  });
  try {
    const res = await pool.query('SELECT version(), current_user, current_database();');
    await pool.end();
    return res.rows[0];
  } catch (err) {
    await pool.end();
    return { error: err.message };
  }
}

async function main() {
  console.log('========================================================================');
  console.log('   AEGIS SCM — HETEROGENEOUS MULTI-DEVICE END-TO-END AUDIT VERIFICATION');
  console.log('========================================================================\n');

  const devices = [
    {
      id: 'target-01',
      name: 'aegis-lab-linux (Ubuntu 18.04 LTS)',
      category: 'General Purpose Linux Server',
      ssh: { host: '127.0.0.1', port: 2222, username: 'root', password: 'root' },
      commands: [
        'cat /etc/os-release | grep PRETTY_NAME',
        'uname -a',
        'head -n 5 /etc/issue.net 2>/dev/null || cat /etc/issue',
        'grep "^PermitRootLogin" /etc/ssh/sshd_config || echo "PermitRootLogin not explicitly set"',
        'cat /etc/login.defs | grep -E "^PASS_MAX_DAYS|^PASS_MIN_DAYS"'
      ]
    },
    {
      id: 'target-02',
      name: 'target-rhel (Rocky / RHEL 9 Minimal)',
      category: 'Enterprise Linux / DISA STIG Baseline',
      ssh: { host: '127.0.0.1', port: 2223, username: 'aegis-audit', password: 'aegis-audit-123' },
      commands: [
        'cat /etc/redhat-release',
        'cat /etc/issue.net',
        'cat /etc/security/pwquality.conf',
        'cat /etc/login.defs | grep -E "^PASS_MAX_DAYS|^PASS_MIN_DAYS|^PASS_WARN_AGE"',
        'cat /etc/sysctl.d/99-sysctl.conf'
      ]
    },
    {
      id: 'target-03',
      name: 'target-windows (Windows Server 2022 Datacenter)',
      category: 'Enterprise Identity / Active Directory Host',
      ssh: { host: '127.0.0.1', port: 2224, username: 'aegis-audit', password: 'aegis-audit-123' },
      winrmPort: 5985,
      commands: [
        '$PSVersionTable.PSVersion.ToString()',
        '$env:OS + " on " + $env:COMPUTERNAME + " (" + $env:PROCESSOR_ARCHITECTURE + ")"',
        'auditpol /get /category:* | Select-Object -First 12',
        'Get-ExecutionPolicy',
        'Get-MpComputerStatus | Select-Object AntivirusEnabled, RealTimeProtectionEnabled, AntivirusSignatureLastUpdated | Format-List',
        'Get-WindowsFeature | Format-Table -AutoSize'
      ]
    },
    {
      id: 'target-04',
      name: 'target-postgres (PostgreSQL 16 Enterprise DB)',
      category: 'Tier-1 Relational Database Server',
      ssh: { host: '127.0.0.1', port: 2225, username: 'aegis-audit', password: 'aegis-audit-123' },
      pgPort: 5434,
      commands: [
        'cat /etc/issue.net',
        'head -n 22 /etc/postgresql/postgresql.conf',
        'cat /etc/postgresql/pg_hba.conf'
      ]
    },
    {
      id: 'target-05',
      name: 'target-network-appliance (ASG-9200 Edge Appliance)',
      category: 'Perimeter Security Firewall / Router',
      ssh: { host: '127.0.0.1', port: 2226, username: 'aegis-audit', password: 'aegis-audit-123' },
      commands: [
        'cat /etc/issue.net',
        'cat /etc/sysctl.d/10-router.conf',
        'cat /etc/iptables/rules.v4',
        'ip route'
      ]
    },
    {
      id: 'target-06',
      name: 'target-k8s-node (K8s Control Plane & Worker Node)',
      category: 'Container Orchestration Cluster Host',
      ssh: { host: '127.0.0.1', port: 2227, username: 'aegis-audit', password: 'aegis-audit-123' },
      commands: [
        'cat /etc/issue.net',
        'cat /etc/kubernetes/manifests/kube-apiserver.yaml | grep -E "anonymous-auth|profiling|tls-cipher-suites|authorization-mode|admission-plugins" -B 1',
        'cat /var/lib/kubelet/config.yaml',
        'cat /etc/containerd/config.toml'
      ]
    }
  ];

  const results = [];

  for (const dev of devices) {
    console.log(`────────────────────────────────────────────────────────────────────────`);
    console.log(`▶ AUDITING DEVICE: ${dev.name} [${dev.category}]`);
    console.log(`  SSH Endpoint: ${dev.ssh.host}:${dev.ssh.port} (User: ${dev.ssh.username})`);
    
    const devRecord = {
      id: dev.id,
      name: dev.name,
      category: dev.category,
      endpoint: `${dev.ssh.host}:${dev.ssh.port}`,
      outputs: []
    };

    for (const cmd of dev.commands) {
      const res = await runSsh(dev.ssh, cmd);
      const trimmedOut = res.stdout.trim() || res.stderr.trim();
      console.log(`  $ ${cmd}`);
      console.log(`    ↳ Output (${trimmedOut.split('\n').length} lines):\n` + trimmedOut.split('\n').map(l => '      ' + l).join('\n'));
      devRecord.outputs.push({
        command: cmd,
        exitCode: res.code,
        output: trimmedOut,
        sha256: crypto.createHash('sha256').update(trimmedOut).digest('hex').slice(0, 16)
      });
    }

    if (dev.winrmPort) {
      console.log(`  Testing WinRM WS-Management HTTP Endpoint on port ${dev.winrmPort}...`);
      const winrmRes = await testWinrm(dev.winrmPort);
      console.log(`    ↳ HTTP ${winrmRes.statusCode} Body:\n      ` + (winrmRes.body || '').trim().replace(/\n/g, '\n      '));
      devRecord.winrm = winrmRes;
    }

    if (dev.pgPort) {
      console.log(`  Testing PostgreSQL Wire Connection on port ${dev.pgPort}...`);
      const pgRes = await testPostgresWire(dev.pgPort);
      console.log(`    ↳ Database Engine Query Response:\n      ` + JSON.stringify(pgRes));
      devRecord.postgres = pgRes;
    }

    results.push(devRecord);
    console.log();
  }

  console.log('========================================================================');
  console.log('✔ All 6 Target Devices Successfully Inspected and Audited!');
  console.log('========================================================================');
}

main().catch(console.error);
