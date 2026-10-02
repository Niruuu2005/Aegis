/**
 * False Positive Suppression Engine
 * Allows SecOps teams to silence benign environment-specific deviations
 * using exact/regex matching, justifications, and mandatory expiration dates.
 * Adheres to SCM Enterprise Specification Domain 5.16.
 */

import * as db from '../db/index.js';
import { ProblemDetailsException } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('finding-service:suppression');

/**
 * Creates a new suppression rule
 * @param {Object} params
 * @param {string} params.name - Human-readable rule title
 * @param {string} [params.controlId] - Optional specific control ID (or wildcard/null)
 * @param {string} [params.assetId] - Optional specific asset UUID (or null for fleet-wide)
 * @param {string} [params.evidencePattern] - Regex pattern or substring to match in evidence
 * @param {string} params.justification - Mandatory documented reason for suppression
 * @param {string} params.createdBy - Username or email of authorizing operator
 * @param {number} [params.durationDays=90] - Lifespan of suppression in days
 * @returns {Promise<Object>} Created suppression rule
 */
export async function createSuppression({
  name,
  controlId,
  assetId,
  evidencePattern,
  justification,
  createdBy,
  durationDays = 90
}) {
  if (!name || typeof name !== 'string' || name.trim() === '') {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'name parameter is required and cannot be blank'
    });
  }

  if (!justification || typeof justification !== 'string' || justification.trim() === '') {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'justification is required for audit compliance'
    });
  }

  if (!createdBy || typeof createdBy !== 'string' || createdBy.trim() === '') {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail: 'createdBy username is required'
    });
  }

  const days = Math.max(1, Math.min(365, parseInt(durationDays, 10) || 90));
  const expiresAt = new Date(Date.now() + days * 24 * 3600 * 1000);

  // Validate regex syntax if provided
  if (evidencePattern) {
    try {
      new RegExp(evidencePattern, 'i');
    } catch (e) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-regex',
        title: 'Invalid Regex Pattern',
        status: 400,
        detail: `The provided evidencePattern regex is invalid: ${e.message}`
      });
    }
  }

  const sql = `
    INSERT INTO suppression_rules (
      name, control_id, asset_id, evidence_pattern, justification, created_by, expires_at, is_active
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
    RETURNING *
  `;

  const { rows } = await db.query(sql, [
    name.trim(),
    controlId ? controlId.trim() : null,
    assetId || null,
    evidencePattern ? evidencePattern.trim() : null,
    justification.trim(),
    createdBy.trim(),
    expiresAt.toISOString()
  ]);

  logger.info('Suppression rule created', {
    suppressionId: rows[0].id,
    name: rows[0].name,
    controlId: rows[0].control_id,
    expiresAt: rows[0].expires_at
  });

  return rows[0];
}

/**
 * Lists suppression rules with optional filtering and pagination
 */
export async function listSuppressions({
  activeOnly = false,
  assetId,
  controlId,
  limit = 50,
  offset = 0
} = {}) {
  const conditions = [];
  const params = [];

  if (activeOnly === true || activeOnly === 'true') {
    conditions.push('is_active = TRUE AND expires_at > NOW()');
  }
  if (assetId) {
    params.push(assetId);
    conditions.push(`(asset_id = $${params.length} OR asset_id IS NULL)`);
  }
  if (controlId) {
    params.push(controlId);
    conditions.push(`(control_id = $${params.length} OR control_id IS NULL OR control_id = '*')`);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const countRes = await db.query(`SELECT COUNT(*)::int as total FROM suppression_rules ${whereClause}`, params);
  const total = countRes.rows[0]?.total || 0;

  params.push(limit);
  const limitIdx = params.length;
  params.push(offset);
  const offsetIdx = params.length;

  const dataSql = `
    SELECT * FROM suppression_rules
    ${whereClause}
    ORDER BY created_at DESC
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
 * Retrieves a single suppression rule by ID
 */
export async function getSuppressionById(id) {
  const { rows } = await db.query('SELECT * FROM suppression_rules WHERE id = $1', [id]);
  return rows[0] || null;
}

/**
 * Soft deletes / deactivates a suppression rule
 */
export async function deleteSuppression(id) {
  const sql = `
    UPDATE suppression_rules
    SET is_active = FALSE, updated_at = NOW()
    WHERE id = $1
    RETURNING *
  `;
  const { rows } = await db.query(sql, [id]);
  if (!rows[0]) {
    throw new ProblemDetailsException({
      type: 'https://aegis.local/errors/not-found',
      title: 'Suppression Rule Not Found',
      status: 404,
      detail: `Suppression rule with ID ${id} was not found`
    });
  }

  logger.info('Suppression rule deactivated', { suppressionId: id });
  return rows[0];
}

/**
 * Evaluates whether an evidence failure matches an active suppression rule
 * @param {Object} params
 * @param {string} params.assetId
 * @param {string} params.controlId
 * @param {Object|string} params.evidence
 * @returns {Promise<{ isSuppressed: boolean, rule: Object|null }>}
 */
export async function evaluateSuppressionMatch({ assetId, controlId, evidence }) {
  const sql = `
    SELECT * FROM suppression_rules
    WHERE is_active = TRUE
      AND expires_at > NOW()
      AND (control_id IS NULL OR control_id = '*' OR control_id = $1)
      AND (asset_id IS NULL OR asset_id = $2)
    ORDER BY created_at DESC
  `;

  const { rows } = await db.query(sql, [controlId, assetId]);
  if (!rows || rows.length === 0) {
    return { isSuppressed: false, rule: null };
  }

  const evidenceStr = typeof evidence === 'string'
    ? evidence
    : (evidence?.stdout || evidence?.raw || JSON.stringify(evidence || {}));

  for (const rule of rows) {
    if (!rule.evidence_pattern) {
      // Unconditional suppression for this control / asset
      return { isSuppressed: true, rule };
    }

    try {
      const reg = new RegExp(rule.evidence_pattern, 'i');
      if (reg.test(evidenceStr)) {
        return { isSuppressed: true, rule };
      }
    } catch {
      // Substring fallback if regex evaluation fails
      if (evidenceStr.includes(rule.evidence_pattern)) {
        return { isSuppressed: true, rule };
      }
    }
  }

  return { isSuppressed: false, rule: null };
}
