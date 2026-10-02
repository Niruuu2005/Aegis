import { query } from '../db/index.js';
import { 
  ProblemDetailsException, 
  isValidUuid, 
  ScanJobStatus, 
  ScanTriggerType 
} from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('assessment-service:assessmentService');

export class AssessmentService {
  static async triggerScan({ assetId, policyId, policyVersion = 'latest', triggerType = 'ad_hoc' } = {}, correlationId, brokerClient) {
    if (!assetId || !isValidUuid(assetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'assetId is required and must be a valid UUID.',
        correlationId
      });
    }

    if (!policyId || !isValidUuid(policyId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'policyId is required and must be a valid UUID.',
        correlationId
      });
    }

    const validTriggers = Object.values(ScanTriggerType);
    const trigger = validTriggers.includes(triggerType) ? triggerType : ScanTriggerType.AD_HOC;

    // 1. Insert scan_job in QUEUED status
    const insertSql = `
      INSERT INTO scan_jobs (asset_id, policy_id, policy_version, status, trigger_type, correlation_id)
      VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING id, asset_id, policy_id, policy_version, status, trigger_type, correlation_id, created_at, updated_at
    `;

    const res = await query(insertSql, [
      assetId,
      policyId,
      policyVersion,
      ScanJobStatus.QUEUED,
      trigger,
      correlationId
    ]);

    const job = res.rows[0];

    // 2. Publish scan job message to RabbitMQ / Broker
    if (brokerClient) {
      try {
        await brokerClient.publishJob({
          jobId: job.id,
          assetId: job.asset_id,
          policyId: job.policy_id,
          policyVersion: job.policy_version,
          triggerType: job.trigger_type,
          correlationId
        }, { correlationId });

        logger.info('Dispatched scan job onto broker queue', {
          jobId: job.id,
          assetId: job.asset_id,
          policyId: job.policy_id,
          correlationId
        });
      } catch (err) {
        logger.error('Failed to publish scan job to broker queue', {
          jobId: job.id,
          error: err.message,
          correlationId
        });
        // Update job to FAILED if queue dispatch failed
        await query('UPDATE scan_jobs SET status = $1, error_message = $2 WHERE id = $3', [
          ScanJobStatus.FAILED,
          `Broker dispatch failure: ${err.message}`,
          job.id
        ]);
        job.status = ScanJobStatus.FAILED;
      }
    }

    return job;
  }

  static async listScanJobs({ assetId, policyId, status, page = 1, limit = 20 } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10));
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10)));
    const offset = (pageNum - 1) * limitNum;

    const conditions = [];
    const params = [];

    if (assetId && isValidUuid(assetId)) {
      params.push(assetId);
      conditions.push(`asset_id = $${params.length}`);
    }

    if (policyId && isValidUuid(policyId)) {
      params.push(policyId);
      conditions.push(`policy_id = $${params.length}`);
    }

    if (status) {
      params.push(status.toUpperCase());
      conditions.push(`status = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const countSql = `SELECT COUNT(*) as total FROM scan_jobs ${whereClause}`;
    const countRes = await query(countSql, params);
    const total = parseInt(countRes.rows[0]?.total || '0', 10);

    const listSql = `
      SELECT id, asset_id, policy_id, policy_version, status, trigger_type,
             scheduled_at, started_at, completed_at, error_message, correlation_id, created_at, updated_at
      FROM scan_jobs
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${params.length + 1} OFFSET $${params.length + 2}
    `;

    params.push(limitNum, offset);
    const res = await query(listSql, params);

    return {
      jobs: res.rows,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        totalPages: Math.ceil(total / limitNum)
      }
    };
  }

  static async getScanJobById(id, correlationId) {
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Identifier',
        status: 400,
        detail: `Scan Job ID '${id}' is not a valid UUID.`,
        correlationId
      });
    }

    const res = await query(`
      SELECT sj.*, 
             sr.id as result_id, sr.total_controls, sr.passed_controls, sr.failed_controls,
             sr.errored_controls, sr.compliance_score, sr.execution_duration_ms
      FROM scan_jobs sj
      LEFT JOIN scan_results sr ON sj.id = sr.scan_job_id
      WHERE sj.id = $1
    `, [id]);

    if (res.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Scan Job Not Found',
        status: 404,
        detail: `Scan job with id '${id}' was not found.`,
        correlationId
      });
    }

    const row = res.rows[0];
    const job = {
      id: row.id,
      assetId: row.asset_id,
      policyId: row.policy_id,
      policyVersion: row.policy_version,
      status: row.status,
      triggerType: row.trigger_type,
      scheduledAt: row.scheduled_at,
      startedAt: row.started_at,
      completedAt: row.completed_at,
      errorMessage: row.error_message,
      correlationId: row.correlation_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at
    };

    if (row.result_id) {
      job.results = {
        resultId: row.result_id,
        totalControls: row.total_controls,
        passedControls: row.passed_controls,
        failedControls: row.failed_controls,
        erroredControls: row.errored_controls,
        complianceScore: parseFloat(row.compliance_score || '0.00'),
        executionDurationMs: row.execution_duration_ms
      };
    }

    return job;
  }

  static async getScanJobResults(id, correlationId) {
    const job = await this.getScanJobById(id, correlationId);

    const resultsRes = await query(`
      SELECT sr.*, 
             json_agg(
               json_build_object(
                 'id', ev.id,
                 'controlCode', ev.control_code,
                 'status', ev.status,
                 'rawOutput', ev.raw_output,
                 'exitCode', ev.exit_code,
                 'sha256Hash', ev.sha256_hash,
                 'collectedAt', ev.collected_at
               )
             ) FILTER (WHERE ev.id IS NOT NULL) as evidence_items
      FROM scan_results sr
      LEFT JOIN evidence ev ON sr.id = ev.scan_result_id
      WHERE sr.scan_job_id = $1
      GROUP BY sr.id
    `, [id]);

    return {
      job,
      summary: resultsRes.rows[0] || null,
      evidence: resultsRes.rows[0]?.evidence_items || []
    };
  }

  static async cancelScanJob(id, correlationId) {
    if (!isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Identifier',
        status: 400,
        detail: `Scan Job ID '${id}' is not a valid UUID.`,
        correlationId
      });
    }

    const jobRes = await query('SELECT id, status FROM scan_jobs WHERE id = $1', [id]);
    if (jobRes.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Scan Job Not Found',
        status: 404,
        detail: `Scan job '${id}' was not found.`,
        correlationId
      });
    }

    const currentStatus = jobRes.rows[0].status;
    if ([ScanJobStatus.COMPLETED, ScanJobStatus.FAILED, ScanJobStatus.CANCELLED].includes(currentStatus)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/conflict',
        title: 'Invalid State Transition',
        status: 409,
        detail: `Cannot cancel scan job that is already ${currentStatus}.`,
        correlationId
      });
    }

    const updated = await query(`
      UPDATE scan_jobs 
      SET status = $1, completed_at = NOW(), updated_at = NOW() 
      WHERE id = $2 
      RETURNING *
    `, [ScanJobStatus.CANCELLED, id]);

    logger.info('Cancelled scan job', { jobId: id, correlationId });
    return updated.rows[0];
  }
}
