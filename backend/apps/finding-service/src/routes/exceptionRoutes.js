import { Router } from 'express';
import { successResponse, ProblemDetailsException, isValidUuid } from '@aegis/contracts';
import * as findingService from '../services/findingService.js';

export const exceptionRouter = Router();

// POST /api/v1/exceptions
// Creates an exception request for a finding
exceptionRouter.post('/', async (req, res, next) => {
  try {
    const { finding_id, requested_by, reason, duration_days } = req.body || {};

    if (!finding_id || !isValidUuid(finding_id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'finding_id must be a valid UUID'
      });
    }

    if (!requested_by || typeof requested_by !== 'string' || requested_by.trim() === '') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'requested_by username is required'
      });
    }

    if (!reason || typeof reason !== 'string' || reason.trim() === '') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'reason justification is required'
      });
    }

    const exception = await findingService.requestException({
      findingId: finding_id,
      requestedBy: requested_by.trim(),
      reason: reason.trim(),
      durationDays: duration_days ? parseInt(duration_days, 10) : 30
    });

    res.status(201).json(successResponse(exception, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/exceptions/:id/approve
// Approves or rejects an exception with Segregation of Duties enforcement
exceptionRouter.post('/:id/approve', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { approved_by, action = 'APPROVED', comment } = req.body || {};

    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Exception ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    if (!approved_by || typeof approved_by !== 'string' || approved_by.trim() === '') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'approved_by username is required'
      });
    }

    const decision = await findingService.decideException({
      exceptionId: id,
      approvedBy: approved_by.trim(),
      action,
      comment
    });

    res.status(200).json(successResponse(decision, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});
