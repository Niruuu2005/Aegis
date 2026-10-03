import { PolicyService } from '../services/policyService.js';
import { RegoEvaluator } from '../rego/regoEvaluator.js';
import { ScapParserService } from '../scap/scapParserService.js';
import { CustomPolicyBuilder } from '../services/customPolicyBuilder.js';
import { WaiverService } from '../services/waiverService.js';
import { BenchmarkChangeService } from '../services/benchmarkChangeService.js';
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

  // Item 3.13: OPA / Rego Policy Evaluation
  static async evaluateRego(req, res, next) {
    try {
      const { policy, input } = req.body;
      const evaluation = RegoEvaluator.evaluate(policy, input);
      return res.status(200).json(successResponse(evaluation, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  // Item 3.14: SCAP / XCCDF Benchmark XML Ingestion
  static async importScap(req, res, next) {
    try {
      const xml = typeof req.body === 'string' ? req.body : req.body.xml;
      const options = req.body.options || {};
      const result = await ScapParserService.ingestScapBenchmark(xml, options);
      return res.status(201).json(successResponse(result, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  // Item 3.16: Custom Policy Builder
  static async createCustom(req, res, next) {
    try {
      const policy = await CustomPolicyBuilder.createCustomPolicy(req.body, req.correlationId);
      return res.status(201).json(successResponse(policy, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  // Item 3.17: Formal Exception & Waiver Governance
  static async requestWaiver(req, res, next) {
    try {
      const waiver = await WaiverService.requestWaiver(req.body, req.correlationId);
      return res.status(201).json(successResponse(waiver, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async approveWaiver(req, res, next) {
    try {
      const waiver = await WaiverService.approveWaiver(req.params.id, req.body.approvedBy, req.correlationId);
      return res.status(200).json(successResponse(waiver, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async revokeWaiver(req, res, next) {
    try {
      const waiver = await WaiverService.revokeWaiver(req.params.id, req.body.revokedBy, req.correlationId);
      return res.status(200).json(successResponse(waiver, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async listWaivers(req, res, next) {
    try {
      const waivers = await WaiverService.listWaivers(req.query);
      return res.status(200).json(successResponse(waivers, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async checkWaiver(req, res, next) {
    try {
      const result = await WaiverService.checkWaiver({
        assetId: req.query.assetId,
        controlCode: req.query.controlCode
      });
      return res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  // Item 3.18: Benchmark Drift & Change Notification
  static async compareVersions(req, res, next) {
    try {
      const { baseVersion, targetVersion } = req.body;
      const report = await BenchmarkChangeService.compareVersions(
        req.params.id,
        baseVersion,
        targetVersion,
        req.app?.locals?.brokerClient
      );
      return res.status(200).json(successResponse(report, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }
}
