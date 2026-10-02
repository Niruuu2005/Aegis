import { Router } from 'express';
import { successResponse, ProblemDetailsException, isValidUuid } from '@aegis/contracts';
import * as findingService from '../services/findingService.js';
import * as playbookService from '../services/remediationPlaybookService.js';

export const findingRouter = Router();

// GET /api/v1/findings
findingRouter.get('/', async (req, res, next) => {
  try {
    const { asset_id, severity, status, sla_breached, limit, offset } = req.query;

    if (asset_id && !isValidUuid(asset_id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-parameter',
        title: 'Invalid Asset ID',
        status: 400,
        detail: 'asset_id parameter must be a valid UUID'
      });
    }

    const result = await findingService.listFindings({
      assetId: asset_id,
      severity,
      status,
      slaBreached,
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
