/**
 * Finding Management Service
 * Manages findings lifecycle, SLA tracking, risk calculations, and exception governance
 */

import * as db from '../db/index.js';
import { FindingStatus, ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';
import { calculateRiskScore, calculateSlaBreach } from './riskScoringService.js';
import { evaluateEvidence } from './evidenceEvaluatorService.js';
import { evaluateSuppressionMatch } from './suppressionEngine.js';

const logger = createLogger('finding-service:service');

/**
 * Ingests a single control assessment result and updates finding state
 */
export async function ingestScanResult({
  assetId,
  assessmentId,
  policyVersionId,
  control,
  evidence,
  assetCriticality = 'tier_2',
  exposureLevel = 'internal_prod'
}) {
  const evalResult = evaluateEvidence(control, evidence);
  const controlSeverity = (control.severity || 'medium').toLowerCase();

  if (evalResult.status === 'FAIL') {
    // Check if failure matches an active suppression rule
    const suppressionCheck = await evaluateSuppressionMatch({
      assetId,
      controlId: control.id || control.control_id,
      evidence
    });

    const isSuppressed = suppressionCheck.isSuppressed;
    const initialStatus = isSuppressed ? 'SUPPRESSED' : 'OPEN';
    const riskScore = isSuppressed ? 0.0 : calculateRiskScore({
      assetCriticality,
      controlSeverity,
      exposureLevel
    });
    const slaBreachAt = calculateSlaBreach(controlSeverity);

    const sql = `
      INSERT INTO findings (
        asset_id, control_id, control_title, policy_version_id, assessment_id,
        severity, status, risk_score, evidence, remediation_guidance, sla_breach_at,
        is_suppressed, suppression_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      ON CONFLICT (asset_id, control_id, policy_version_id) 
      WHERE status IN ('OPEN', 'UNDER_REVIEW', 'EXCEPTION_GRANTED', 'FIXED_PENDING_VALIDATION')
      DO UPDATE SET
        last_observed_at = NOW(),
        evidence = EXCLUDED.evidence,
        risk_score = EXCLUDED.risk_score,
        assessment_id = EXCLUDED.assessment_id,
        is_suppressed = EXCLUDED.is_suppressed,
        suppression_id = EXCLUDED.suppression_id,
        status = CASE WHEN EXCLUDED.is_suppressed THEN 'SUPPRESSED' ELSE findings.status END,
        updated_at = NOW()
      RETURNING *
    `;

    const evidencePayload = {
      ...evidence,
      evaluation: evalResult,
      suppression: suppressionCheck.rule ? {
        suppressionId: suppressionCheck.rule.id,
        name: suppressionCheck.rule.name,
        justification: suppressionCheck.rule.justification
      } : null
    };

    const { rows } = await db.query(sql, [
      assetId,
      control.id || control.control_id,
      control.title || control.name || '',
      policyVersionId,
      assessmentId || null,
      controlSeverity.toUpperCase(),
      initialStatus,
      riskScore,
      JSON.stringify(evidencePayload),
      control.remediation_guidance || '',
      slaBreachAt.toISOString(),
      isSuppressed,
      suppressionCheck.rule?.id || null
    ]);

    logger.info('Finding created or updated from scan evaluation', {
      findingId: rows[0].id,
      controlId: control.id,
      status: rows[0].status,
      isSuppressed,
      riskScore
    });

    return { evaluation: evalResult, finding: rows[0], isSuppressed };
  } else if (evalResult.status === 'PASS') {
    // If there was an active finding, mark it resolved
    const resolveSql = `
      UPDATE findings
      SET status = 'CLOSED',
          resolved_at = NOW(),
          updated_at = NOW()
      WHERE asset_id = $1 
        AND control_id = $2 
        AND policy_version_id = $3
        AND status IN ('OPEN', 'UNDER_REVIEW', 'FIXED_PENDING_VALIDATION')
      RETURNING *
    `;
    const { rows } = await db.query(resolveSql, [
      assetId,
      control.id || control.control_id,
      policyVersionId
    ]);

    if (rows.length > 0) {
      logger.info('Active finding resolved after passing control evaluation', {
        findingId: rows[0].id,
        controlId: control.id
      });
    }

    return { evaluation: evalResult, resolvedFinding: rows[0] || null };
  }

  return { evaluation: evalResult };
}

/**
 * Lists findings with filtering and pagination
 */
export async function listFindings({
  assetId,
  severity,
  status,
  isSuppressed,
  slaBreached,
  limit = 50,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (assetId) {
    params.push(assetId);
    conditions.push(`asset_id = $${params.length}`);
  }
  if (severity) {
    params.push(String(severity).toUpperCase());
    conditions.push(`severity = $${params.length}`);
  }
  if (status) {
    params.push(String(status).toUpperCase());
    conditions.push(`status = $${params.length}`);
  }
  if (isSuppressed !== undefined) {
    params.push(isSuppressed === 'true' || isSuppressed === true);
    conditions.push(`is_suppressed = $${params.length}`);
  }
  if (slaBreached === 'true' || slaBreached === true) {
    conditions.push(`sla_breach_at < NOW() AND status IN ('OPEN', 'UNDER_REVIEW')`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countSql = `SELECT COUNT(*)::int as total FROM findings ${whereClause}`;
  const countRes = await db.query(countSql, params);
  const total = countRes.rows[0]?.total || 0;

  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const dataSql = `
    SELECT * FROM findings 
    ${whereClause} 
    ORDER BY risk_score DESC, created_at DESC 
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
 * Retrieves a single finding by ID
 */
export async function getFindingById(id) {
  const { rows } = await db.query('SELECT * FROM findings WHERE id = $1', [id]);
  return rows[0] || null;
}

/**
 * Creates an exception request for a finding
 */
export async function requestException({ findingId, requestedBy, reason, durationDays = 30 }) {
  const finding = await getFindingById(findingId);
  if (!finding) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/not-found',
      title: 'Finding Not Found',
      status: 404,
      detail: `Finding ${findingId} does not exist`
    });
  }

  const expiresAt = new Date(Date.now() + durationDays * 24 * 3600 * 1000);
  const sql = `
    INSERT INTO exception_requests (finding_id, requested_by, reason, duration_days, expires_at, status)
    VALUES ($1, $2, $3, $4, $5, 'PENDING')
    RETURNING *
  `;
  const { rows } = await db.query(sql, [findingId, requestedBy, reason, durationDays, expiresAt.toISOString()]);
  return rows[0];
}

/**
 * Decides on an exception request (enforcing Segregation of Duties)
 */
export async function decideException({ exceptionId, approvedBy, action, comment }) {
  const { rows: reqRows } = await db.query('SELECT * FROM exception_requests WHERE id = $1', [exceptionId]);
  const req = reqRows[0];
  if (!req) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/not-found',
      title: 'Exception Request Not Found',
      status: 404,
      detail: `Exception request ${exceptionId} does not exist`
    });
  }

  // Enforce Segregation of Duties (Rule 10 & ISO/NIST controls)
  if (req.requested_by.toLowerCase() === approvedBy.toLowerCase()) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/segregation-of-duties-violation',
      title: 'Segregation of Duties Violation',
      status: 403,
      detail: `Requestor '${approvedBy}' cannot approve or reject their own exception request.`
    });
  }

  const normAction = action.toUpperCase();
  if (!['APPROVED', 'REJECTED'].includes(normAction)) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/invalid-action',
      title: 'Invalid Decision Action',
      status: 400,
      detail: `Action must be APPROVED or REJECTED, received '${action}'`
    });
  }

  // Insert approval record
  await db.query(
    'INSERT INTO exception_approvals (exception_id, approved_by, action, comment) VALUES ($1, $2, $3, $4)',
    [exceptionId, approvedBy, normAction, comment || null]
  );

  // Update request status
  await db.query('UPDATE exception_requests SET status = $1 WHERE id = $2', [normAction, exceptionId]);

  // If approved, update finding status to EXCEPTION_GRANTED
  if (normAction === 'APPROVED') {
    await db.query("UPDATE findings SET status = 'EXCEPTION_GRANTED', updated_at = NOW() WHERE id = $1", [req.finding_id]);
  }

  return {
    exceptionId,
    status: normAction,
    approvedBy,
    decidedAt: new Date().toISOString()
  };
}
