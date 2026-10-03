import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { 
  AssetStatus, 
  AssetCriticality, 
  PolicyStatus,
  ControlSeverity,
  ComplianceFramework,
  FindingStatus,
  FindingSeverity,
  RemediationFormat,
  RemediationStatus,
  RemediationStrategy,
  isValidVaultUri, 
  isValidUuid, 
  successResponse, 
  ProblemDetailsException 
} from '../src/index.js';

describe('Contracts Unit Tests', () => {
  test('AssetStatus enum values are defined and frozen', () => {
    assert.equal(AssetStatus.ACTIVE, 'ACTIVE');
    assert.equal(AssetStatus.DECOMMISSIONED, 'DECOMMISSIONED');
    assert.throws(() => { AssetStatus.NEW_STATUS = 'TEST'; });
  });

  test('PolicyStatus, ControlSeverity, and ComplianceFramework enums are defined and frozen', () => {
    assert.equal(PolicyStatus.DRAFT, 'draft');
    assert.equal(PolicyStatus.PUBLISHED, 'published');
    assert.equal(ControlSeverity.CRITICAL, 'critical');
    assert.equal(ComplianceFramework.CIS, 'CIS');
    assert.equal(ComplianceFramework.NIST, 'NIST');
    assert.throws(() => { PolicyStatus.MODIFIED = 'modified'; });
  });

  test('FindingStatus, FindingSeverity, and RemediationFormat enums are defined and frozen', () => {
    assert.equal(FindingStatus.OPEN, 'OPEN');
    assert.equal(FindingStatus.CLOSED, 'CLOSED');
    assert.equal(FindingSeverity.CRITICAL, 'CRITICAL');
    assert.equal(RemediationFormat.ANSIBLE, 'ansible');
    assert.equal(RemediationFormat.BASH, 'bash');
    assert.equal(RemediationFormat.POWERSHELL, 'powershell');
    assert.throws(() => { FindingStatus.MUTATED = 'MUTATED'; });
  });

  test('RemediationStatus and RemediationStrategy enums are defined and frozen', () => {
    assert.equal(RemediationStatus.DRAFT, 'DRAFT');
    assert.equal(RemediationStatus.APPROVED, 'APPROVED');
    assert.equal(RemediationStatus.PREFLIGHT_CAPTURED, 'PREFLIGHT_CAPTURED');
    assert.equal(RemediationStatus.RESOLVED, 'RESOLVED');
    assert.equal(RemediationStatus.ROLLED_BACK, 'ROLLED_BACK');
    assert.equal(RemediationStrategy.ANSIBLE, 'ANSIBLE');
    assert.equal(RemediationStrategy.BASH, 'BASH');
    assert.equal(RemediationStrategy.POWERSHELL, 'POWERSHELL');
    assert.throws(() => { RemediationStatus.UNKNOWN = 'UNKNOWN'; });
  });

  test('Vault URI validator enforces vault:// scheme', () => {
    assert.equal(isValidVaultUri('vault://linux/prod/key'), true);
    assert.equal(isValidVaultUri('http://vault.local/key'), false);
    assert.equal(isValidVaultUri(''), false);
    assert.equal(isValidVaultUri(null), false);
  });

  test('UUID validator recognizes standard v4 UUIDs', () => {
    assert.equal(isValidUuid('12345678-1234-4234-8234-123456789abc'), true);
    assert.equal(isValidUuid('invalid-uuid'), false);
  });

  test('successResponse wraps data and attaches timestamp metadata', () => {
    const res = successResponse({ id: '123' }, { correlationId: 'corr-1' });
    assert.equal(res.success, true);
    assert.equal(res.data.id, '123');
    assert.equal(res.meta.correlationId, 'corr-1');
    assert.ok(res.meta.timestamp);
  });

  test('ProblemDetailsException serializes to RFC 7807 JSON', () => {
    const prob = new ProblemDetailsException({
      type: 'https://aegis.local/errors/not-found',
      title: 'Resource Not Found',
      status: 404,
      detail: 'Asset 123 does not exist',
      correlationId: 'corr-999'
    });

    assert.equal(prob.status, 404);
    const json = prob.toJSON();
    assert.equal(json.status, 404);
    assert.equal(json.title, 'Resource Not Found');
    assert.equal(json.correlationId, 'corr-999');
  });
});
