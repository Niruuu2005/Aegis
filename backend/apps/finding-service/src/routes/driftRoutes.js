import { Router } from 'express';
import { successResponse, ProblemDetailsException, isValidUuid } from '@aegis/contracts';
import * as driftService from '../services/driftService.js';
import * as kernelWatcher from '../drift/kernelDriftWatcher.js';
import * as baselineDiscovery from '../services/baselineDiscoveryService.js';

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

// --- Real-Time Kernel File Drift Event Routes ---

// POST /api/v1/drift/events/kernel
driftRouter.post('/events/kernel', async (req, res, next) => {
  try {
    const body = req.body || {};
    const assetId = body.asset_id || body.assetId;
    const filePath = body.file_path || body.filePath;
    const syscall = body.syscall;
    const processName = body.process_name || body.processName;
    const processPid = body.process_pid || body.processPid;
    const userId = body.user_id !== undefined ? body.user_id : body.userId;
    const beforeContent = body.before_content !== undefined ? body.before_content : body.beforeContent;
    const afterContent = body.after_content !== undefined ? body.after_content : body.afterContent;
    const rawEvent = body.raw_event || body.rawEvent || {};

    if (!assetId || !isValidUuid(assetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'asset_id must be a valid UUID'
      });
    }

    const event = await kernelWatcher.processKernelEvent({
      assetId,
      filePath,
      syscall,
      processName,
      processPid,
      userId,
      eventTimestamp: body.event_timestamp || body.eventTimestamp,
      rawEvent,
      beforeContent,
      afterContent
    });

    res.status(201).json(successResponse(event, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/drift/events/kernel
driftRouter.get('/events/kernel', async (req, res, next) => {
  try {
    const rawAssetId = req.query.asset_id || req.query.assetId;
    const { severity, limit, offset } = req.query;

    if (rawAssetId && !isValidUuid(rawAssetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Asset ID',
        status: 400,
        detail: 'asset_id must be a valid UUID'
      });
    }

    const result = await kernelWatcher.listKernelEvents({
      assetId: rawAssetId,
      severity,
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

// GET /api/v1/drift/events/kernel/:id
driftRouter.get('/events/kernel/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Event ID',
        status: 400,
        detail: 'id must be a valid UUID'
      });
    }

    const event = await kernelWatcher.getKernelEventById(id);
    if (!event) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Event Not Found',
        status: 404,
        detail: `Kernel drift event ${id} does not exist`
      });
    }

    res.status(200).json(successResponse(event, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// --- Automated Baseline Discovery Routes ---

// POST /api/v1/drift/baselines/discover
driftRouter.post('/baselines/discover', async (req, res, next) => {
  try {
    const body = req.body || {};
    const assetId = body.asset_id || body.assetId;
    const referenceTarget = body.reference_target || body.referenceTarget || {};
    const rawState = body.raw_state || body.rawState;
    const benchmarkType = body.benchmark_type || body.benchmarkType || 'CIS';
    const title = body.title;

    if (!assetId || !isValidUuid(assetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'asset_id must be a valid UUID'
      });
    }

    const discovered = await baselineDiscovery.discoverBaselineFromHost({
      assetId,
      referenceTarget,
      rawState,
      benchmarkType,
      title
    });

    res.status(201).json(successResponse(discovered, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/drift/baselines
driftRouter.get('/baselines', async (req, res, next) => {
  try {
    const { limit, offset } = req.query;
    const result = await baselineDiscovery.listGoldenBaselines({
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
