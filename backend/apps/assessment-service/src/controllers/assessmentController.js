import { AssessmentService } from '../services/assessmentService.js';
import { successResponse } from '@aegis/contracts';

export class AssessmentController {
  static async trigger(req, res, next) {
    try {
      const brokerClient = req.app.locals.brokerClient;
      const job = await AssessmentService.triggerScan(req.body, req.correlationId, brokerClient);
      return res.status(202).json(successResponse(job, {
        message: 'Scan assessment job queued for collector dispatch',
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const result = await AssessmentService.listScanJobs(req.query);
      return res.status(200).json(successResponse(result.jobs, {
        pagination: result.pagination,
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static async getById(req, res, next) {
    try {
      const job = await AssessmentService.getScanJobById(req.params.id, req.correlationId);
      return res.status(200).json(successResponse(job, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async getResults(req, res, next) {
    try {
      const results = await AssessmentService.getScanJobResults(req.params.id, req.correlationId);
      return res.status(200).json(successResponse(results, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async cancel(req, res, next) {
    try {
      const cancelled = await AssessmentService.cancelScanJob(req.params.id, req.correlationId);
      return res.status(200).json(successResponse(cancelled, {
        message: 'Scan job cancelled successfully',
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }
}
