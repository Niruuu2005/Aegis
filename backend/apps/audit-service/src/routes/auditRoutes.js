import { Router } from 'express';
import { successResponse, ProblemDetailsException, isValidUuid } from '@aegis/contracts';
import * as auditLedgerService from '../services/auditLedgerService.js';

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
