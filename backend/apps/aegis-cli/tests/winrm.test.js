import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { WinrmSession } from '../src/transport/winrmSession.js';
import { VaultResolver } from '../src/transport/vaultResolver.js';
import { ScmWorkbench } from '../src/workbench/scmWorkbench.js';

describe('Domain 2.17: WinRM / WS-Management Protocol Adapter', () => {
  const mockWindowsAsset = {
    id: 'win-asset-001',
    hostname: 'aegis-win-server',
    ipAddress: 'fixture',
    port: 5985,
    osType: 'windows',
    credentialRef: 'vault://windows/staging/winrm'
  };

  test('direct Administrator WinRM login is denied without authorized JIT elevation', async () => {
    const unprivilegedAdminCreds = {
      username: 'Administrator',
      password: 'SomePassword123!',
      isAuthorizedElevated: false
    };
    const session = new WinrmSession(mockWindowsAsset, unprivilegedAdminCreds);
    await assert.rejects(
      async () => session.connect(),
      /Direct Administrator login is strictly prohibited/
    );
  });

  test('connects successfully in simulation mode when offline or mock', async () => {
    const creds = {
      username: 'AegisAudit',
      password: 'SecureAuditPassword123!',
      domain: 'WORKGROUP',
      isAuthorizedElevated: false
    };
    const session = new WinrmSession(mockWindowsAsset, creds);
    await session.connect();
    assert.equal(session.isConnected, true);
    assert.equal(session.platform, 'windows');
    assert.equal(session.isSimulation, true);
    await session.disconnect();
  });

  test('executes safe PowerShell inspection commands with high fidelity outputs', async () => {
    const creds = {
      username: 'AegisAudit',
      password: 'SecureAuditPassword123!',
      domain: 'WORKGROUP'
    };
    const session = new WinrmSession(mockWindowsAsset, creds);
    await session.connect();

    // whoami returns unprivileged domain user
    const whoami = await session.exec('whoami');
    assert.equal(whoami.exitCode, 0);
    assert.ok(whoami.stdout.includes('WORKGROUP\\AegisAudit'));

    // hostname
    const hostRes = await session.exec('hostname');
    assert.equal(hostRes.exitCode, 0);
    assert.ok(hostRes.stdout.includes('aegis-win-server'));

    // Get-ExecutionPolicy
    const execPolicy = await session.exec('Get-ExecutionPolicy');
    assert.equal(execPolicy.exitCode, 0);
    assert.ok(execPolicy.stdout.includes('Restricted'));

    // Get-Service
    const svc = await session.exec('Get-Service');
    assert.equal(svc.exitCode, 0);
    assert.ok(svc.stdout.includes('WinRM'));
    assert.ok(svc.stdout.includes('Running'));

    await session.disconnect();
  });

  test('blocks unprivileged access to restricted Windows SAM and security hive', async () => {
    const creds = {
      username: 'AegisAudit',
      password: 'SecureAuditPassword123!',
      domain: 'WORKGROUP'
    };
    const session = new WinrmSession(mockWindowsAsset, creds);
    await session.connect();

    const samCheck = await session.exec('Get-Acl "C:\\Windows\\System32\\config\\SAM"');
    assert.equal(samCheck.exitCode, 1);
    assert.ok(samCheck.stderr.includes('Access to the path') && samCheck.stderr.includes('denied'));

    const privCheck = await session.exec('whoami /priv');
    assert.equal(privCheck.exitCode, 1);
    assert.ok(privCheck.stderr.includes('Access is denied'));

    await session.disconnect();
  });

  test('elevate() transitions to privileged Administrator mode unlocking privileged inspection', async () => {
    const creds = {
      username: 'AegisAudit',
      password: 'SecureAuditPassword123!',
      domain: 'WORKGROUP'
    };
    const session = new WinrmSession(mockWindowsAsset, creds);
    await session.connect();

    session.elevate({
      justification: 'CIS Benchmark Windows Security Hive Inspection',
      elevationId: 'elev-win-123'
    });
    assert.equal(session.isElevated, true);

    // Elevated whoami returns SYSTEM
    const whoamiElevated = await session.exec('whoami');
    assert.equal(whoamiElevated.exitCode, 0);
    assert.ok(whoamiElevated.stdout.includes('NT AUTHORITY\\SYSTEM'));

    // Elevated whoami /priv succeeds
    const privElevated = await session.exec('whoami /priv');
    assert.equal(privElevated.exitCode, 0);
    assert.ok(privElevated.stdout.includes('SeDebugPrivilege'));

    // Elevated SAM access succeeds
    const samElevated = await session.exec('Get-Acl "C:\\Windows\\System32\\config\\SAM"');
    assert.equal(samElevated.exitCode, 0);
    assert.ok(samElevated.stdout.includes('NT AUTHORITY\\SYSTEM Allow  FullControl'));

    // dropPrivilege() returns to unprivileged
    session.dropPrivilege();
    assert.equal(session.isElevated, false);

    await session.disconnect();
  });

  test('exec() enforces zero-mutation perimeter blocking destructive cmdlets', async () => {
    const creds = {
      username: 'AegisAudit',
      password: 'SecureAuditPassword123!',
      domain: 'WORKGROUP'
    };
    const session = new WinrmSession(mockWindowsAsset, creds);
    await session.connect();

    const blockedWrite = await session.exec('Get-Process | Out-File C:\\evil.txt');
    assert.equal(blockedWrite.exitCode, 1);
    assert.ok(blockedWrite.stderr.includes('SCM PERIMETER VIOLATION'));

    const blockedDelete = await session.exec('Remove-Item C:\\test.txt');
    assert.equal(blockedDelete.exitCode, 1);
    assert.ok(blockedDelete.stderr.includes('SCM PERIMETER VIOLATION'));

    await session.disconnect();
  });

  test('disconnect zeroes credential secrets in memory (Rule 5)', async () => {
    const creds = {
      username: 'AegisAudit',
      password: 'SuperSecretPassword123!'
    };
    const session = new WinrmSession(mockWindowsAsset, creds);
    await session.connect();
    await session.disconnect();
    assert.equal(session.isConnected, false);
    assert.equal(creds.password, null);
    assert.equal(creds.username, null);
  });

  test('VaultResolver resolves windows credentials and zeroes memory upon completion', async () => {
    let capturedCreds = null;
    const res = await VaultResolver.withEphemeralCredentials('vault://windows/staging/winrm', async (creds) => {
      capturedCreds = creds;
      assert.equal(creds.username, 'AegisAudit');
      assert.ok(creds.password);
      assert.equal(creds.platform, 'windows');
      assert.equal(creds.port, 5985);
      return 'done';
    });

    assert.equal(res, 'done');
    // Rule 5: Memory erased
    assert.equal(capturedCreds.password, null);
    assert.equal(capturedCreds.username, null);
  });

  test('ScmWorkbench renders PowerShell prompt for Windows assets', async () => {
    const creds = {
      username: 'AegisAudit',
      password: 'SecureAuditPassword123!',
      domain: 'WORKGROUP'
    };
    const session = new WinrmSession(mockWindowsAsset, creds);
    await session.connect();

    const workbench = new ScmWorkbench(mockWindowsAsset, session);
    assert.equal(workbench.asset.osType, 'windows');
    assert.equal(workbench.session.platform, 'windows');
    await session.disconnect();
  });
});
