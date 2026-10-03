import { query } from '../db/index.js';
import { ProblemDetailsException, isValidUuid } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('policy-service:waiverService');

/**
 * Formal Exception & Waiver Governance Service (Item 3.17)
 *
 * Implements a strict audit-governed state machine for temporary security waivers:
 * PENDING_APPROVAL -> ACTIVE_WAIVER -> EXPIRED / REVOKED
 */
export class WaiverService {
  /**
   * Submits a request for a temporary compliance waiver
   */
  static async requestWaiver(data, correlationId) {
    const { assetId, controlCode, justification, compensatingControls, requestedBy, expirationDays = 30 } = data;

    if (!assetId || !isValidUuid(assetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'A valid assetId UUID is required.',
        correlationId
      });
    }

    if (!controlCode || typeof controlCode !== 'string' || controlCode.trim().length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'controlCode is required.',
        correlationId
      });
    }

    if (!justification || typeof justification !== 'string' || justification.trim().length < 8) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'A substantive business justification (minimum 8 characters) is mandatory to request a waiver.',
        correlationId
      });
    }

    if (!compensatingControls || typeof compensatingControls !== 'string' || compensatingControls.trim().length < 8) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'Compensating security controls must be documented (minimum 8 characters) to mitigate the risk.',
        correlationId
      });
    }

    const days = Math.min(90, Math.max(1, parseInt(expirationDays, 10)));
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

    const res = await query(`
      INSERT INTO policy_waivers (
        asset_id, control_code, status, justification, compensating_controls, requested_by, expires_at
      )
      VALUES ($1, $2, 'PENDING_APPROVAL', $3, $4, $5, $6)
      RETURNING *;
    `, [
      assetId,
      controlCode.trim().toUpperCase(),
      justification.trim(),
      compensatingControls.trim(),
      requestedBy || 'security-operator',
      expiresAt
    ]);

    const waiver = res.rows[0];
    logger.info('Compliance waiver request submitted', {
      waiverId: waiver.id,
      assetId,
      controlCode,
      correlationId
    });

    return waiver;
  }

  /**
   * Approves a pending compliance waiver
   */
  static async approveWaiver(waiverId, approvedBy, correlationId) {
    if (!waiverId || !isValidUuid(waiverId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'A valid waiver UUID is required.',
        correlationId
      });
    }

    const check = await query('SELECT * FROM policy_waivers WHERE id = $1', [waiverId]);
    if (check.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Waiver Not Found',
        status: 404,
        detail: `Waiver with ID '${waiverId}' was not found.`,
        correlationId
      });
    }

    const existing = check.rows[0];
    if (existing.status !== 'PENDING_APPROVAL') {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/invalid-state',
        title: 'Invalid Waiver State',
        status: 400,
        detail: `Cannot approve waiver with status '${existing.status}'. Only PENDING_APPROVAL waivers can be approved.`,
        correlationId
      });
    }

    const res = await query(`
      UPDATE policy_waivers
      SET status = 'ACTIVE_WAIVER', approved_by = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING *;
    `, [approvedBy || 'secops-approver', waiverId]);

    const waiver = res.rows[0];
    logger.info('Compliance waiver approved', { waiverId, approvedBy, correlationId });
    return waiver;
  }

  /**
   * Revokes an active compliance waiver prematurely
   */
  static async revokeWaiver(waiverId, revokedBy, correlationId) {
    if (!waiverId || !isValidUuid(waiverId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'A valid waiver UUID is required.',
        correlationId
      });
    }

    const res = await query(`
      UPDATE policy_waivers
      SET status = 'REVOKED', updated_at = NOW()
      WHERE id = $1
      RETURNING *;
    `, [waiverId]);

    if (res.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Waiver Not Found',
        status: 404,
        detail: `Waiver with ID '${waiverId}' was not found.`,
        correlationId
      });
    }

    logger.info('Compliance waiver revoked', { waiverId, revokedBy, correlationId });
    return res.rows[0];
  }

  /**
   * Evaluates if a given control on an asset is currently covered by an active, unexpired waiver
   */
  static async checkWaiver({ assetId, controlCode }) {
    if (!assetId || !controlCode) {
      return { isWaived: false, waiver: null };
    }

    // Auto-expire any active waivers whose expires_at is past
    await query(`
      UPDATE policy_waivers
      SET status = 'EXPIRED', updated_at = NOW()
      WHERE status = 'ACTIVE_WAIVER' AND expires_at <= NOW();
    `);

    const res = await query(`
      SELECT * FROM policy_waivers
      WHERE asset_id = $1 
        AND control_code = $2 
        AND status = 'ACTIVE_WAIVER' 
        AND expires_at > NOW()
      ORDER BY expires_at DESC
      LIMIT 1;
    `, [assetId, controlCode.trim().toUpperCase()]);

    if (res.rows.length > 0) {
      return {
        isWaived: true,
        waiver: res.rows[0]
      };
    }

    return {
      isWaived: false,
      waiver: null
    };
  }

  /**
   * Lists waivers with pagination and status filters
   */
  static async listWaivers({ status, assetId, page = 1, limit = 50 } = {}) {
    // Auto-expire
    await query(`
      UPDATE policy_waivers
      SET status = 'EXPIRED', updated_at = NOW()
      WHERE status = 'ACTIVE_WAIVER' AND expires_at <= NOW();
    `);

    const conditions = [];
    const params = [];

    if (status) {
      params.push(status.toUpperCase());
      conditions.push(`status = $${params.length}`);
    }

    if (assetId && isValidUuid(assetId)) {
      params.push(assetId);
      conditions.push(`asset_id = $${params.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (Math.max(1, page) - 1) * limit;

    const res = await query(`
      SELECT * FROM policy_waivers
      ${where}
      ORDER BY created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2};
    `, [...params, limit, offset]);

    return res.rows;
  }
}
