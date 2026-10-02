import { CronScheduler } from '../scheduler/cronScheduler.js';
import { AssessmentService } from '../services/assessmentService.js';
import { successResponse, ScanTriggerType } from '@aegis/contracts';

export class ScheduleController {
  static async create(req, res, next) {
    try {
      const schedule = await CronScheduler.createSchedule(req.body, req.correlationId);
      return res.status(201).json(successResponse(schedule, {
        message: 'Recurring scan schedule created successfully',
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const enabled = req.query.enabled !== undefined ? req.query.enabled === 'true' : undefined;
      const schedules = await CronScheduler.listSchedules({
        enabled,
        policyId: req.query.policyId,
        limit: req.query.limit,
        offset: req.query.offset
      });
      return res.status(200).json(successResponse(schedules, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async getById(req, res, next) {
    try {
      const schedule = await CronScheduler.getScheduleById(req.params.id, req.correlationId);
      return res.status(200).json(successResponse(schedule, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const updated = await CronScheduler.updateSchedule(req.params.id, req.body, req.correlationId);
      return res.status(200).json(successResponse(updated, {
        message: 'Scan schedule updated successfully',
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static async delete(req, res, next) {
    try {
      const result = await CronScheduler.deleteSchedule(req.params.id, req.correlationId);
      return res.status(200).json(successResponse(result, {
        message: 'Scan schedule deleted successfully',
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static async trigger(req, res, next) {
    try {
      const schedule = await CronScheduler.getScheduleById(req.params.id, req.correlationId);
      const brokerClient = req.app.locals.brokerClient;

      let job = null;
      if (schedule.asset_id) {
        job = await AssessmentService.triggerScan({
          assetId: schedule.asset_id,
          policyId: schedule.policy_id,
          triggerType: ScanTriggerType.SCHEDULED
        }, req.correlationId, brokerClient);
      }

      return res.status(202).json(successResponse({ schedule, job }, {
        message: 'Scheduled scan triggered manually',
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }
}
