import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  GENESIS_HASH,
  computeRecordHash,
  verifyLedgerIntegrity,
  generateAttestation,
  canonicalizeJson
} from '../src/services/auditLedgerService.js';
import * as db from '../src/db/index.js';

describe('Cryptographic Audit Ledger & Chaining Tests', () => {
  test('GENESIS_HASH is a 64-character hexadecimal zero string', () => {
    assert.equal(GENESIS_HASH.length, 64);
    assert.equal(GENESIS_HASH, '0000000000000000000000000000000000000000000000000000000000000000');
  });

  test('canonicalizeJson deterministically orders nested keys', () => {
    const obj1 = { z: 1, a: { y: 2, b: 3 } };
    const obj2 = { a: { b: 3, y: 2 }, z: 1 };
    assert.equal(canonicalizeJson(obj1), canonicalizeJson(obj2));
  });

  test('computeRecordHash generates deterministic SHA-256 hex string', () => {
    const timestamp = '2026-10-01T12:00:00.000Z';
    const hash1 = computeRecordHash({
      sequenceNumber: 1,
      eventType: 'ASSET_CREATED',
      actorId: 'admin',
      timestamp,
      payload: { id: 'asset-1', name: 'web-prod-01' },
      prevHash: GENESIS_HASH
    });

    const hash2 = computeRecordHash({
      sequenceNumber: 1,
      eventType: 'ASSET_CREATED',
      actorId: 'admin',
      timestamp,
      payload: { name: 'web-prod-01', id: 'asset-1' }, // Reversed keys
      prevHash: GENESIS_HASH
    });

    assert.equal(hash1, hash2);
    assert.equal(hash1.length, 64);
  });

  test('verifyLedgerIntegrity validates a valid 3-record unbroken chain', async () => {
    const ts1 = '2026-10-01T12:00:01.000Z';
    const ts2 = '2026-10-01T12:00:02.000Z';
    const ts3 = '2026-10-01T12:00:03.000Z';

    const hash1 = computeRecordHash({
      sequenceNumber: 1,
      eventType: 'POLICY_PUBLISHED',
      actorId: 'ciso',
      timestamp: ts1,
      payload: { policyId: 'cis-linux' },
      prevHash: GENESIS_HASH
    });

    const hash2 = computeRecordHash({
      sequenceNumber: 2,
      eventType: 'SCAN_TRIGGERED',
      actorId: 'system',
      timestamp: ts2,
      payload: { scanId: 'scan-1' },
      prevHash: hash1
    });

    const hash3 = computeRecordHash({
      sequenceNumber: 3,
      eventType: 'FINDING_CREATED',
      actorId: 'evaluator',
      timestamp: ts3,
      payload: { findingId: 'find-1', severity: 'HIGH' },
      prevHash: hash2
    });

    const mockRecords = [
      { sequence_number: 1, event_type: 'POLICY_PUBLISHED', actor_id: 'ciso', timestamp: ts1, payload: { policyId: 'cis-linux' }, prev_hash: GENESIS_HASH, record_hash: hash1 },
      { sequence_number: 2, event_type: 'SCAN_TRIGGERED', actor_id: 'system', timestamp: ts2, payload: { scanId: 'scan-1' }, prev_hash: hash1, record_hash: hash2 },
      { sequence_number: 3, event_type: 'FINDING_CREATED', actor_id: 'evaluator', timestamp: ts3, payload: { findingId: 'find-1', severity: 'HIGH' }, prev_hash: hash2, record_hash: hash3 }
    ];

    const originalQuery = db.pool.query.bind(db.pool);
    db.pool.query = async (text, params) => {
      return { rows: mockRecords };
    };

    try {
      const integrity = await verifyLedgerIntegrity();
      assert.equal(integrity.valid, true);
      assert.equal(integrity.totalVerified, 3);
      assert.equal(integrity.genesisHash, GENESIS_HASH);
      assert.equal(integrity.headHash, hash3);
    } finally {
      db.pool.query = originalQuery;
    }
  });

  test('verifyLedgerIntegrity detects content mutation / tampering in the chain', async () => {
    const ts1 = '2026-10-01T12:00:01.000Z';
    const hash1 = computeRecordHash({
      sequenceNumber: 1,
      eventType: 'POLICY_PUBLISHED',
      actorId: 'ciso',
      timestamp: ts1,
      payload: { policyId: 'cis-linux' },
      prevHash: GENESIS_HASH
    });

    // Tampered record: payload modified from original without recalculating record_hash
    const tamperedRecords = [
      { sequence_number: 1, event_type: 'POLICY_PUBLISHED', actor_id: 'ciso', timestamp: ts1, payload: { policyId: 'tampered-policy' }, prev_hash: GENESIS_HASH, record_hash: hash1 }
    ];

    const originalQuery = db.pool.query.bind(db.pool);
    db.pool.query = async () => ({ rows: tamperedRecords });

    try {
      const integrity = await verifyLedgerIntegrity();
      assert.equal(integrity.valid, false);
      assert.equal(integrity.brokenAtSequence, 1);
      assert.equal(integrity.reason, 'RECORD_CONTENT_MUTATED_OR_TAMPERED');
    } finally {
      db.pool.query = originalQuery;
    }
  });

  test('generateAttestation exports formal compliance certificate with SHA-256 digest', async () => {
    const ts1 = '2026-10-01T12:00:01.000Z';
    const hash1 = computeRecordHash({
      sequenceNumber: 1,
      eventType: 'EXCEPTION_APPROVED',
      actorId: 'ciso_auditor',
      timestamp: ts1,
      payload: { findingId: 'f-1', approved: true },
      prevHash: GENESIS_HASH
    });

    const mockRecords = [
      { sequence_number: 1, event_type: 'EXCEPTION_APPROVED', actor_id: 'ciso_auditor', timestamp: ts1, payload: { findingId: 'f-1', approved: true }, prev_hash: GENESIS_HASH, record_hash: hash1 }
    ];

    const originalQuery = db.pool.query.bind(db.pool);
    db.pool.query = async () => ({ rows: mockRecords });

    try {
      const attestation = await generateAttestation({ framework: 'ISO-27001', auditor: 'ERNST_YOUNG_AUDIT' });
      assert.equal(attestation.framework, 'ISO-27001');
      assert.equal(attestation.auditor, 'ERNST_YOUNG_AUDIT');
      assert.equal(attestation.ledgerIntegrity, true);
      assert.equal(attestation.totalEventsAudited, 1);
      assert.ok(attestation.attestationDigest);
      assert.equal(attestation.attestationDigest.length, 64);
    } finally {
      db.pool.query = originalQuery;
    }
  });
});
