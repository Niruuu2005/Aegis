import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createBrokerClient, Topology } from '@aegis/messaging';
import { remediationService } from '../src/services/remediationService.js';
import { RemediationWorker } from '../src/workers/remediationWorker.js';
import { RemediationStatus, RemediationStrategy } from '@aegis/contracts';
import { pool } from '../src/db/index.js';

describe('Remediation Background Worker Unit Tests', () => {
  let mockBroker;
  let worker;

  before(async () => {
    mockBroker = await createBrokerClient({ url: 'amqp://127.0.0.1:59999', inMemoryFallback: true });
    remediationService.setBrokerClient(mockBroker);
    worker = new RemediationWorker(mockBroker, remediationService);
    await worker.start();
  });

  after(async () => {
    if (worker) await worker.stop();
    if (mockBroker) await mockBroker.close();
    await pool.end();
  });

  test('Worker successfully subscribes to scm.remediation.jobs queue', () => {
    assert.equal(worker.isListening, true);
    assert.ok(worker.consumerTag);
  });

  test('Worker executes approved plan, runs dynamic verification sweep, and completes plan', async () => {
    // 1. Create and approve plan
    const plan = await remediationService.createPlan({
      title: 'Harden SSH PermitRootLogin Worker Test',
      assetId: '11111111-1111-1111-1111-111111111111',
      findingIds: ['22222222-2222-2222-2222-222222222222'],
      strategy: RemediationStrategy.BASH,
      playbookContent: '#!/bin/bash\nsed -i "s/^PermitRootLogin.*/PermitRootLogin no/" /etc/ssh/sshd_config\n',
      inverseRollbackScript: '#!/bin/bash\nsed -i "s/^PermitRootLogin.*/PermitRootLogin yes/" /etc/ssh/sshd_config\n',
      requiresApproval: false
    });

    plan.status = RemediationStatus.APPROVED;

    // 2. Process job via worker
    await worker.processRemediationJob({
      planId: plan.id,
      assetId: plan.asset_id,
      strategy: plan.strategy,
      playbook: plan.playbook_content,
      rollback: plan.inverse_rollback_script,
      correlationId: 'corr-worker-success-test'
    });

    // 3. Verify plan transitioned to RESOLVED
    const updated = await remediationService.getPlanById(plan.id);
    assert.equal(updated.status, RemediationStatus.RESOLVED);
    assert.ok(updated.preflight_snapshot_hash);
    assert.ok(updated.executed_at);
  });

  test('Worker triggers automated rollback when post-remediation verification sweep fails', async () => {
    // 1. Create plan with simulated verification failure
    const plan = await remediationService.createPlan({
      title: 'Failing Verification Rollback Test',
      assetId: '11111111-1111-1111-1111-111111111111',
      findingIds: ['22222222-2222-2222-2222-222222222222'],
      strategy: RemediationStrategy.BASH,
      playbookContent: '#!/bin/bash\n# SIMULATE_VERIFICATION_FAIL\necho "test"\n',
      inverseRollbackScript: '#!/bin/bash\necho "reverting test"\n',
      requiresApproval: false
    });

    plan.status = RemediationStatus.APPROVED;

    // 2. Process job via worker
    await worker.processRemediationJob({
      planId: plan.id,
      assetId: plan.asset_id,
      strategy: plan.strategy,
      playbook: plan.playbook_content,
      rollback: plan.inverse_rollback_script,
      correlationId: 'corr-worker-rollback-test'
    });

    // 3. Verify plan transitioned to ROLLED_BACK
    const updated = await remediationService.getPlanById(plan.id);
    assert.equal(updated.status, RemediationStatus.ROLLED_BACK);
    assert.ok((updated.rollback_reason || updated.error_message || '').includes('Post-remediation verification sweep failed'));
  });

  test('Worker triggers automated rollback when remote playbook execution fails', async () => {
    // 1. Create plan with simulated execution failure
    const plan = await remediationService.createPlan({
      title: 'Failing Execution Rollback Test',
      assetId: '11111111-1111-1111-1111-111111111111',
      findingIds: ['22222222-2222-2222-2222-222222222222'],
      strategy: RemediationStrategy.BASH,
      playbookContent: '#!/bin/bash\n# SIMULATE_FAILURE\nexit 1\n',
      inverseRollbackScript: '#!/bin/bash\necho "revert"\n',
      requiresApproval: false
    });

    plan.status = RemediationStatus.APPROVED;

    // 2. Process job via worker
    await worker.processRemediationJob({
      planId: plan.id,
      assetId: plan.asset_id,
      strategy: plan.strategy,
      playbook: plan.playbook_content,
      rollback: plan.inverse_rollback_script,
      correlationId: 'corr-worker-exec-fail-test'
    });

    // 3. Verify plan transitioned to ROLLED_BACK
    const updated = await remediationService.getPlanById(plan.id);
    assert.equal(updated.status, RemediationStatus.ROLLED_BACK);
    assert.ok((updated.rollback_reason || updated.error_message || '').includes('Playbook execution non-zero exit code'));
  });
});
