import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { WaiverService } from '../src/services/waiverService.js';

describe('Domain 3.17: Formal Exception & Waiver Governance Workflow', () => {
  const testAssetId = crypto.randomUUID();
  const testControlCode = 'CIS-LNX-SSH-01';
  let createdWaiverId;

  test('requestWaiver validates mandatory justification and compensating controls', async () => {
    // Missing justification
    await assert.rejects(
      async () => WaiverService.requestWaiver({
        assetId: testAssetId,
        controlCode: testControlCode,
        justification: 'short',
        compensatingControls: 'valid compensating control string'
      }),
      /business justification.*mandatory/
    );

    // Missing compensating controls
    await assert.rejects(
      async () => WaiverService.requestWaiver({
        assetId: testAssetId,
        controlCode: testControlCode,
        justification: 'Substantive valid justification for legacy app',
        compensatingControls: 'none'
      }),
      /Compensating security controls must be documented/
    );
  });

  test('requestWaiver creates waiver with PENDING_APPROVAL status', async () => {
    const waiver = await WaiverService.requestWaiver({
      assetId: testAssetId,
      controlCode: testControlCode,
      justification: 'Legacy SFTP automation requires temporary root access during maintenance',
      compensatingControls: 'Target IP is restricted to single internal bastion with MFA',
      requestedBy: 'operator-alice',
      expirationDays: 30
    });

    assert.ok(waiver.id);
    assert.equal(waiver.status, 'PENDING_APPROVAL');
    assert.equal(waiver.control_code, testControlCode);
    assert.equal(waiver.asset_id, testAssetId);
    assert.ok(new Date(waiver.expires_at) > new Date());
    createdWaiverId = waiver.id;

    // Check that pending waiver is not yet considered actively waived
    const checkPending = await WaiverService.checkWaiver({ assetId: testAssetId, controlCode: testControlCode });
    assert.equal(checkPending.isWaived, false);
  });

  test('approveWaiver transitions status to ACTIVE_WAIVER', async () => {
    const approved = await WaiverService.approveWaiver(createdWaiverId, 'secops-lead-bob');
    assert.equal(approved.id, createdWaiverId);
    assert.equal(approved.status, 'ACTIVE_WAIVER');
    assert.equal(approved.approved_by, 'secops-lead-bob');

    // Now checkWaiver must return true
    const checkActive = await WaiverService.checkWaiver({ assetId: testAssetId, controlCode: testControlCode });
    assert.equal(checkActive.isWaived, true);
    assert.equal(checkActive.waiver.id, createdWaiverId);
  });

  test('revokeWaiver transitions status to REVOKED and deactivates exception', async () => {
    const revoked = await WaiverService.revokeWaiver(createdWaiverId, 'ciso-charlie');
    assert.equal(revoked.id, createdWaiverId);
    assert.equal(revoked.status, 'REVOKED');

    // checkWaiver must now return false
    const checkRevoked = await WaiverService.checkWaiver({ assetId: testAssetId, controlCode: testControlCode });
    assert.equal(checkRevoked.isWaived, false);
  });

  test('listWaivers returns filtered waivers', async () => {
    const list = await WaiverService.listWaivers({ assetId: testAssetId });
    assert.ok(Array.isArray(list));
    assert.ok(list.length >= 1);
  });
});
