import { Router } from 'express';
import { successResponse, ProblemDetailsException, isValidUuid } from '@aegis/contracts';
import * as auditLedgerService from '../services/auditLedgerService.js';
import { tsaNotarizationService } from '../services/tsaNotarizationService.js';

export const auditRouter = Router();

// GET /api/v1/audit/events
// Lists audit records with filtering and pagination
auditRouter.get('/events', async (req, res, next) => {
  try {
    const { event_type, actor_id, correlation_id, from, to, limit, offset } = req.query;

    const result = await auditLedgerService.listAuditEvents({
      eventType: event_type,
      actorId: actor_id,
      correlationId: correlation_id,
      from,
      to,
      limit: limit ? parseInt(limit, 10) : 50,
      offset: offset ? parseInt(offset, 10) : 0
    });

    res.status(200).json(successResponse(result.items, {
      pagination: result.pagination,
      correlationId: req.correlationId
    }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/audit/events/:id
auditRouter.get('/events/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Audit Event ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    const event = await auditLedgerService.getAuditEventById(id);
    if (!event) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Audit Event Not Found',
        status: 404,
        detail: `Audit event ${id} does not exist`
      });
    }

    res.status(200).json(successResponse(event, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/audit/events
// Appends an audit event to the cryptographic ledger
auditRouter.post('/events', async (req, res, next) => {
  try {
    const { event_type, actor_id, actor_role, payload } = req.body || {};

    if (!event_type || typeof event_type !== 'string' || event_type.trim() === '') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'event_type is required'
      });
    }

    if (!actor_id || typeof actor_id !== 'string' || actor_id.trim() === '') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'actor_id is required'
      });
    }

    const event = await auditLedgerService.recordEvent({
      eventType: event_type.trim(),
      actorId: actor_id.trim(),
      actorRole: actor_role || 'SYSTEM',
      correlationId: req.correlationId,
      payload: payload || {}
    });

    res.status(201).json(successResponse(event, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/audit/verify
// Runs cryptographic integrity verification over the entire ledger
auditRouter.get('/verify', async (req, res, next) => {
  try {
    const { from_seq, to_seq } = req.query;
    const report = await auditLedgerService.verifyLedgerIntegrity({
      fromSeq: from_seq ? parseInt(from_seq, 10) : 1,
      toSeq: to_seq ? parseInt(to_seq, 10) : undefined
    });

    res.status(200).json(successResponse(report, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/audit/attestation
// Exports cryptographic compliance attestation
auditRouter.get('/attestation', async (req, res, next) => {
  try {
    const { framework = 'SOC2', auditor } = req.query;
    const attestation = await auditLedgerService.generateAttestation({
      framework,
      auditor: auditor || 'AEGIS_SYSTEM_AUDITOR'
    });

    res.status(200).json(successResponse(attestation, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// ==========================================
// Domain 7.12: RFC 3161 Trusted Timestamping
// & Public Blockchain Attestation Endpoints
// ==========================================

// POST /api/v1/audit/notarize/rfc3161
// Notarizes the Merkle Audit Ledger root against RFC 3161 TSA and Blockchain Anchor
auditRouter.post('/notarize/rfc3161', async (req, res, next) => {
  try {
    const { auditor, blockchain_network, authority, policy_oid } = req.body || {};
    const result = await tsaNotarizationService.notarizeLedger({
      auditor: auditor || 'SYSTEM-SEC-OFFICER',
      blockchainNetwork: blockchain_network || 'ethereum-mainnet',
      authority,
      policyOid: policy_oid
    });

    res.status(201).json(successResponse(result, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/audit/notarize/verify
// Cryptographically verifies an RFC 3161 TimeStampToken against head hash
auditRouter.post('/notarize/verify', async (req, res, next) => {
  try {
    const { token_der_b64, expected_head_hash } = req.body || {};
    const result = await tsaNotarizationService.verifyNotarizationToken({
      tokenDerB64: token_der_b64,
      expectedHeadHash: expected_head_hash
    });

    res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/audit/notarize
// Lists historical RFC 3161 & Blockchain notarizations
auditRouter.get('/notarize', async (req, res, next) => {
  try {
    const { limit = 20, offset = 0 } = req.query;
    const items = await tsaNotarizationService.listNotarizations({
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10)
    });

    res.status(200).json(successResponse(items, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

