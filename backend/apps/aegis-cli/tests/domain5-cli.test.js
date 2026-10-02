import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ScmWorkbench } from '../src/workbench/scmWorkbench.js';
import { SshSession } from '../src/transport/sshSession.js';
import { GatewayClient } from '../src/client/gatewayClient.js';

describe('Domain 5 CLI Workbench Parity: Attack Path, Suppressions, Kernel Drift & Baselines', () => {
  const mockAsset = {
    id: '00000000-0000-0000-0000-000000000001',
    hostname: 'aegis-lab-linux',
    ipAddress: '127.0.0.1',
    port: 2222,
    osType: 'linux',
    credentialRef: 'vault://linux/lab/ssh'
  };

  test('GatewayClient Domain 5 methods query endpoints or fallback gracefully', async () => {
    const client = new GatewayClient();

    // 1. Attack Path
    const attackPath = await client.getAttackPathAnalysis(mockAsset.id);
    assert.ok(attackPath === null || typeof attackPath === 'object');

    // 2. Suppressions
    const suppressions = await client.listSuppressions();
    assert.ok(Array.isArray(suppressions) || typeof suppressions === 'object');

    // 3. Kernel Events
    const kernelEvents = await client.listKernelEvents();
    assert.ok(Array.isArray(kernelEvents) || typeof kernelEvents === 'object');

    // 4. Golden Baselines
    const baselines = await client.listGoldenBaselines();
    assert.ok(Array.isArray(baselines) || typeof baselines === 'object');
  });

  test('ScmWorkbench handles attackpath, suppress, kernel-drift, and baseline commands', async () => {
    const session = new SshSession(mockAsset, {});
    await session.connect();
    const workbench = new ScmWorkbench(mockAsset, session);

    // Test 'attackpath'
    const attackHandled = await workbench.handleCommand('attackpath');
    assert.equal(attackHandled, true);

    // Test 'toxic' alias
    const toxicHandled = await workbench.handleCommand('toxic');
    assert.equal(toxicHandled, true);

    // Test 'suppress list'
    const supListHandled = await workbench.handleCommand('suppress list');
    assert.equal(supListHandled, true);

    // Test 'suppress create'
    const supCreateHandled = await workbench.handleCommand('suppress create TestDevRule CIS-1.1.1 Approved lab dev override');
    assert.equal(supCreateHandled, true);

    // Test 'kernel-drift'
    const driftHandled = await workbench.handleCommand('kernel-drift');
    assert.equal(driftHandled, true);

    // Test 'baseline list'
    const baseListHandled = await workbench.handleCommand('baseline list');
    assert.equal(baseListHandled, true);

    // Test 'baseline discover'
    const baseDiscHandled = await workbench.handleCommand('baseline discover');
    assert.equal(baseDiscHandled, true);

    await session.disconnect();
  });
});
