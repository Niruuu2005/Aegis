import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { CustomPolicyBuilder } from '../src/services/customPolicyBuilder.js';
import { BenchmarkChangeService } from '../src/services/benchmarkChangeService.js';
import { PolicyService } from '../src/services/policyService.js';

describe('Domain 3.15, 3.16 & 3.18: DISA STIG, Custom Policies & Version Drift', () => {
  let createdPolicyId;

  test('Domain 3.15: DISA STIG benchmarks exist in policy_db with official controls', async () => {
    const listRes = await PolicyService.listPolicies();
    const disaPolicies = listRes.policies.filter(p => p.code && p.code.startsWith('DISA-STIG'));
    assert.ok(disaPolicies.length >= 2, 'Expected both RHEL and Windows DISA STIG policies');

    const rhelStig = disaPolicies.find(p => p.code === 'DISA-STIG-RHEL-V1R1');
    assert.ok(rhelStig);
    assert.equal(rhelStig.target_platform, 'linux');

    const winStig = disaPolicies.find(p => p.code === 'DISA-STIG-WIN2022-V1R1');
    assert.ok(winStig);
    assert.equal(winStig.target_platform, 'windows');

    // Verify controls
    const controlsRes = await PolicyService.getPolicyControls(rhelStig.id);
    const controls = controlsRes.controls;
    assert.ok(controls.length >= 3);
    const v230230 = controls.find(c => c.control_code === 'V-230230');
    assert.ok(v230230);
    assert.equal(v230230.severity, 'critical');
    assert.ok(v230230.rego_rule);
  });

  test('Domain 3.16: CustomPolicyBuilder creates and publishes tailored policy with custom controls', async () => {
    const uniqueCode = `FIN-CORE-${Date.now()}`;
    const custom = await CustomPolicyBuilder.createCustomPolicy({
      name: 'Financial Core Hardening Standard',
      code: uniqueCode,
      description: 'Strict bespoke configuration baselines for PCI-DSS Tier 0 nodes',
      targetPlatform: 'linux',
      controls: [
        {
          controlCode: 'CUSTOM-SSH-IDLE-01',
          title: 'Ensure SSH ClientAliveInterval is 300 or less',
          severity: 'high',
          commandAssertion: 'grep "^ClientAliveInterval" /etc/ssh/sshd_config',
          operator: 'numeric_lte',
          expectedValue: { value: 300 },
          frameworkMappings: [
            { frameworkName: 'PCI-DSS', frameworkVersion: 'v4.0', frameworkControlId: '8.2.8' }
          ]
        },
        {
          controlCode: 'CUSTOM-PASSWORD-MIN-16',
          title: 'Enforce enterprise 16-character minimum password',
          severity: 'critical',
          commandAssertion: 'grep "^PASS_MIN_LEN" /etc/login.defs',
          operator: 'numeric_gte',
          expectedValue: { value: 16 }
        }
      ]
    });

    assert.ok(custom.policyId);
    assert.equal(custom.code, `CUSTOM-${uniqueCode}`);
    assert.equal(custom.controls.length, 2);
    assert.equal(custom.status, 'published');
    createdPolicyId = custom.policyId;

    // Verify retrieval via PolicyService
    const retrieved = await PolicyService.getPolicyById(createdPolicyId);
    assert.equal(retrieved.code, `CUSTOM-${uniqueCode}`);
    assert.equal(retrieved.target_platform, 'linux');
  });

  test('Domain 3.18: BenchmarkChangeService detects control drift and version delta between releases', async () => {
    // Create version v1.1.0 on the custom policy
    const v2 = await PolicyService.createPolicyVersion(createdPolicyId, {
      version: 'v1.1.0',
      description: 'Annual regulatory review update'
    });

    // Add a new control to v1.1.0
    await PolicyService.addControlToVersion(v2.id, {
      controlCode: 'CUSTOM-NEW-TLS-01',
      title: 'Enforce TLS 1.3 Minimum',
      severity: 'critical',
      platform: 'linux',
      commandAssertion: 'openssl ciphers -v TLSv1.3',
      operator: 'contains',
      expectedValue: { value: 'TLS_AES_256_GCM_SHA384' }
    });

    const comparison = await BenchmarkChangeService.compareVersions(createdPolicyId, 'v1.0.0', 'v1.1.0');
    assert.equal(comparison.policyId, createdPolicyId);
    assert.equal(comparison.baseVersion, 'v1.0.0');
    assert.equal(comparison.targetVersion, 'v1.1.0');
    assert.equal(comparison.summary.addedCount, 1);
    assert.equal(comparison.addedControls[0].controlCode, 'CUSTOM-NEW-TLS-01');
    assert.equal(comparison.summary.totalTargetControls, 1);
    assert.equal(comparison.summary.totalBaseControls, 2);
    assert.equal(comparison.summary.removedCount, 2);
  });


});
