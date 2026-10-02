import { PolicyService } from '../services/policyService.js';
import { successResponse } from '@aegis/contracts';

export class PolicyController {
  static async list(req, res, next) {
    try {
      const result = await PolicyService.listPolicies(req.query);
      return res.status(200).json(successResponse(result.policies, {
        pagination: result.pagination,
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static async create(req, res, next) {
    try {
      const policy = await PolicyService.createPolicy(req.body, req.correlationId);
      return res.status(201).json(successResponse(policy, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async getById(req, res, next) {
    try {
      const policy = await PolicyService.getPolicyById(req.params.id, req.correlationId);
      return res.status(200).json(successResponse(policy, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async getControls(req, res, next) {
    try {
      const controls = await PolicyService.getPolicyControls(req.params.id, {
        version: req.query.version,
        correlationId: req.correlationId
      });
      return res.status(200).json(successResponse(controls, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async createVersion(req, res, next) {
    try {
      const version = await PolicyService.createPolicyVersion(req.params.id, req.body, req.correlationId);
      return res.status(201).json(successResponse(version, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async publishVersion(req, res, next) {
    try {
      const result = await PolicyService.publishPolicyVersion(req.params.id, req.params.versionId, req.correlationId);
      return res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }
}
