import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  createSuppression,
  evaluateSuppressionMatch,
  listSuppressions,
  deleteSuppression
} from '../src/services/suppressionEngine.js';
import {
  isPathMonitored,
  computeFileDiff,
  evaluateEventSeverity,
  processKernelEvent,
  listKernelEvents
} from '../src/drift/kernelDriftWatcher.js';
import {
  discoverBaselineFromHost,
  listGoldenBaselines
} from '../src/services/baselineDiscoveryService.js';
import {
  calculateBlastRadius,
  evaluateAttackPath,
  getAssetAttackPath
} from '../src/services/attackPathAnalyzer.js';
import { ingestScanResult } from '../src/services/findingService.js';
import crypto from 'node:crypto';

describe('Domain 5: Extended Capabilities Unit Test Suite', () => {
  const testAssetId = crypto.randomUUID();
  const testPolicyVersionId = crypto.randomUUID();

  describe('5.16 False Positive Suppression Engine', () => {
    test('Validates required fields when creating suppression rule', async () => {
      await assert.rejects(
        () => createSuppression({ name: '', justification: 'test', createdBy: 'admin' }),
        /name parameter is required/
      );

      await assert.rejects(
        () => createSuppression({ name: 'Valid', justification: '', createdBy: 'admin' }),
        /justification is required/
      );

      await assert.rejects(
        () => createSuppression({ name: 'Valid', justification: 'test', createdBy: '' }),
        /createdBy username is required/
      );
    });

    test('Rejects invalid regex syntax in evidencePattern', async () => {
      await assert.rejects(
        () => createSuppression({
          name: 'Invalid Regex',
          justification: 'Dev exception',
          createdBy: 'admin',
          evidencePattern: '[unclosed-regex'
        }),
        /The provided evidencePattern regex is invalid/
      );
    });

    test('Creates and evaluates regex suppression rule matching failing evidence', async () => {
      const rule = await createSuppression({
        name: 'Ignore Lab SSH Banner',
        controlId: 'CIS-5.2.4',
        assetId: testAssetId,
        evidencePattern: 'PermitRootLogin\\s+prohibit-password',
        justification: 'Lab testbed allows prohibit-password during staging',
        createdBy: 'SecOps-Alice',
        durationDays: 30
      });

      assert.ok(rule.id);
      assert.equal(rule.name, 'Ignore Lab SSH Banner');
      assert.equal(rule.is_active, true);

      // Positive match
      const matchResult = await evaluateSuppressionMatch({
        assetId: testAssetId,
        controlId: 'CIS-5.2.4',
        evidence: { stdout: 'Line 42: PermitRootLogin prohibit-password in /etc/ssh/sshd_config' }
      });
      assert.equal(matchResult.isSuppressed, true);
      assert.equal(matchResult.rule.id, rule.id);

      // Negative match (different evidence)
      const noMatch = await evaluateSuppressionMatch({
        assetId: testAssetId,
        controlId: 'CIS-5.2.4',
        evidence: { stdout: 'PermitRootLogin yes' }
      });
      assert.equal(noMatch.isSuppressed, false);

      // Ingest scan result matching suppression: finding must receive SUPPRESSED status and 0.0 risk score
      const ingestResult = await ingestScanResult({
        assetId: testAssetId,
        policyVersionId: testPolicyVersionId,
        control: {
          id: 'CIS-5.2.4',
          title: 'Ensure SSH PermitRootLogin is disabled',
          severity: 'critical',
          remediation_guidance: 'Set PermitRootLogin no',
          assertion: {
            operator: 'equals',
            expected_value: 'no'
          }
        },
        evidence: {
          exitCode: 0,
          rawOutput: 'PermitRootLogin prohibit-password'
        },
        assetCriticality: 'tier_1',
        exposureLevel: 'internet_facing'
      });

      assert.equal(ingestResult.isSuppressed, true);
      assert.equal(ingestResult.finding.status, 'SUPPRESSED');
      assert.equal(parseFloat(ingestResult.finding.risk_score), 0.0);
      assert.equal(ingestResult.finding.is_suppressed, true);
      assert.equal(ingestResult.finding.suppression_id, rule.id);

      // Deactivate rule
      const deleted = await deleteSuppression(rule.id);
      assert.equal(deleted.is_active, false);
    });
  });

  describe('5.14 Real-Time eBPF / Kernel File Drift Watcher', () => {
    test('isPathMonitored accurately identifies sensitive configuration perimeters', () => {
      assert.equal(isPathMonitored('/etc/ssh/sshd_config'), true);
      assert.equal(isPathMonitored('/etc/shadow'), true);
      assert.equal(isPathMonitored('/etc/sudoers.d/99-custom'), true);
      assert.equal(isPathMonitored('/etc/pam.d/common-auth'), true);
      assert.equal(isPathMonitored('C:\\Windows\\System32\\drivers\\etc\\hosts'), true);
      assert.equal(isPathMonitored('/var/log/syslog'), false);
      assert.equal(isPathMonitored('/tmp/scratch.txt'), false);
    });

    test('evaluateEventSeverity categorizes syscall risk correctly', () => {
      // /etc/shadow modification is CRITICAL
      assert.equal(evaluateEventSeverity('/etc/shadow', 'write', 1000), 'CRITICAL');
      assert.equal(evaluateEventSeverity('/etc/sudoers', 'unlink', 0), 'CRITICAL');

      // /etc/login.defs write is HIGH
      assert.equal(evaluateEventSeverity('/etc/login.defs', 'write', 0), 'HIGH');

      // openat on sensitive path is MEDIUM
      assert.equal(evaluateEventSeverity('/etc/ssh/sshd_config', 'openat', 0), 'MEDIUM');

      // non-sensitive path is LOW
      assert.equal(evaluateEventSeverity('/var/tmp/temp.txt', 'write', 1000), 'LOW');
    });

    test('computeFileDiff generates human-readable line-by-line diffs', () => {
      const before = 'Port 22\nPermitRootLogin no\nPasswordAuthentication no';
      const after = 'Port 22\nPermitRootLogin yes\nPasswordAuthentication no';

      const diff = computeFileDiff(before, after);
      assert.ok(diff.includes('Line 2: [- "PermitRootLogin no"] [+ "PermitRootLogin yes"]'));
    });

    test('processKernelEvent ingests syscall drift event into database', async () => {
      const event = await processKernelEvent({
        assetId: testAssetId,
        filePath: '/etc/ssh/sshd_config',
        syscall: 'write',
        processName: 'vim',
        processPid: 4219,
        userId: 1000,
        beforeContent: 'PermitRootLogin no',
        afterContent: 'PermitRootLogin yes'
      });

      assert.ok(event.id);
      assert.equal(event.asset_id, testAssetId);
      assert.equal(event.severity, 'CRITICAL');
      assert.equal(event.isSensitive, true);
      assert.equal(event.alertTriggered, true);
      assert.ok(event.diff_summary.includes('PermitRootLogin yes'));

      const list = await listKernelEvents({ assetId: testAssetId });
      assert.ok(list.items.length >= 1);
    });
  });

  describe('5.15 Automated Baseline Auto-Discovery', () => {
    test('discoverBaselineFromHost synthesizes CIS policy rules and golden snapshot', async () => {
      const rawState = {
        'PermitRootLogin': 'no',
        'Protocol': '2',
        'PasswordAuthentication': 'no',
        'net.ipv4.ip_forward': '0',
        'PASS_MAX_DAYS': '90',
        'custom_enterprise_banner': '/etc/issue.net'
      };

      const result = await discoverBaselineFromHost({
        assetId: testAssetId,
        referenceTarget: { hostname: 'golden-rhel9-prod.corp', osType: 'rhel9' },
        rawState,
        benchmarkType: 'CIS',
        title: 'Authoritative Production Golden Baseline'
      });

      assert.ok(result.baselineSnapshotId);
      assert.ok(result.stateHash);
      assert.equal(result.totalDiscoveredControls, 6);

      const policyDraft = result.policyDraft;
      assert.equal(policyDraft.benchmarkType, 'CIS');
      assert.equal(policyDraft.targetOs, 'rhel9');

      // Verify specific mapped CIS controls
      const rootLoginControl = policyDraft.controls.find(c => c.parameterKey === 'PermitRootLogin');
      assert.ok(rootLoginControl);
      assert.equal(rootLoginControl.id, 'CIS-5.2.4');
      assert.equal(rootLoginControl.severity, 'CRITICAL');
      assert.equal(rootLoginControl.expectedValue, 'no');

      const ipFwdControl = policyDraft.controls.find(c => c.parameterKey === 'net.ipv4.ip_forward');
      assert.ok(ipFwdControl);
      assert.equal(ipFwdControl.id, 'CIS-3.1.1');

      // Verify dynamic rule for unmapped parameter
      const customControl = policyDraft.controls.find(c => c.parameterKey === 'custom_enterprise_banner');
      assert.ok(customControl);
      assert.equal(customControl.id, 'AUTODISC-CUSTOM_ENTERPRISE_BANNER');

      // Verify listGoldenBaselines includes the snapshot
      const baselines = await listGoldenBaselines();
      assert.ok(baselines.items.length >= 1);
    });
  });

  describe('5.13 Graph-Based Toxic Combination & Attack Path Analysis', () => {
    test('calculateBlastRadius respects mathematical bounds and weighting', () => {
      // Zero risk baseline
      const zero = calculateBlastRadius({ maxScmScore: 0, exposureWeight: 0, iamWeight: 0, cveWeight: 0 });
      assert.equal(zero, 0.0);

      // Max score with 100 SCM score, internet facing (25), admin IAM (20), crit CVE (15)
      // 40 + 25 + 20 + 15 = 100
      const maxScore = calculateBlastRadius({ maxScmScore: 100, exposureWeight: 1.0, iamWeight: 1.0, cveWeight: 1.0 });
      assert.equal(maxScore, 100.0);

      // Clamping does not exceed 100
      const clamped = calculateBlastRadius({ maxScmScore: 120, exposureWeight: 1.5, iamWeight: 1.5, cveWeight: 1.5 });
      assert.equal(clamped, 100.0);
    });

    test('evaluateAttackPath detects Toxic Combination for internet-exposed host with SCM drift & admin IAM', async () => {
      // First ensure an active OPEN finding exists for testAssetId
      await ingestScanResult({
        assetId: testAssetId,
        policyVersionId: testPolicyVersionId,
        control: {
          id: 'CIS-5.2.1-EXPOSED',
          title: 'Ensure SSH Protocol 2 is enforced',
          severity: 'high',
          assertion: {
            operator: 'equals',
            expected_value: '2'
          }
        },
        evidence: {
          exitCode: 0,
          rawOutput: '1'
        },
        assetCriticality: 'tier_1',
        exposureLevel: 'internet_facing'
      });

      const evaluation = await evaluateAttackPath({
        assetId: testAssetId,
        assetMetadata: {
          hostname: 'api-gateway-us-east.corp',
          ip: '54.210.12.88', // Public IP
          exposureLevel: 'internet_facing',
          networkZone: 'dmz'
        },
        cveList: [
          { id: 'CVE-2024-6387', severity: 'CRITICAL', cvss: 9.8, title: 'regreSSHion RCE in OpenSSH' }
        ],
        iamRoles: [
          { name: 'arn:aws:iam::123456789012:role/AdministratorAccess' }
        ]
      });

      assert.ok(evaluation.evaluationId);
      assert.equal(evaluation.toxicCombinationDetected, true);
      assert.ok(evaluation.blastRadiusScore >= 70.0);

      // Verify Graph structure
      const graph = evaluation.attackPathGraph;
      assert.ok(graph.nodes.length >= 4);
      assert.ok(graph.edges.length >= 3);

      const threatNode = graph.nodes.find(n => n.type === 'THREAT_ACTOR');
      assert.ok(threatNode);

      const hostNode = graph.nodes.find(n => n.type === 'HOST_ASSET');
      assert.ok(hostNode);

      const cveNode = graph.nodes.find(n => n.type === 'VULNERABILITY_EXPLOIT');
      assert.ok(cveNode);

      const iamNode = graph.nodes.find(n => n.type === 'CLOUD_IDENTITY');
      assert.ok(iamNode);

      const crownJewels = graph.nodes.find(n => n.type === 'CROWN_JEWELS');
      assert.ok(crownJewels);

      // Verify edge MITRE annotations
      const edge = graph.edges.find(e => e.relationship === 'EXPLOITS_SCM_MISCONFIGURATION');
      assert.ok(edge);
      assert.equal(edge.mitreTechnique, 'T1078: Valid Accounts & Misconfigured Services');

      // Verify retrieval by asset ID
      const retrieved = await getAssetAttackPath(testAssetId);
      assert.ok(retrieved);
      assert.equal(retrieved.id, evaluation.evaluationId);
      assert.equal(retrieved.toxic_combination_detected, true);
    });

    test('evaluateAttackPath returns clean evaluation for internal isolated host without IAM/CVE', async () => {
      const cleanAssetId = crypto.randomUUID();

      const evaluation = await evaluateAttackPath({
        assetId: cleanAssetId,
        assetMetadata: {
          hostname: 'internal-cache-node.corp',
          ip: '10.0.4.15', // Private IP
          exposureLevel: 'isolated',
          networkZone: 'prod-internal'
        },
        cveList: [],
        iamRoles: []
      });

      assert.equal(evaluation.toxicCombinationDetected, false);
      assert.ok(evaluation.blastRadiusScore <= 15.0);
    });
  });
});
