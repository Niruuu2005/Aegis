import { Router } from 'express';
import { remediationService } from '../services/remediationService.js';
import { successResponse, ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('remediation-service:routes');
export const remediationRouter = Router();

/**
 * POST /api/v1/remediations/plans
 * Creates a new remediation plan from findings
 */
remediationRouter.post('/plans', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-create-${Date.now()}`;
  try {
    const plan = await remediationService.createPlan(req.body, correlationId);
    return res.status(201).json(successResponse(plan, { correlationId }));
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/remediations/plans
 * Lists remediation plans with optional asset_id and status filters
 */
remediationRouter.get('/plans', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-list-${Date.now()}`;
  try {
    const { asset_id, assetId, status, limit, offset } = req.query;
    const targetAssetId = asset_id || assetId;
    const parsedLimit = limit ? parseInt(limit, 10) : 50;
    const parsedOffset = offset ? parseInt(offset, 10) : 0;

    const plans = await remediationService.listPlans({
      assetId: targetAssetId,
      status,
      limit: parsedLimit,
      offset: parsedOffset
    });

    return res.status(200).json(successResponse(plans, {
      correlationId,
      total: plans.length,
      limit: parsedLimit,
      offset: parsedOffset
    }));
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/remediations/plans/:id
 * Retrieves full details for a single remediation plan
 */
remediationRouter.get('/plans/:id', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-get-${Date.now()}`;
  try {
    const plan = await remediationService.getPlanById(req.params.id);
    return res.status(200).json(successResponse(plan, { correlationId }));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/remediations/plans/:id/approve
 * Approves a plan for execution
 */
remediationRouter.post('/plans/:id/approve', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-approve-${Date.now()}`;
  try {
    const approvedBy = req.body?.approvedBy || req.headers['x-user-id'] || 'SecOps-Admin';
    const plan = await remediationService.approvePlan(req.params.id, { approvedBy }, correlationId);
    return res.status(200).json(successResponse(plan, { correlationId }));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/remediations/plans/:id/execute
 * Dispatches an approved plan to the execution queue
 */
remediationRouter.post('/plans/:id/execute', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-exec-${Date.now()}`;
  try {
    const bypassFreeze = req.headers['x-bypass-freeze'] === 'true';
    const plan = await remediationService.executePlan(req.params.id, correlationId, { bypassFreeze });
    return res.status(202).json(successResponse(plan, { 
      correlationId,
      status: 'DISPATCHED_TO_EXECUTION_QUEUE'
    }));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/remediations/plans/:id/rollback
 * Triggers atomic rollback using inverse script
 */
remediationRouter.post('/plans/:id/rollback', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-rollback-${Date.now()}`;
  try {
    const reason = req.body?.reason || 'Operator rollback requested';
    const plan = await remediationService.rollbackPlan(req.params.id, { reason }, correlationId);
    return res.status(200).json(successResponse(plan, { 
      correlationId,
      status: 'ROLLED_BACK'
    }));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/remediations/plans/:id/sign
 * Dual-Custodian Multi-Signature Sign-off (Domain 6.13)
 */
remediationRouter.post('/plans/:id/sign', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-sign-${Date.now()}`;
  try {
    const body = req.body || {};
    const approverId = body.approver_id || body.approverId || req.headers['x-user-id'];
    const role = body.role || 'OPERATIONS_OFFICER';
    const comment = body.comment || '';
    const signatureHash = body.signature_hash || body.signatureHash;

    const result = await remediationService.signPlanApproval({
      planId: req.params.id,
      approverId,
      role,
      comment,
      signatureHash
    });

    return res.status(200).json(successResponse(result, { correlationId }));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/remediations/plans/:id/canary
 * Staggered Canary Deployment & Automatic Health Telemetry Verification (Domain 6.14)
 */
remediationRouter.post('/plans/:id/canary', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-canary-${Date.now()}`;
  try {
    const body = req.body || {};
    const canaryPercentage = body.canary_percentage || body.canaryPercentage || 5;
    const telemetryStatus = body.telemetry_status || body.telemetryStatus || 'HEALTHY';

    await remediationService.configureCanary({
      planId: req.params.id,
      canaryPercentage
    });

    const result = await remediationService.executeCanaryRollout({
      planId: req.params.id,
      telemetryStatus
    });

    return res.status(200).json(successResponse(result, { correlationId }));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/remediations/plans/:id/verify
 * Post-Remediation Dynamic Verification Sweep (Domain 6.15)
 */
remediationRouter.post('/plans/:id/verify', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-verify-${Date.now()}`;
  try {
    const body = req.body || {};
    const verificationResult = body.verification_result || body.verificationResult || { allControlsPassed: true };

    const result = await remediationService.verifyRemediation({
      planId: req.params.id,
      verificationResult
    });

    return res.status(200).json(successResponse(result, { correlationId }));
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/v1/remediations/freeze-windows
 * Creates Enterprise Change-Freeze Blackout Window (Domain 6.16)
 */
remediationRouter.post('/freeze-windows', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-freeze-create-${Date.now()}`;
  try {
    const body = req.body || {};
    const name = body.name;
    const reason = body.reason;
    const startTime = body.start_time || body.startTime;
    const endTime = body.end_time || body.endTime;
    const createdBy = body.created_by || body.createdBy || 'SecOps-Admin';

    const window = await remediationService.createFreezeWindow({
      name,
      reason,
      startTime,
      endTime,
      createdBy
    });

    return res.status(201).json(successResponse(window, { correlationId }));
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/v1/remediations/freeze-windows
 * Lists Enterprise Change-Freeze Blackout Windows (Domain 6.16)
 */
remediationRouter.get('/freeze-windows', async (req, res, next) => {
  const correlationId = req.headers['x-correlation-id'] || `rem-freeze-list-${Date.now()}`;
  try {
    const activeOnly = req.query.active_only === 'true' || req.query.activeOnly === 'true';
    const windows = await remediationService.listFreezeWindows({ activeOnly });
    return res.status(200).json(successResponse(windows, { correlationId }));
  } catch (err) {
    next(err);
  }
});
