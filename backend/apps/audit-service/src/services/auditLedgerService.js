/**
 * Cryptographic Tamper-Evident Audit Ledger Service
 * Implements Append-Only Merkle/Blockchain-Style SHA-256 Chaining
 */

import crypto from 'node:crypto';
import * as db from '../db/index.js';
import { createLogger } from '@aegis/logger';
import { ProblemDetailsException } from '@aegis/contracts';

const logger = createLogger('audit-service:ledger');

export const GENESIS_HASH = '0000000000000000000000000000000000000000000000000000000000000000';

/**
 * Computes canonical JSON string with recursively sorted keys
 */
export function canonicalizeJson(obj) {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalizeJson).join(',') + ']';
  }
  const sortedKeys = Object.keys(obj).sort();
  const pairs = sortedKeys.map(k => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`);
  return '{' + pairs.join(',') + '}';
}

/**
 * Computes deterministic SHA-256 record hash
 */
export function computeRecordHash({ sequenceNumber, eventType, actorId, timestamp, payload, prevHash }) {
  const normTime = typeof timestamp === 'string' ? timestamp : new Date(timestamp).toISOString();
  const canonicalPayload = canonicalizeJson(payload || {});
  const data = `${sequenceNumber}:${eventType}:${actorId}:${normTime}:${canonicalPayload}:${prevHash}`;
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Atomically appends a new audit event to the tamper-evident chain
 */
export async function recordEvent({
  eventType,
  actorId,
  actorRole = 'SYSTEM',
  correlationId = null,
  payload = {}
}) {
  if (!eventType) throw new Error('eventType is required');
  if (!actorId) throw new Error('actorId is required');

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Lock and get latest record to ensure unbroken serial chain
    const latestSql = `
      SELECT sequence_number, record_hash 
      FROM audit_events 
      ORDER BY sequence_number DESC 
      LIMIT 1 
      FOR UPDATE
    `;
    const { rows: latestRows } = await client.query(latestSql);

    let prevHash = GENESIS_HASH;
    let nextSeq = 1;

    if (latestRows.length > 0) {
      prevHash = latestRows[0].record_hash;
      nextSeq = parseInt(latestRows[0].sequence_number, 10) + 1;
    }

    const now = new Date().toISOString();
    const recordHash = computeRecordHash({
      sequenceNumber: nextSeq,
      eventType,
      actorId,
      timestamp: now,
      payload,
      prevHash
    });

    const insertSql = `
      INSERT INTO audit_events (
        sequence_number, event_type, actor_id, actor_role, 
        correlation_id, payload, timestamp, prev_hash, record_hash
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `;

    const { rows: insertedRows } = await client.query(insertSql, [
      nextSeq,
      eventType,
      actorId,
      actorRole,
      correlationId,
      JSON.stringify(payload),
      now,
      prevHash,
      recordHash
    ]);

    await client.query('COMMIT');

    logger.info('Appended audit event to cryptographic ledger', {
      sequenceNumber: nextSeq,
      eventType,
      actorId,
      recordHash
    });

    return insertedRows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    logger.error('Failed to append audit event to ledger', { error: err.message });
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Cryptographically verifies the entire ledger chain (or a sequence range)
 * Detects any data mutation, payload tampering, or sequence gaps
 */
export async function verifyLedgerIntegrity({ fromSeq = 1, toSeq } = {}) {
  let queryText = 'SELECT * FROM audit_events WHERE sequence_number >= $1';
  const params = [fromSeq];

  if (toSeq) {
    params.push(toSeq);
    queryText += ` AND sequence_number <= $2`;
  }

  queryText += ' ORDER BY sequence_number ASC';

  const { rows } = await db.query(queryText, params);

  if (rows.length === 0) {
    return {
      valid: true,
      totalVerified: 0,
      headHash: GENESIS_HASH,
      genesisHash: GENESIS_HASH,
      message: 'Ledger is empty, chain intact by definition'
    };
  }

  let expectedPrevHash = GENESIS_HASH;
  if (fromSeq > 1) {
    // Look up previous record hash
    const prevRes = await db.query(
      'SELECT record_hash FROM audit_events WHERE sequence_number = $1',
      [fromSeq - 1]
    );
    if (prevRes.rows.length > 0) {
      expectedPrevHash = prevRes.rows[0].record_hash;
    }
  }

  for (let i = 0; i < rows.length; i++) {
    const record = rows[i];
    const seq = parseInt(record.sequence_number, 10);

    // 1. Verify prev_hash matches
    if (record.prev_hash !== expectedPrevHash) {
      logger.error('Audit ledger prev_hash broken!', {
        sequence: seq,
        expectedPrevHash,
        actualPrevHash: record.prev_hash
      });
      return {
        valid: false,
        brokenAtSequence: seq,
        reason: 'BROKEN_PREV_HASH_LINK',
        expectedPrevHash,
        actualPrevHash: record.prev_hash,
        totalVerified: i
      };
    }

    // 2. Recompute record_hash
    const computedHash = computeRecordHash({
      sequenceNumber: seq,
      eventType: record.event_type,
      actorId: record.actor_id,
      timestamp: record.timestamp,
      payload: typeof record.payload === 'string' ? JSON.parse(record.payload) : record.payload,
      prevHash: record.prev_hash
    });

    if (record.record_hash !== computedHash) {
      logger.error('Audit ledger record content tampered!', {
        sequence: seq,
        storedHash: record.record_hash,
        computedHash
      });
      return {
        valid: false,
        brokenAtSequence: seq,
        reason: 'RECORD_CONTENT_MUTATED_OR_TAMPERED',
        storedHash: record.record_hash,
        computedHash,
        totalVerified: i
      };
    }

    expectedPrevHash = record.record_hash;
  }

  return {
    valid: true,
    totalVerified: rows.length,
    genesisHash: rows[0].prev_hash,
    headHash: rows[rows.length - 1].record_hash,
    verifiedRange: {
      fromSequence: parseInt(rows[0].sequence_number, 10),
      toSequence: parseInt(rows[rows.length - 1].sequence_number, 10)
    }
  };
}

/**
 * Compiles a formal cryptographic compliance attestation report
 */
export async function generateAttestation({ framework = 'SOC2', auditor = 'SYSTEM' } = {}) {
  const integrity = await verifyLedgerIntegrity();
  if (!integrity.valid) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/ledger-integrity-compromised',
      title: 'Ledger Integrity Compromised',
      status: 500,
      detail: `Cryptographic audit chain verification failed at sequence #${integrity.brokenAtSequence}: ${integrity.reason}`
    });
  }

  const attestationData = {
    framework,
    auditor,
    ledgerIntegrity: integrity.valid,
    totalEventsAudited: integrity.totalVerified,
    genesisHash: integrity.genesisHash,
    headHash: integrity.headHash,
    verifiedRange: integrity.verifiedRange || { fromSequence: 0, toSequence: 0 },
    generatedAt: new Date().toISOString()
  };

  const attestationSignature = crypto
    .createHash('sha256')
    .update(canonicalizeJson(attestationData))
    .digest('hex');

  return {
    ...attestationData,
    attestationDigest: attestationSignature
  };
}

/**
 * Lists audit events with filtering and pagination
 */
export async function listAuditEvents({
  eventType,
  actorId,
  correlationId,
  from,
  to,
  limit = 50,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (eventType) {
    params.push(eventType);
    conditions.push(`event_type = $${params.length}`);
  }
  if (actorId) {
    params.push(actorId);
    conditions.push(`actor_id = $${params.length}`);
  }
  if (correlationId) {
    params.push(correlationId);
    conditions.push(`correlation_id = $${params.length}`);
  }
  if (from) {
    params.push(new Date(from).toISOString());
    conditions.push(`timestamp >= $${params.length}`);
  }
  if (to) {
    params.push(new Date(to).toISOString());
    conditions.push(`timestamp <= $${params.length}`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countSql = `SELECT COUNT(*)::int as total FROM audit_events ${whereClause}`;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const dataSql = `
    SELECT * FROM audit_events 
    ${whereClause} 
    ORDER BY sequence_number DESC 
    LIMIT $${limitIdx} OFFSET $${offsetIdx}
  `;
  const { rows } = await db.query(dataSql, params);

  return {
    items: rows,
    pagination: {
      total,
      limit: Number(limit),
      offset: Number(offset)
    }
  };
}

/**
 * Retrieves a single audit event by ID
 */
export async function getAuditEventById(id) {
  const { rows } = await db.query('SELECT * FROM audit_events WHERE id = $1', [id]);
  return rows[0] || null;
}
