import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ScmWorkbench } from '../src/workbench/scmWorkbench.js';
import { SshSession } from '../src/transport/sshSession.js';
import { GatewayClient } from '../src/client/gatewayClient.js';

describe('Domain 4 CLI Workbench Parity: Scheduling, Mesh Clustering & Throttling', () => {
  const mockAsset = {
    id: '00000000-0000-0000-0000-000000000001',
    hostname: 'aegis-lab-linux',
    ipAddress: '127.0.0.1',
    port: 2222,
    credentialRef: 'vault://linux/lab/ssh'
  };

  test('GatewayClient scheduling, mesh and throttling methods respond gracefully or fallback', async () => {
    const client = new GatewayClient();

    const schedules = await client.listScanSchedules();
    assert.ok(Array.isArray(schedules));

    const mesh = await client.getMeshClusterStatus();
    assert.ok(mesh.topology);
    assert.ok(typeof mesh.topology.totalCollectors === 'number');

    const limiter = await client.getBandwidthLimiterStatus();
    assert.ok(typeof limiter.maxPerSubnet === 'number');
  });

  test('ScmWorkbench handles schedule, mesh, and throttle interactive workbench commands', async () => {
    const session = new SshSession(mockAsset, {});
    await session.connect();
    const workbench = new ScmWorkbench(mockAsset, session);

    // Test 'schedule list'
    const schedListHandled = await workbench.handleCommand('schedule list');
    assert.equal(schedListHandled, true);

    // Test 'schedule create'
    const schedCreateHandled = await workbench.handleCommand('schedule create NightlyAudit 0 2 * * *');
    assert.equal(schedCreateHandled, true);

    // Test 'mesh'
    const meshHandled = await workbench.handleCommand('mesh');
    assert.equal(meshHandled, true);

    // Test 'throttle'
    const throttleHandled = await workbench.handleCommand('throttle');
    assert.equal(throttleHandled, true);

    await session.disconnect();
  });
});
