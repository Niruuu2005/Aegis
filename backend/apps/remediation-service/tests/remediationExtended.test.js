import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { app } from '../src/app.js';
import { remediationService } from '../src/services/remediationService.js';
import { RemediationStatus, RemediationStrategy } from '@aegis/contracts';
import crypto from 'node:crypto';

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      baseUrl = `http://127.0.0.1:${port}`;
      resolve();
    });
  });
});

after(async () => {
  try {
    const { query } = await import('../src/db/index.js');
    await query('DELETE FROM remediation_freeze_windows WHERE name LIKE $1', ['%Freeze%']);
  } catch {}
  await new Promise((resolve) => server.close(resolve));
});

describe('Domain 6 Extended Capabilities: Multi-Sig, Canary, Verification & Freeze Windows', () => {
  const testAssetId = crypto.randomUUID();
  const testFindingId = crypto.randomUUID();

  describe('6.13 Dual-Custodian Multi-Signature Approval Workflow', () => {
    test('Requires two distinct custodian signatures to approve high-criticality remediation plan', async () => {
      const plan = await remediationService.createPlan({
        title: 'Multi-Sig Production Kernel Hardening',
        assetId: testAssetId,
        findingIds: [testFindingId],
        strategy: RemediationStrategy.BASH,
        playbookContent: '#!/bin/bash\nsysctl -w fs.suid_dumpable=0\n',
        requiresApproval: true,
        minSignaturesRequired: 2
      });

      // 1. Custodian A signs
      const sig1 = await remediationService.signPlanApproval({
        planId: plan.id,
        approverId: 'SecOps-Alice',
        role: 'SECURITY_OFFICER',
        comment: 'Verified security impact'
      });

      assert.equal(sig1.quorumReached, false);
      assert.equal(sig1.signaturesCount, 1);
      assert.equal(sig1.plan.status, RemediationStatus.APPROVAL_PENDING);

      // 2. Reject duplicate signature by same custodian
      await assert.rejects(
        () => remediationService.signPlanApproval({
          planId: plan.id,
          approverId: 'SecOps-Alice',
          role: 'SECURITY_OFFICER'
        }),
        /already signed approval/
      );

      // 3. Custodian B signs (Operations Lead)
      const sig2 = await remediationService.signPlanApproval({
        planId: plan.id,
        approverId: 'DevOps-Bob',
        role: 'DEVOPS_LEAD',
        comment: 'Production change approved for execution window'
      });

      assert.equal(sig2.quorumReached, true);
      assert.equal(sig2.signaturesCount, 2);
      assert.equal(sig2.plan.status, RemediationStatus.APPROVED);
    });
  });

  describe('6.14 Canary Fleet Staggered Rollout & Automated Rollback', () => {
    test('Configures 5% canary deployment and triggers automated rollback on telemetry regression', async () => {
      const plan = await remediationService.createPlan({
        title: 'Canary Rollout SSH Banner Update',
        assetId: testAssetId,
        findingIds: [testFindingId],
        strategy: RemediationStrategy.BASH,
        requiresApproval: false
      });

      // Configure Canary at 5%
      const configured = await remediationService.configureCanary({
        planId: plan.id,
        canaryPercentage: 5
      });
      assert.equal(configured.canary_percentage, 5);
      assert.equal(configured.canary_status, 'CANARY_CONFIGURED');

      // Execute Canary with telemetry failure: MUST trigger automatic rollback
      const rollout = await remediationService.executeCanaryRollout({
        planId: plan.id,
        telemetryStatus: 'HIGH_ERROR_RATE_5XX'
      });

      assert.equal(rollout.autoRollbackTriggered, true);
      assert.equal(rollout.canaryStatus, 'CANARY_ROLLED_BACK');
      assert.equal(rollout.plan.status, RemediationStatus.ROLLED_BACK);
    });

    test('Passes canary rollout when telemetry is healthy', async () => {
      const plan = await remediationService.createPlan({
        title: 'Healthy Canary Test',
        assetId: testAssetId,
        findingIds: [testFindingId],
        strategy: RemediationStrategy.BASH,
        requiresApproval: false
      });

      const rollout = await remediationService.executeCanaryRollout({
        planId: plan.id,
        telemetryStatus: 'HEALTHY'
      });

      assert.equal(rollout.autoRollbackTriggered, false);
      assert.equal(rollout.canaryStatus, 'CANARY_VERIFIED');
    });
  });

  describe('6.15 Post-Remediation Dynamic Verification Sweep', () => {
    test('Marks plan RESOLVED upon successful dynamic verification sweep', async () => {
      const plan = await remediationService.createPlan({
        title: 'Verification Passing Plan',
        assetId: testAssetId,
        findingIds: [testFindingId],
        strategy: RemediationStrategy.BASH,
        requiresApproval: false
      });

      const verifyRes = await remediationService.verifyRemediation({
        planId: plan.id,
        verificationResult: { allControlsPassed: true }
      });

      assert.equal(verifyRes.verified, true);
      assert.equal(verifyRes.status, RemediationStatus.RESOLVED);
      assert.equal(verifyRes.plan.verification_status, 'VERIFIED_PASS');
    });

    test('Triggers automated rollback when dynamic verification detects lingering failures', async () => {
      const plan = await remediationService.createPlan({
        title: 'Verification Failing Plan',
        assetId: testAssetId,
        findingIds: [testFindingId],
        strategy: RemediationStrategy.BASH,
        requiresApproval: false
      });

      const verifyRes = await remediationService.verifyRemediation({
        planId: plan.id,
        verificationResult: { allControlsPassed: false }
      });

      assert.equal(verifyRes.verified, false);
      assert.equal(verifyRes.autoRollbackTriggered, true);
      assert.equal(verifyRes.status, RemediationStatus.ROLLED_BACK);
    });
  });

  describe('6.16 Remediation Change-Freeze Windows', () => {
    test('Creates change freeze window and blocks plan execution during active window', async () => {
      const now = Date.now();
      const startTime = new Date(now - 3600000).toISOString(); // 1 hour ago
      const endTime = new Date(now + 3600000).toISOString();   // 1 hour in future

      const window = await remediationService.createFreezeWindow({
        name: 'Quarter-End Financial Close Freeze',
        reason: 'Zero change tolerance during billing finalization',
        startTime,
        endTime,
        createdBy: 'CISO-Office'
      });

      assert.ok(window.id);
      assert.equal(window.name, 'Quarter-End Financial Close Freeze');

      // Attempting to execute any approved plan MUST throw 423 Change Freeze Active
      const approvedPlan = await remediationService.createPlan({
        title: 'Disruptive Firewall Reboot',
        assetId: testAssetId,
        findingIds: [testFindingId],
        strategy: RemediationStrategy.BASH,
        requiresApproval: false
      });

      await assert.rejects(
        () => remediationService.executePlan(approvedPlan.id),
        (err) => {
          assert.equal(err.status, 423);
          assert.ok(err.detail.includes('Quarter-End Financial Close Freeze'));
          return true;
        }
      );
    });
  });

  describe('Domain 6 HTTP API Contract Tests', () => {
    let httpPlanId;

    test('POST /api/v1/remediations/plans/:id/sign accepts custodian approval (200)', async () => {
      const createRes = await fetch(`${baseUrl}/api/v1/remediations/plans`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'HTTP Sign Plan',
          assetId: testAssetId,
          findingIds: [testFindingId],
          strategy: 'BASH',
          requiresApproval: true
        })
      });
      const createBody = await createRes.json();
      httpPlanId = createBody.data.id;

      const signRes = await fetch(`${baseUrl}/api/v1/remediations/plans/${httpPlanId}/sign`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approver_id: 'CISO-Agent',
          role: 'CISO',
          comment: 'Approved for compliance standard'
        })
      });

      assert.equal(signRes.status, 200);
      const signBody = await signRes.json();
      assert.ok(signBody.data.signature);
    });

    test('POST /api/v1/remediations/plans/:id/canary executes canary deployment (200)', async () => {
      const canaryRes = await fetch(`${baseUrl}/api/v1/remediations/plans/${httpPlanId}/canary`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          canary_percentage: 10,
          telemetry_status: 'HEALTHY'
        })
      });

      assert.equal(canaryRes.status, 200);
      const canaryBody = await canaryRes.json();
      assert.equal(canaryBody.data.canaryStatus, 'CANARY_VERIFIED');
    });

    test('POST /api/v1/remediations/plans/:id/verify triggers post-change verification (200)', async () => {
      const verifyRes = await fetch(`${baseUrl}/api/v1/remediations/plans/${httpPlanId}/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          verification_result: { allControlsPassed: true }
        })
      });

      assert.equal(verifyRes.status, 200);
      const verifyBody = await verifyRes.json();
      assert.equal(verifyBody.data.verified, true);
    });

    test('POST & GET /api/v1/remediations/freeze-windows manages change freeze windows (201, 200)', async () => {
      const now = Date.now();
      const postRes = await fetch(`${baseUrl}/api/v1/remediations/freeze-windows`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Black Friday Freeze',
          reason: 'Peak traffic week',
          start_time: new Date(now + 86400000).toISOString(),
          end_time: new Date(now + 172800000).toISOString(),
          created_by: 'Ops-Lead'
        })
      });

      assert.equal(postRes.status, 201);
      const postBody = await postRes.json();
      assert.equal(postBody.data.name, 'Black Friday Freeze');

      const getRes = await fetch(`${baseUrl}/api/v1/remediations/freeze-windows`);
      assert.equal(getRes.status, 200);
      const getBody = await getRes.json();
      assert.ok(Array.isArray(getBody.data));
    });
  });
});
