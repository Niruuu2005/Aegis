import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ScmWorkbench } from '../src/workbench/scmWorkbench.js';
import { SshSession } from '../src/transport/sshSession.js';
import { GatewayClient } from '../src/client/gatewayClient.js';

describe('Domain 3 CLI Workbench Parity: Policy, STIG & Governance Controls', () => {
  const mockAsset = {
    id: '00000000-0000-0000-0000-000000000001',
    hostname: 'aegis-lab-linux',
    ipAddress: '127.0.0.1',
    port: 2222,
    credentialRef: 'vault://linux/lab/ssh'
  };

  test('GatewayClient policy governance endpoints respond gracefully or fallback', async () => {
    const client = new GatewayClient();

    const waivers = await client.listWaivers();
    assert.ok(Array.isArray(waivers));

    const checkRes = await client.checkWaiver(mockAsset.id, 'CIS-LNX-SSH-01');
    assert.ok(typeof checkRes.isWaived === 'boolean');

    const stigRes = await client.getDisaStigPolicies();
    assert.ok(Array.isArray(stigRes));

    const regoRes = await client.evaluateRego({
      policy: 'package aegis.test\ndefault allow = true',
      input: { output: 'test' }
    });
    assert.ok(typeof (regoRes.allowed ?? regoRes.compliant) === 'boolean');
  });

  test('ScmWorkbench handles waiver, stig, and rego interactive workbench commands', async () => {
    const session = new SshSession(mockAsset, {});
    await session.connect();
    const workbench = new ScmWorkbench(mockAsset, session);

    // Test 'waiver list'
    const waiverListHandled = await workbench.handleCommand('waiver list');
    assert.equal(waiverListHandled, true);

    // Test 'waiver check'
    const waiverCheckHandled = await workbench.handleCommand('waiver check CIS-LNX-SSH-01');
    assert.equal(waiverCheckHandled, true);

    // Test 'stig list'
    const stigHandled = await workbench.handleCommand('stig list');
    assert.equal(stigHandled, true);

    // Test 'rego test'
    const regoHandled = await workbench.handleCommand('rego test PermitRootLogin no');
    assert.equal(regoHandled, true);

    await session.disconnect();
  });
});
