import { Router } from 'express';
import { successResponse, ProblemDetailsException, isValidUuid } from '@aegis/contracts';
import * as driftService from '../services/driftService.js';

export const driftRouter = Router();

// GET /api/v1/drift
// Returns aggregate system drift rate, velocity, and counts
driftRouter.get('/', async (req, res, next) => {
  try {
    const metrics = await driftService.getSystemDriftMetrics();
    res.status(200).json(successResponse(metrics, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/assets/:id/drift
// Returns asset-specific drift analysis and granular diff against golden baseline
driftRouter.get('/assets/:id/drift', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Asset ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    const details = await driftService.getAssetDriftDetails(id);
    res.status(200).json(successResponse(details, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/assets/:id/snapshots
// Records a configuration baseline snapshot
driftRouter.post('/assets/:id/snapshots', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { raw_state, assessment_id, is_golden = false } = req.body;

    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Asset ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    if (!raw_state || typeof raw_state !== 'object') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'raw_state object is required'
      });
    }

    const snapshot = await driftService.captureSnapshot({
      assetId: id,
      assessmentId: assessment_id,
      rawState: raw_state,
      isGolden: !!is_golden
    });

    res.status(201).json(successResponse(snapshot, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});
