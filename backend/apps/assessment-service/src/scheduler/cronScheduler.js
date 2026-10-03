import { query } from '../db/index.js';
import { AssessmentService } from '../services/assessmentService.js';
import { ProblemDetailsException, isValidUuid, ScanTriggerType } from '@aegis/contracts';
import { createLogger } from '@aegis/logger';

const logger = createLogger('assessment-service:cronScheduler');

/**
 * Standard 5-field Cron parser and next-run calculator.
 * Fields: minute (0-59), hour (0-23), day of month (1-31), month (1-12), day of week (0-6, 0=Sunday)
 */
export class CronScheduler {
  constructor() {
    this.pollInterval = null;
    this.isRunning = false;
  }

  /**
   * Parses a single cron field into a Set of matching integers.
   */
  static parseField(field, min, max) {
    const allowed = new Set();

    if (field === '*') {
      for (let i = min; i <= max; i++) allowed.add(i);
      return allowed;
    }

    const parts = field.split(',');
    for (const part of parts) {
      if (part.includes('/')) {
        const [range, stepStr] = part.split('/');
        const step = parseInt(stepStr, 10);
        if (isNaN(step) || step <= 0) throw new Error(`Invalid cron step: ${part}`);
        
        let start = min;
        let end = max;
        if (range !== '*') {
          if (range.includes('-')) {
            const [rStart, rEnd] = range.split('-').map(s => parseInt(s, 10));
            start = rStart;
            end = rEnd;
          } else {
            start = parseInt(range, 10);
          }
        }
        for (let i = start; i <= end; i += step) {
          if (i >= min && i <= max) allowed.add(i);
        }
      } else if (part.includes('-')) {
        const [start, end] = part.split('-').map(s => parseInt(s, 10));
        if (isNaN(start) || isNaN(end) || start > end) {
          throw new Error(`Invalid cron range: ${part}`);
        }
        for (let i = start; i <= end; i++) {
          if (i >= min && i <= max) allowed.add(i);
        }
      } else {
        const val = parseInt(part, 10);
        if (isNaN(val) || val < min || val > max) {
          throw new Error(`Invalid cron value: ${part} (must be between ${min} and ${max})`);
        }
        allowed.add(val);
      }
    }

    return allowed;
  }

  /**
   * Validates a 5-field cron expression.
   */
  static validateCronExpression(cronExpr) {
    if (!cronExpr || typeof cronExpr !== 'string') {
      return { valid: false, error: 'Cron expression must be a non-empty string' };
    }

    const parts = cronExpr.trim().split(/\s+/);
    if (parts.length !== 5) {
      return { valid: false, error: `Cron expression must contain exactly 5 fields, got ${parts.length}` };
    }

    try {
      this.parseField(parts[0], 0, 59); // minute
      this.parseField(parts[1], 0, 23); // hour
      this.parseField(parts[2], 1, 31); // day of month
      this.parseField(parts[3], 1, 12); // month
      this.parseField(parts[4], 0, 6);  // day of week
      return { valid: true };
    } catch (err) {
      return { valid: false, error: err.message };
    }
  }

  /**
   * Calculates the next execution timestamp starting from a given Date.
   */
  static calculateNextRun(cronExpr, fromDate = new Date()) {
    const validation = this.validateCronExpression(cronExpr);
    if (!validation.valid) {
      throw new Error(`Invalid cron expression "${cronExpr}": ${validation.error}`);
    }

    const [minStr, hourStr, domStr, monStr, dowStr] = cronExpr.trim().split(/\s+/);
    const validMinutes = this.parseField(minStr, 0, 59);
    const validHours = this.parseField(hourStr, 0, 23);
    const validDoms = this.parseField(domStr, 1, 31);
    const validMonths = this.parseField(monStr, 1, 12);
    const validDows = this.parseField(dowStr, 0, 6);

    const cursor = new Date(fromDate.getTime());
    cursor.setUTCSeconds(0, 0);
    // Advance by 1 minute
    cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);

    // Search up to 5 years (2,628,000 minutes) to avoid infinite loops
    const maxMinutes = 5 * 365 * 24 * 60;
    let iterations = 0;

    while (iterations < maxMinutes) {
      const month = cursor.getUTCMonth() + 1; // 1-12
      if (!validMonths.has(month)) {
        // Jump to next month start
        cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
        cursor.setUTCHours(0, 0, 0, 0);
        iterations += 60;
        continue;
      }

      const dom = cursor.getUTCDate();
      const dow = cursor.getUTCDay(); // 0-6

      const domMatch = validDoms.has(dom);
      const dowMatch = validDows.has(dow);

      // If either DOM or DOW was specified as non-wildcard, enforce matching
      const domWildcard = domStr === '*';
      const dowWildcard = dowStr === '*';

      let dayMatch = false;
      if (domWildcard && dowWildcard) {
        dayMatch = true;
      } else if (!domWildcard && !dowWildcard) {
        dayMatch = domMatch || dowMatch;
      } else {
        dayMatch = domWildcard ? dowMatch : domMatch;
      }

      if (!dayMatch) {
        cursor.setUTCDate(cursor.getUTCDate() + 1);
        cursor.setUTCHours(0, 0, 0, 0);
        iterations += 60;
        continue;
      }

      const hour = cursor.getUTCHours();
      if (!validHours.has(hour)) {
        cursor.setUTCHours(cursor.getUTCHours() + 1, 0, 0, 0);
        iterations += 60;
        continue;
      }

      const minute = cursor.getUTCMinutes();
      if (!validMinutes.has(minute)) {
        cursor.setUTCMinutes(cursor.getUTCMinutes() + 1);
        iterations++;
        continue;
      }

      // Found matching time!
      return cursor;
    }

    throw new Error('Unable to find next run time within 5 years for cron expression');
  }

  /**
   * Creates a new recurring scan schedule in assessment_db.
   */
  static async createSchedule({ name, cronExpression, policyId, assetId, networkZone = 'default', enabled = true } = {}, correlationId) {
    if (!name || typeof name !== 'string' || !name.trim()) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'Schedule name is required.',
        correlationId
      });
    }

    const validation = this.validateCronExpression(cronExpression);
    if (!validation.valid) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Invalid Cron Expression',
        status: 400,
        detail: validation.error,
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

    if (assetId && !isValidUuid(assetId)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'assetId, if provided, must be a valid UUID.',
        correlationId
      });
    }

    const nextRun = enabled ? this.calculateNextRun(cronExpression) : null;

    const sql = `
      INSERT INTO scan_schedules (name, cron_expression, policy_id, asset_id, network_zone, enabled, next_run_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const res = await query(sql, [
      name.trim(),
      cronExpression.trim(),
      policyId,
      assetId || null,
      networkZone || 'default',
      Boolean(enabled),
      nextRun
    ]);

    const created = res.rows[0];
    logger.info('Created recurring scan schedule', {
      scheduleId: created.id,
      name: created.name,
      cronExpression: created.cron_expression,
      nextRunAt: created.next_run_at
    });

    return created;
  }

  /**
   * Lists scan schedules with optional filtering.
   */
  static async listSchedules({ enabled, policyId, limit = 50, offset = 0 } = {}) {
    const conditions = [];
    const params = [];

    if (typeof enabled === 'boolean') {
      params.push(enabled);
      conditions.push(`enabled = $${params.length}`);
    }

    if (policyId && isValidUuid(policyId)) {
      params.push(policyId);
      conditions.push(`policy_id = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    params.push(parseInt(limit, 10));
    params.push(parseInt(offset, 10));

    const sql = `
      SELECT * FROM scan_schedules
      ${where}
      ORDER BY created_at DESC
      LIMIT $${params.length - 1} OFFSET $${params.length}
    `;

    const res = await query(sql, params);
    return res.rows;
  }

  /**
   * Retrieves a single schedule by ID.
   */
  static async getScheduleById(id, correlationId) {
    if (!id || !isValidUuid(id)) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/validation',
        title: 'Validation Error',
        status: 400,
        detail: 'id must be a valid UUID.',
        correlationId
      });
    }

    const res = await query('SELECT * FROM scan_schedules WHERE id = $1', [id]);
    if (res.rows.length === 0) {
      throw new ProblemDetailsException({
        type: 'https://aegis.local/errors/not-found',
        title: 'Schedule Not Found',
        status: 404,
        detail: `Scan schedule with id "${id}" does not exist.`,
        correlationId
      });
    }

    return res.rows[0];
  }

  /**
   * Updates an existing scan schedule.
   */
  static async updateSchedule(id, updates = {}, correlationId) {
    const existing = await this.getScheduleById(id, correlationId);

    const name = updates.name !== undefined ? updates.name.trim() : existing.name;
    const cron = updates.cronExpression !== undefined ? updates.cronExpression.trim() : existing.cron_expression;
    const enabled = updates.enabled !== undefined ? Boolean(updates.enabled) : existing.enabled;
    const networkZone = updates.networkZone !== undefined ? updates.networkZone : existing.network_zone;

    if (updates.cronExpression) {
      const validation = this.validateCronExpression(cron);
      if (!validation.valid) {
        throw new ProblemDetailsException({
          type: 'https://aegis.local/errors/validation',
          title: 'Invalid Cron Expression',
          status: 400,
          detail: validation.error,
          correlationId
        });
      }
    }

    let nextRun = existing.next_run_at;
    if (enabled && (!nextRun || updates.cronExpression || updates.enabled === true)) {
      nextRun = this.calculateNextRun(cron);
    } else if (!enabled) {
      nextRun = null;
    }

    const sql = `
      UPDATE scan_schedules
      SET name = $1, cron_expression = $2, network_zone = $3, enabled = $4, next_run_at = $5, updated_at = NOW()
      WHERE id = $6
      RETURNING *
    `;

    const res = await query(sql, [name, cron, networkZone, enabled, nextRun, id]);
    return res.rows[0];
  }

  /**
   * Deletes a scan schedule.
   */
  static async deleteSchedule(id, correlationId) {
    await this.getScheduleById(id, correlationId);
    await query('DELETE FROM scan_schedules WHERE id = $1', [id]);
    logger.info('Deleted scan schedule', { scheduleId: id });
    return { deleted: true, id };
  }

  /**
   * Evaluates all due schedules and dispatches scan jobs.
   */
  static async pollDueSchedules(brokerClient) {
    const now = new Date();
    const sql = `
      SELECT * FROM scan_schedules
      WHERE enabled = true AND (next_run_at IS NULL OR next_run_at <= $1)
      FOR UPDATE SKIP LOCKED
    `;

    const client = await (await import('../db/index.js')).pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query(sql, [now]);
      const dueSchedules = res.rows;

      const results = [];
      for (const schedule of dueSchedules) {
        const correlationId = `sched-${schedule.id.substring(0, 8)}-${Date.now()}`;
        logger.info(`Triggering scheduled scan sweep: ${schedule.name}`, {
          scheduleId: schedule.id,
          cronExpression: schedule.cron_expression,
          correlationId
        });

        let job = null;
        if (schedule.asset_id) {
          try {
            job = await AssessmentService.triggerScan({
              assetId: schedule.asset_id,
              policyId: schedule.policy_id,
              triggerType: ScanTriggerType.SCHEDULED
            }, correlationId, brokerClient);
          } catch (err) {
            logger.error(`Failed to trigger scan for schedule ${schedule.id}`, { error: err.message });
          }
        }

        // Calculate next run time
        const nextRun = this.calculateNextRun(schedule.cron_expression, now);
        await client.query(`
          UPDATE scan_schedules
          SET last_run_at = $1, next_run_at = $2, updated_at = NOW()
          WHERE id = $3
        `, [now, nextRun, schedule.id]);

        results.push({
          scheduleId: schedule.id,
          name: schedule.name,
          jobId: job?.id || null,
          nextRunAt: nextRun
        });
      }

      await client.query('COMMIT');
      return results;
    } catch (err) {
      await client.query('ROLLBACK');
      logger.error('Error polling due scan schedules', { error: err.message });
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Starts background recurring poller.
   */
  start(brokerClient, intervalMs = 60000) {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info(`Starting recurring cron scheduler polling loop (interval: ${intervalMs}ms)...`);

    this.pollInterval = setInterval(async () => {
      try {
        await CronScheduler.pollDueSchedules(brokerClient);
      } catch (err) {
        logger.warn('Error during cron schedule poll execution', { error: err.message });
      }
    }, intervalMs);

    if (this.pollInterval.unref) {
      this.pollInterval.unref();
    }
  }

  /**
   * Stops background poller gracefully.
   */
  stop() {
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    this.isRunning = false;
    logger.info('Stopped cron scheduler background loop.');
  }
}

export const cronScheduler = new CronScheduler();
