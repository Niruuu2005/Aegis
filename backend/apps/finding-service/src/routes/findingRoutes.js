import { Router } from 'express';
import { successResponse, ProblemDetailsException, isValidUuid } from '@aegis/contracts';
import * as findingService from '../services/findingService.js';
import * as playbookService from '../services/remediationPlaybookService.js';
import * as suppressionService from '../services/suppressionEngine.js';
import * as attackPathAnalyzer from '../services/attackPathAnalyzer.js';

export const findingRouter = Router();

// GET /api/v1/findings
findingRouter.get('/', async (req, res, next) => {
  try {
    const rawAssetId = req.query.asset_id || req.query.assetId;
    const { severity, status, limit, offset } = req.query;
    const rawSlaBreached = req.query.sla_breached || req.query.slaBreached;
    const rawIsSuppressed = req.query.is_suppressed || req.query.isSuppressed;

    if (rawAssetId && !isValidUuid(rawAssetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Asset ID',
        status: 400,
        detail: 'asset_id parameter must be a valid UUID'
      });
    }

    const result = await findingService.listFindings({
      assetId: rawAssetId,
      severity,
      status,
      isSuppressed: rawIsSuppressed !== undefined ? (rawIsSuppressed === 'true' || rawIsSuppressed === true) : undefined,
      slaBreached: rawSlaBreached !== undefined ? rawSlaBreached === 'true' : undefined,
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

// --- Suppression Rules Routes ---

// POST /api/v1/findings/suppressions
findingRouter.post('/suppressions', async (req, res, next) => {
  try {
    const body = req.body || {};
    const name = body.name;
    const controlId = body.control_id || body.controlId;
    const assetId = body.asset_id || body.assetId;
    const evidencePattern = body.evidence_pattern || body.evidencePattern;
    const justification = body.justification;
    const createdBy = body.created_by || body.createdBy || 'operator';
    const durationDays = body.duration_days || body.durationDays;

    if (assetId && !isValidUuid(assetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Asset ID',
        status: 400,
        detail: 'asset_id must be a valid UUID'
      });
    }

    const rule = await suppressionService.createSuppression({
      name,
      controlId,
      assetId,
      evidencePattern,
      justification,
      createdBy,
      durationDays
    });

    res.status(201).json(successResponse(rule, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/findings/suppressions
findingRouter.get('/suppressions', async (req, res, next) => {
  try {
    const rawAssetId = req.query.asset_id || req.query.assetId;
    const rawControlId = req.query.control_id || req.query.controlId;
    const rawActiveOnly = req.query.active_only || req.query.activeOnly;
    const { limit, offset } = req.query;

    if (rawAssetId && !isValidUuid(rawAssetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Asset ID',
        status: 400,
        detail: 'asset_id must be a valid UUID'
      });
    }

    const result = await suppressionService.listSuppressions({
      activeOnly: rawActiveOnly !== undefined ? (rawActiveOnly === 'true' || rawActiveOnly === true) : false,
      assetId: rawAssetId,
      controlId: rawControlId,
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

// GET /api/v1/findings/suppressions/:id
findingRouter.get('/suppressions/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Suppression ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    const rule = await suppressionService.getSuppressionById(id);
    if (!rule) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Suppression Not Found',
        status: 404,
        detail: `Suppression rule ${id} does not exist`
      });
    }

    res.status(200).json(successResponse(rule, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// DELETE /api/v1/findings/suppressions/:id
findingRouter.delete('/suppressions/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Suppression ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    const deleted = await suppressionService.deleteSuppression(id);
    res.status(200).json(successResponse(deleted, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// --- Attack Path & Toxic Combination Analysis Routes ---

// POST /api/v1/findings/attack-paths/evaluate
findingRouter.post('/attack-paths/evaluate', async (req, res, next) => {
  try {
    const body = req.body || {};
    const assetId = body.assetId || body.asset_id;
    const assetMetadata = body.assetMetadata || body.asset_metadata || {};
    const cveList = body.cveList || body.cve_list || [];
    const iamRoles = body.iamRoles || body.iam_roles || [];

    if (!assetId || !isValidUuid(assetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'assetId must be a valid UUID'
      });
    }

    const evaluation = await attackPathAnalyzer.evaluateAttackPath({
      assetId,
      assetMetadata,
      cveList,
      iamRoles
    });

    res.status(200).json(successResponse(evaluation, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/findings/assets/:id/attack-paths
findingRouter.get('/assets/:id/attack-paths', async (req, res, next) => {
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

    let evaluation = await attackPathAnalyzer.getAssetAttackPath(id);
    if (!evaluation) {
      // Evaluate dynamically if no prior evaluation exists
      evaluation = await attackPathAnalyzer.evaluateAttackPath({ assetId: id });
    }

    res.status(200).json(successResponse(evaluation, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/findings/:id
findingRouter.get('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Finding ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    const finding = await findingService.getFindingById(id);
    if (!finding) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Finding Not Found',
        status: 404,
        detail: `Finding ${id} does not exist`
      });
    }

    res.status(200).json(successResponse(finding, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/findings/evaluate
// Evaluates collector evidence envelope and updates finding state
findingRouter.post('/evaluate', async (req, res, next) => {
  try {
    const {
      assetId,
      assessmentId,
      policyVersionId,
      control,
      evidence,
      assetCriticality,
      exposureLevel
    } = req.body;

    if (!assetId || !isValidUuid(assetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'assetId must be a valid UUID'
      });
    }

    if (!control || !control.id) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'control object with id is required'
      });
    }

    if (!policyVersionId || !isValidUuid(policyVersionId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation-error',
        title: 'Validation Error',
        status: 400,
        detail: 'policyVersionId must be a valid UUID'
      });
    }

    const result = await findingService.ingestScanResult({
      assetId,
      assessmentId,
      policyVersionId,
      control,
      evidence,
      assetCriticality,
      exposureLevel
    });

    res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/findings/:id/remediation-script
// Generates tri-format remediation playbook (Ansible, Bash, PowerShell)
findingRouter.get('/:id/remediation-script', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { format = 'bash', dry_run } = req.query;

    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Finding ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    const finding = await findingService.getFindingById(id);
    if (!finding) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Finding Not Found',
        status: 404,
        detail: `Finding ${id} does not exist`
      });
    }

    const isDryRun = dry_run === 'true' || dry_run === true;
    const playbook = playbookService.generateRemediationPlaybook({
      finding,
      format,
      dryRun: isDryRun
    });

    res.status(200).json(successResponse(playbook, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/findings/:id/remediate
// Executes or simulates automated remediation
findingRouter.post('/:id/remediate', async (req, res, next) => {
  try {
    const { id } = req.params;
    const { dry_run = false, format = 'bash' } = req.body || {};

    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Finding ID',
        status: 400,
        detail: 'id parameter must be a valid UUID'
      });
    }

    const finding = await findingService.getFindingById(id);
    if (!finding) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Finding Not Found',
        status: 404,
        detail: `Finding ${id} does not exist`
      });
    }

    const playbook = playbookService.generateRemediationPlaybook({
      finding,
      format,
      dryRun: !!dry_run
    });

    res.status(200).json(successResponse({
      findingId: id,
      dryRun: !!dry_run,
      status: dry_run ? 'SIMULATION_COMPLETED' : 'REMEDIATION_TRIGGERED',
      playbook,
      executedAt: new Date().toISOString()
    }, { correlationId: req.correlationId }));
  } catch (err) {
    next(err);
  }
});
