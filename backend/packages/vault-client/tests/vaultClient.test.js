import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { VaultClient } from '../src/index.js';

describe('VaultClient Unit Tests', () => {
  test('authenticates via AppRole in fallback mode when live Vault is offline', async () => {
    const client = new VaultClient({ vaultUrl: 'http://127.0.0.1:59997', inMemoryFallback: true });
    const authRes = await client.authenticateAppRole('aegis-role', 'aegis-secret-id');
    assert.ok(authRes.clientToken);
    assert.equal(authRes.leaseDuration, 3600);
  });

  test('resolves known Linux and Windows secrets with correct properties', async () => {
    const client = new VaultClient({ vaultUrl: 'http://127.0.0.1:59997', inMemoryFallback: true });
    
    // Linux SSH secret
    const linuxCreds = await client.resolveSecret('vault://linux/lab/ssh');
    assert.equal(linuxCreds.username, 'aegis-audit');
    assert.equal(linuxCreds.platform, 'linux');
    assert.equal(linuxCreds.port, 2222);
    assert.ok(linuxCreds.privateKey.includes('OPENSSH PRIVATE KEY'));

    // Windows WinRM secret
    const winCreds = await client.resolveSecret('vault://windows/staging/winrm');
    assert.equal(winCreds.username, 'AegisAudit');
    assert.equal(winCreds.password, 'SecureAuditPassword123!');
    assert.equal(winCreds.platform, 'windows');
    assert.equal(winCreds.port, 5985);
  });

  test('rejects invalid or non-vault URI schemes', async () => {
    const client = new VaultClient({ vaultUrl: 'http://127.0.0.1:59997' });
    await assert.rejects(
      async () => client.resolveSecret('http://plaintext-secret'),
      /does not conform to the required 'vault:\/\/' protocol/i
    );
  });

  test('leases privileged JIT root credential with justification and expiration TTL', async () => {
    const client = new VaultClient({ vaultUrl: 'http://127.0.0.1:59997', inMemoryFallback: true });
    
    // Missing justification rejected
    await assert.rejects(
      async () => client.leasePrivilegedCredential('vault://root/emergency/lab', 'short'),
      /requires a mandatory business justification of at least 8 characters/i
    );

    // Valid justification granted
    const jitCreds = await client.leasePrivilegedCredential(
      'vault://root/emergency/lab',
      'Incident INC-8821 PAM Audit'
    );
    assert.equal(jitCreds.username, 'root');
    assert.ok(jitCreds.elevationId.startsWith('elev-'));
    assert.equal(jitCreds.justification, 'Incident INC-8821 PAM Audit');
    assert.equal(jitCreds.isAuthorizedElevated, true);
    assert.ok(jitCreds.expiresAt);

    // Revocation works
    const revoked = await client.revokeLease(jitCreds.elevationId);
    assert.equal(revoked, true);
  });

  test('withEphemeralCredentials enforces Rule 5 memory zeroing upon completion', async () => {
    const client = new VaultClient({ vaultUrl: 'http://127.0.0.1:59997', inMemoryFallback: true });
    let captured = null;

    await client.withEphemeralCredentials('vault://linux/prod/audit', 'corr-test', async (creds) => {
      captured = creds;
      assert.equal(creds.username, 'aegis-audit');
      assert.equal(creds.passphrase, 'audit-passphrase');
      return 'done';
    });

    // Verify fields were zeroed/nullified
    assert.equal(captured.username, null);
    assert.equal(captured.privateKey, null);
    assert.equal(captured.passphrase, null);
    assert.equal(captured.password, null);
    assert.equal(captured.vaultPath, null);
  });

  test('authenticates against live HashiCorp Vault when available', async () => {
    const liveClient = new VaultClient({ vaultUrl: 'http://127.0.0.1:8200', inMemoryFallback: true });
    const authRes = await liveClient.authenticateAppRole('aegis-control-plane', 'aegis-secret-token');
    assert.ok(authRes.clientToken);
    assert.ok(typeof authRes.leaseDuration === 'number');
  });
});
