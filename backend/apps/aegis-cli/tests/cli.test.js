import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { colors } from '../src/ui/colors.js';
import { pad, stringWidth, renderTable } from '../src/ui/table.js';
import { formatSystemConfig } from '../src/ui/formatter.js';
import { GatewayClient } from '../src/client/gatewayClient.js';
import { VaultResolver } from '../src/transport/vaultResolver.js';
import { SshSession } from '../src/transport/sshSession.js';
import { ScmWorkbench } from '../src/workbench/scmWorkbench.js';
import { 
  validateCommand, 
  validateCredentials, 
  RIGHTS_DENIED_CATEGORIES, 
  RIGHTS_DENIED_POLICY,
  formatRightsDeniedBanner 
} from '../src/security/rightsPolicy.js';

describe('AEGIS SCM CLI — Unit & Integration Test Suite', () => {

  test('UI Colors formats strings without throwing', () => {
    const boldStr = colors.bold('test');
    assert.ok(typeof boldStr === 'string');
    assert.ok(boldStr.length >= 4);

    const bannerStr = colors.banner('AEGIS SCM');
    assert.ok(typeof bannerStr === 'string');
  });

  test('Table utilities accurately pad and format rows', () => {
    const padded = pad('host1', 10, 'left');
    assert.equal(padded.length, 10);
    assert.equal(stringWidth(padded), 10);

    const cols = [
      { header: 'HOST', key: 'host', minWidth: 10 },
      { header: 'IP', key: 'ip', minWidth: 15 }
    ];
    const rows = [
      { host: 'node-01', ip: '10.0.0.1' },
      { host: 'node-02', ip: '10.0.0.2' }
    ];

    const tableStr = renderTable(cols, rows);
    assert.ok(tableStr.includes('HOST'));
    assert.ok(tableStr.includes('node-01'));
    assert.ok(tableStr.includes('10.0.0.2'));
  });

  test('formatSystemConfig renders complete security snapshot card', () => {
    const mockAsset = {
      id: '00000000-0000-0000-0000-000000000001',
      hostname: 'test-lab-linux',
      ipAddress: '127.0.0.1',
      port: 2222,
      osType: 'linux',
      environment: 'lab',
      criticality: 'tier_2',
      credentialRef: 'vault://linux/lab/test'
    };

    const card = formatSystemConfig(mockAsset, { complianceScore: 92.5 });
    assert.ok(card.includes('test-lab-linux'));
    assert.ok(card.includes('127.0.0.1:2222'));
    assert.ok(card.includes('92.5%'));
    assert.ok(card.includes('vault://linux/lab/test'));
    assert.ok(card.includes('CIS-LNX-SSH-01'));
  });

  test('GatewayClient returns fallback demo fleet when offline', async () => {
    const client = new GatewayClient('http://127.0.0.1:59998'); // offline port
    const assets = await client.getAssets();
    assert.ok(Array.isArray(assets));
    assert.ok(assets.length >= 3);
    assert.ok(assets.some(a => a.hostname === 'aegis-lab-linux'));
  });

  test('VaultResolver resolves secret and guarantees memory zeroing', async () => {
    let capturedCreds = null;
    await VaultResolver.withEphemeralCredentials('vault://linux/prod/audit', async (creds) => {
      capturedCreds = creds;
      assert.ok(creds.username !== null);
      assert.equal(creds.vaultPath, 'linux/prod/audit');
    });

    // Verify memory erasure protocol
    assert.equal(capturedCreds.username, null);
    assert.equal(capturedCreds.privateKey, null);
    assert.equal(capturedCreds.vaultPath, null);
  });

  test('VaultResolver rejects invalid plaintext or non-vault URI', async () => {
    let err = null;
    try {
      await VaultResolver.resolveSecret('plaintext-password');
    } catch (e) {
      err = e;
    }
    assert.ok(err, 'Expected invalid vault URI to throw');
    assert.equal(err.status, 400);
  });

  test('VaultResolver rejects direct root credentials with 403', async () => {
    let err = null;
    try {
      await VaultResolver.resolveSecret('vault://linux/lab/root-key', 'corr-test', { username: 'root' });
    } catch (e) {
      err = e;
    }
    assert.ok(err, 'Expected root login to be rejected');
    assert.equal(err.status, 403);
  });

  test('SshSession initializes simulation mode when credentials lack private key', async () => {
    const mockAsset = { hostname: 'aegis-lab-linux', ipAddress: '127.0.0.1', port: 2222 };
    const session = new SshSession(mockAsset, {});

    await session.connect();
    assert.equal(session.isConnected, true);
    assert.equal(session.isSimulation, true);

    const res = await session.exec('grep "^PermitRootLogin" /etc/ssh/sshd_config');
    assert.ok(res.stdout.includes('PermitRootLogin'));
    assert.equal(res.exitCode, 0);

    await session.disconnect();
    assert.equal(session.isConnected, false);
  });

  test('SshSession strictly rejects connection if username is root', async () => {
    const mockAsset = { hostname: 'aegis-lab-linux', ipAddress: '127.0.0.1', port: 2222 };
    const session = new SshSession(mockAsset, { username: 'root' });

    let err = null;
    try {
      await session.connect();
    } catch (e) {
      err = e;
    }
    assert.ok(err, 'Expected root ssh connection to throw');
    assert.ok(err.message.includes('ACCESS DENIED'));
  });

  // --------------------------------------------------------------------------
  // SCM Rights Denied Security Policy Tests (4 Core Invariants)
  // --------------------------------------------------------------------------

  describe('SCM Rights Denied Security Guardrails', () => {

    test('Denied Right 1: Writing to files is strictly blocked', () => {
      const forbiddenWriteCommands = [
        'echo "nameserver 1.1.1.1" > /etc/resolv.conf',
        'cat payload.txt >> /etc/hosts',
        'touch /tmp/malicious_file',
        'truncate -s 0 /var/log/audit.log',
        'cp /etc/shadow /tmp/shadow_bak',
        'mv /tmp/hosts /etc/hosts',
        'nano /etc/ssh/sshd_config',
        'vi /etc/passwd',
        'vim /etc/sudoers',
        'cat /var/log/syslog | tee /tmp/copy.log',
        'sed -i "s/no/yes/" /etc/ssh/sshd_config',
        'whoami && touch /tmp/hacked'
      ];

      for (const cmd of forbiddenWriteCommands) {
        const { allowed, violation } = validateCommand(cmd);
        assert.equal(allowed, false, `Expected '${cmd}' to be blocked`);
        assert.equal(violation.category, RIGHTS_DENIED_CATEGORIES.FILE_WRITE);
      }
    });

    test('Denied Right 2: Modifying permissions is strictly blocked', () => {
      const forbiddenPermissionCommands = [
        'chmod 777 /etc/shadow',
        'chmod -R u+rwx /home/user',
        'chown root:root /tmp/priv',
        'chgrp admin /etc/security',
        'setfacl -m u:attacker:rwx /var/log',
        'chattr +i /etc/passwd',
        'attrib +r C:\\test.txt',
        'icacls C:\\Windows /grant Everyone:F'
      ];

      for (const cmd of forbiddenPermissionCommands) {
        const { allowed, violation } = validateCommand(cmd);
        assert.equal(allowed, false, `Expected '${cmd}' to be blocked`);
        assert.equal(violation.category, RIGHTS_DENIED_CATEGORIES.PERMISSION_MODIFY);
      }
    });

    test('Denied Right 3: Deleting files is strictly blocked', () => {
      const forbiddenDeleteCommands = [
        'rm /etc/ssh/sshd_config',
        'rm -rf /var/log/*',
        'rmdir /var/cache/app',
        'unlink /etc/alternatives/default',
        'shred -u /var/log/auth.log',
        'wipe /tmp/file',
        'del C:\\Windows\\System32\\test.log',
        'ls -la && rm -f /tmp/evidence.txt'
      ];

      for (const cmd of forbiddenDeleteCommands) {
        const { allowed, violation } = validateCommand(cmd);
        assert.equal(allowed, false, `Expected '${cmd}' to be blocked`);
        assert.equal(violation.category, RIGHTS_DENIED_CATEGORIES.FILE_DELETE);
      }
    });

    test('Denied Right 4: Direct root SSH login and escalation is strictly blocked', () => {
      const forbiddenRootCommands = [
        'sudo su',
        'su -',
        'su root',
        'su',
        'sudo -i',
        'sudo -s',
        'sudo bash',
        'sudo sh',
        'sudo /bin/bash',
        'sudo -u root whoami',
        'doas su'
      ];

      for (const cmd of forbiddenRootCommands) {
        const { allowed, violation } = validateCommand(cmd);
        assert.equal(allowed, false, `Expected '${cmd}' to be blocked`);
        assert.equal(violation.category, RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION);
      }

      // Credential validation check
      let rootErr1 = null;
      try {
        validateCredentials({ username: 'root' });
      } catch (e) {
        rootErr1 = e;
      }
      assert.ok(rootErr1);
      assert.equal(rootErr1.status, 403);

      let rootErr2 = null;
      try {
        validateCredentials({ user: 'ROOT' });
      } catch (e) {
        rootErr2 = e;
      }
      assert.ok(rootErr2);
      assert.equal(rootErr2.status, 403);

      assert.equal(validateCredentials({ username: 'aegis-audit' }), true);
    });

    test('Benign read-only inspection commands are permitted', () => {
      const allowedCommands = [
        'grep "^PermitRootLogin" /etc/ssh/sshd_config',
        'cat /etc/ssh/sshd_config',
        'sysctl fs.protected_symlinks',
        'ps aux | grep sshd',
        'ls -la /var/log',
        'whoami',
        'uname -a',
        'df -h',
        'uptime',
        'check CIS-LNX-SSH-01',
        'diff /etc/ssh/sshd_config',
        'history',
        'rights',
        'drift',
        'findings',
        'policies'
      ];

      for (const cmd of allowedCommands) {
        const { allowed, violation } = validateCommand(cmd);
        assert.equal(allowed, true, `Expected valid read-only command '${cmd}' to be allowed`);
        assert.equal(violation, null);
      }
    });

    test('formatRightsDeniedBanner produces formatted string containing all 4 rules', () => {
      const banner = formatRightsDeniedBanner();
      assert.ok(banner.includes('Writing to files'));
      assert.ok(banner.includes('Modifying permissions'));
      assert.ok(banner.includes('Deleting files'));
      assert.ok(banner.includes('Direct root SSH login'));
      assert.ok(banner.includes('❌'));
    });
  });

  // --------------------------------------------------------------------------
  // SCM Workbench & Microservices Inspection Integration Tests
  // --------------------------------------------------------------------------

  describe('SCM Workbench & Microservices Pipeline', () => {

    test('ScmWorkbench intercepts forbidden commands and records ACCESS_DENIED in history', async () => {
      const mockAsset = {
        id: '00000000-0000-0000-0000-000000000001',
        hostname: 'aegis-lab-linux',
        ipAddress: '127.0.0.1',
        port: 2222,
        credentialRef: 'vault://linux/lab/ssh'
      };

      const session = new SshSession(mockAsset, {});
      await session.connect();

      const workbench = new ScmWorkbench(mockAsset, session);

      // Attempt forbidden file write
      await workbench.handleCommand('echo test > /tmp/bad');
      // Attempt forbidden permission modification
      await workbench.handleCommand('chmod 777 /etc/passwd');
      // Attempt forbidden file deletion
      await workbench.handleCommand('rm -rf /var/log');
      // Attempt forbidden root escalation
      await workbench.handleCommand('sudo su');

      // Verify all 4 were intercepted and logged as ACCESS_DENIED
      assert.equal(workbench.commandHistory.length, 4);
      for (const item of workbench.commandHistory) {
        assert.equal(item.status, 'ACCESS_DENIED');
        assert.ok(item.violationCategory);
      }

      await session.disconnect();
    });

    test('GatewayClient integrates microservices assessment, drift, findings, and policies', async () => {
      const client = new GatewayClient('http://127.0.0.1:59998'); // offline / standalone fallback port

      // Policy service integration
      const policies = await client.getPolicies();
      assert.ok(Array.isArray(policies));
      assert.ok(policies.length >= 2);
      assert.ok(policies.some(p => p.platform === 'linux'));

      // Assessment service trigger
      const scanRes = await client.triggerAssessmentScan({
        assetId: '00000000-0000-0000-0000-000000000001',
        policyId: policies[0].id
      });
      assert.equal(scanRes.success, true);
      assert.ok(scanRes.scanJob.id);
      assert.equal(scanRes.scanJob.status, 'QUEUED');

      // Finding service drift & findings integration
      const drift = await client.getDrift('00000000-0000-0000-0000-000000000001');
      assert.ok(drift.complianceScore > 0);
      assert.ok(Array.isArray(drift.drifts));

      const findings = await client.getFindings('00000000-0000-0000-0000-000000000001');
      assert.ok(Array.isArray(findings));
      assert.ok(findings.length >= 2);

      // Audit service event emission
      const auditRes = await client.emitAuditEvent({
        eventType: 'SCM_ACCESS_DENIED_VIOLATION',
        targetAssetId: '00000000-0000-0000-0000-000000000001',
        details: { command: 'rm -rf /', category: 'FILE_DELETE' }
      });
      assert.ok(auditRes);
    });

    test('ScmWorkbench runs full microservices inspection pipeline', async () => {
      const mockAsset = {
        id: '00000000-0000-0000-0000-000000000001',
        hostname: 'aegis-lab-linux',
        ipAddress: '127.0.0.1',
        port: 2222,
        credentialRef: 'vault://linux/lab/ssh'
      };

      const session = new SshSession(mockAsset, {});
      await session.connect();

      const workbench = new ScmWorkbench(mockAsset, session);

      // Test 'rights' command
      const resRights = await workbench.handleCommand('rights');
      assert.equal(resRights, true);

      // Test 'drift' command
      const resDrift = await workbench.handleCommand('drift');
      assert.equal(resDrift, true);

      // Test 'findings' command
      const resFindings = await workbench.handleCommand('findings');
      assert.equal(resFindings, true);

      // Test 'policies' command
      const resPolicies = await workbench.handleCommand('policies');
      assert.equal(resPolicies, true);

      // Test 'scan' microservices inspection command
      const resScan = await workbench.handleCommand('scan');
      assert.equal(resScan, true);

      await session.disconnect();
    });
  });

  // --------------------------------------------------------------------------
  // Phase 1c: Privileged Root Access & JIT Elevation Workflow Tests
  // --------------------------------------------------------------------------

  describe('Phase 1c: Privileged Root Access & JIT Elevation Workflow', () => {

    test('VaultResolver requires justification for root escalation and zeroes memory', async () => {
      // 1. Missing justification must throw
      let missingErr = null;
      try {
        await VaultResolver.resolvePrivilegedRootSecret('vault://linux/lab/ssh-key', 'corr-test', {});
      } catch (err) {
        missingErr = err;
      }
      assert.ok(missingErr);
      assert.equal(missingErr.status, 400);

      // 2. Valid justification resolves root credentials
      let capturedCreds = null;
      await VaultResolver.withEphemeralRootCredentials(
        'vault://linux/lab/ssh-key',
        { justification: 'Emergency security audit of shadow hashes' },
        async (creds) => {
          capturedCreds = creds;
          assert.equal(creds.username, 'root');
          assert.equal(creds.isAuthorizedElevated, true);
          assert.ok(creds.elevationId.startsWith('elev-'));
          assert.equal(creds.vaultPath, 'linux/lab/ssh-key/root-elevation');
        }
      );

      // 3. Verify memory zeroing
      assert.equal(capturedCreds.username, null);
      assert.equal(capturedCreds.privateKey, null);
      assert.equal(capturedCreds.vaultPath, null);
      assert.equal(capturedCreds.justification, null);
    });

    test('GatewayClient requests root elevation and records privilege dropped events', async () => {
      const client = new GatewayClient('http://127.0.0.1:59998');

      // Request elevation
      const res = await client.requestRootElevation({
        assetId: '00000000-0000-0000-0000-000000000001',
        justification: 'Audit PAM shadow configuration'
      });
      assert.equal(res.authorized, true);
      assert.equal(res.grantedRole, 'ROOT_ELEVATED');
      assert.ok(res.elevationId.startsWith('elev-'));

      // Drop privilege attestation
      const dropRes = await client.recordPrivilegeDropped({
        assetId: '00000000-0000-0000-0000-000000000001',
        elevationId: res.elevationId,
        sessionId: 'sess-test-123'
      });
      assert.ok(dropRes);
    });

    test('RightsPolicy enforces zero-mutation even during active root elevation', () => {
      // 1. Authorized root credentials accepted by validateCredentials
      assert.equal(validateCredentials({ username: 'root', isAuthorizedElevated: true }), true);

      // 2. Unmanaged root credentials rejected
      assert.throws(() => validateCredentials({ username: 'root' }), /Direct root SSH login is strictly prohibited/i);

      // 3. In unprivileged mode, escalation is blocked
      const unprivilegedEscalation = validateCommand('sudo su', { isElevated: false });
      assert.equal(unprivilegedEscalation.allowed, false);
      assert.equal(unprivilegedEscalation.violation.category, RIGHTS_DENIED_CATEGORIES.ROOT_ESCALATION);

      // 4. In elevated mode, escalation checks are bypassed
      const elevatedEscalation = validateCommand('su -', { isElevated: true });
      assert.equal(elevatedEscalation.allowed, true);

      // 5. Zero-mutation rules remain strictly active during root elevation
      const writeUnderRoot = validateCommand('echo "nameserver 8.8.8.8" > /etc/resolv.conf', { isElevated: true });
      assert.equal(writeUnderRoot.allowed, false);
      assert.equal(writeUnderRoot.violation.category, RIGHTS_DENIED_CATEGORIES.FILE_WRITE);

      const deleteUnderRoot = validateCommand('rm -rf /var/log/audit/*', { isElevated: true });
      assert.equal(deleteUnderRoot.allowed, false);
      assert.equal(deleteUnderRoot.violation.category, RIGHTS_DENIED_CATEGORIES.FILE_DELETE);

      const chmodUnderRoot = validateCommand('chmod 777 /etc/shadow', { isElevated: true });
      assert.equal(chmodUnderRoot.allowed, false);
      assert.equal(chmodUnderRoot.violation.category, RIGHTS_DENIED_CATEGORIES.PERMISSION_MODIFY);
    });

    test('SshSession unlocks privileged deep inspection files only when elevated', async () => {
      const mockAsset = { hostname: 'aegis-lab-linux', ipAddress: '127.0.0.1', port: 2222 };
      const session = new SshSession(mockAsset, {});
      await session.connect();

      // 1. Unprivileged attempt to read /etc/shadow fails
      const unprivilegedShadow = await session.exec('cat /etc/shadow');
      assert.equal(unprivilegedShadow.exitCode, 1);
      assert.ok(unprivilegedShadow.stderr.includes('Permission denied'));

      const unprivilegedWhoami = await session.exec('whoami');
      assert.equal(unprivilegedWhoami.stdout.trim(), 'aegis-audit');

      // 2. Elevate session
      session.elevate({ justification: 'Audit password hashes' });
      assert.equal(session.isElevated, true);

      // 3. Elevated attempt to read /etc/shadow succeeds
      const elevatedShadow = await session.exec('cat /etc/shadow');
      assert.equal(elevatedShadow.exitCode, 0);
      assert.ok(elevatedShadow.stdout.includes('root:$6$'));

      const elevatedWhoami = await session.exec('whoami');
      assert.equal(elevatedWhoami.stdout.trim(), 'root');

      const elevatedSudoers = await session.exec('cat /etc/sudoers');
      assert.equal(elevatedSudoers.exitCode, 0);
      assert.ok(elevatedSudoers.stdout.includes('/etc/sudoers'));

      // 4. Demote privilege
      session.dropPrivilege();
      assert.equal(session.isElevated, false);

      const demotedShadow = await session.exec('cat /etc/shadow');
      assert.equal(demotedShadow.exitCode, 1);
      assert.ok(demotedShadow.stderr.includes('Permission denied'));

      await session.disconnect();
    });

    test('ScmWorkbench executes complete Phase 1c elevate and drop workflow', async () => {
      const mockAsset = {
        id: '00000000-0000-0000-0000-000000000001',
        hostname: 'aegis-lab-linux',
        ipAddress: '127.0.0.1',
        port: 2222,
        credentialRef: 'vault://linux/lab/ssh'
      };

      const session = new SshSession(mockAsset, {});
      await session.connect();

      const workbench = new ScmWorkbench(mockAsset, session);
      assert.equal(workbench.isElevated, false);

      // Elevate with justification
      await workbench.handleCommand('elevate Incident INC-9041 audit PAM shadow files');
      assert.equal(workbench.isElevated, true);
      assert.ok(workbench.activeElevation);
      assert.equal(workbench.activeElevation.justification, 'Incident INC-9041 audit PAM shadow files');

      // Read privileged file
      await workbench.handleCommand('cat /etc/shadow');

      // Attempt forbidden write mutation during elevation: must still be blocked
      await workbench.handleCommand('echo hacked > /etc/issue');
      const lastCmd = workbench.commandHistory[workbench.commandHistory.length - 1];
      assert.equal(lastCmd.status, 'ACCESS_DENIED');
      assert.equal(lastCmd.violationCategory, RIGHTS_DENIED_CATEGORIES.FILE_WRITE);

      // Demote privileges
      await workbench.handleCommand('drop');
      assert.equal(workbench.isElevated, false);
      assert.equal(workbench.activeElevation, null);

      await session.disconnect();
    });

    test('GatewayClient probes microservices health and renders dashboard table', async () => {
      const client = new GatewayClient('http://127.0.0.1:59998');
      const health = await client.getMicroservicesHealth();
      assert.ok(health);
      assert.ok(typeof health.gatewayReady === 'boolean');
      assert.ok(Array.isArray(health.services));
      assert.ok(typeof health.overallStatus === 'string');
      assert.equal(typeof health.totalServices, 'number');

      const dashboard = client.formatHealthDashboard(health);
      assert.ok(typeof dashboard === 'string');
      assert.ok(dashboard.includes('AEGIS SCM MICROSERVICES HEALTH'));
      assert.ok(dashboard.includes('Asset Service'));
      assert.ok(dashboard.includes('Policy Service'));
      assert.ok(dashboard.includes('Job Orchestrator'));
      assert.ok(dashboard.includes('Finding & Drift Engine'));
      assert.ok(dashboard.includes('Tamper Audit Ledger'));
      assert.ok(dashboard.includes('Remediation Engine'));
    });

    test('GatewayClient trace logger records and outputs operational stages', () => {
      const client = new GatewayClient('http://127.0.0.1:59998');
      // Should execute cleanly without throwing
      client.trace('TEST_STAGE', 'Verifying trace output', { key: 'value', count: 1 });
    });

    test('GatewayClient remediation plan API methods handle offline fallback cleanly', async () => {
      const client = new GatewayClient('http://127.0.0.1:59998');
      const plans = await client.getRemediationPlans();
      assert.ok(Array.isArray(plans));
    });

    test('ScmWorkbench handles health and trace toggle commands', async () => {
      const mockAsset = {
        id: '00000000-0000-0000-0000-000000000001',
        hostname: 'aegis-lab-linux',
        ipAddress: '127.0.0.1',
        port: 2222,
        credentialRef: 'vault://linux/lab/ssh'
      };

      const session = new SshSession(mockAsset, {});
      await session.connect();
      const workbench = new ScmWorkbench(mockAsset, session);

      // Test 'health' / 'status' command
      const healthRes = await workbench.handleCommand('health');
      assert.equal(healthRes, true);

      // Test 'trace on' and 'trace off'
      const traceOnRes = await workbench.handleCommand('trace on');
      assert.equal(traceOnRes, true);

      const traceOffRes = await workbench.handleCommand('trace off');
      assert.equal(traceOffRes, true);

      await session.disconnect();
    });

    test('GatewayClient discovery and CMDB methods handle offline fallback cleanly', async () => {
      const client = new GatewayClient('http://127.0.0.1:59998');
      
      const cloudRes = await client.discoverCloud({ provider: 'aws' });
      assert.ok(cloudRes.discoveredCount >= 2);

      const k8sRes = await client.discoverK8s({ clusterName: 'test-cluster' });
      assert.ok(k8sRes.discoveredCount >= 3);

      const appRes = await client.registerAppliance({ hostname: 'fw01' });
      assert.equal(appRes.assetType, 'network_appliance');

      const pruneRes = await client.reconcileLifecycle({ maxAgeHours: 24, dryRun: true });
      assert.equal(pruneRes.dryRun, true);

      const cmdbRes = await client.syncCmdb({ system: 'servicenow', direction: 'import' });
      assert.equal(cmdbRes.status, 'COMPLETED');
      assert.equal(cmdbRes.checksum.length, 64);

      const history = await client.getCmdbSyncHistory();
      assert.ok(Array.isArray(history));
    });

    test('ScmWorkbench handles discover, cmdb, and prune interactive commands', async () => {
      const mockAsset = {
        id: '00000000-0000-0000-0000-000000000001',
        hostname: 'aegis-lab-linux',
        ipAddress: '127.0.0.1',
        port: 2222,
        credentialRef: 'vault://linux/lab/ssh'
      };

      const session = new SshSession(mockAsset, {});
      await session.connect();
      const workbench = new ScmWorkbench(mockAsset, session);

      // Test 'discover cloud' and 'discover k8s'
      const discCloud = await workbench.handleCommand('discover cloud aws');
      assert.equal(discCloud, true);

      const discK8s = await workbench.handleCommand('discover k8s');
      assert.equal(discK8s, true);

      // Test 'cmdb sync' and 'cmdb history'
      const cmdbSync = await workbench.handleCommand('cmdb sync servicenow');
      assert.equal(cmdbSync, true);

      const cmdbHist = await workbench.handleCommand('cmdb history');
      assert.equal(cmdbHist, true);

      // Test 'prune --dry-run'
      const pruneCmd = await workbench.handleCommand('prune 24 --dry-run');
      assert.equal(pruneCmd, true);

      await session.disconnect();
    });
  });
});

