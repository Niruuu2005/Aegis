import { zoneRouter } from '../mesh/zoneRouter.js';
import { bandwidthLimiter } from '../limiter/bandwidthLimiter.js';
import { successResponse, ProblemDetailsException } from '@aegis/contracts';

export class MeshController {
  static getStatus(req, res, next) {
    try {
      const topology = zoneRouter.getMeshTopology();
      const throttling = bandwidthLimiter.getSubnetMetrics();
      return res.status(200).json(successResponse({
        topology,
        throttling
      }, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static register(req, res, next) {
    try {
      const { collectorId, zone, capabilities, hostname, maxConcurrency, metadata } = req.body;
      if (!collectorId) {
        throw new ProblemDetailsException({
          type: 'https://aegis.local/errors/validation',
          title: 'Validation Error',
          status: 400,
          detail: 'collectorId is required for mesh collector registration.',
          correlationId: req.correlationId
        });
      }

      const registered = zoneRouter.registerCollector({
        collectorId,
        zone,
        capabilities,
        hostname,
        maxConcurrency,
        metadata
      });

      return res.status(201).json(successResponse(registered, {
        message: 'Collector successfully registered in distributed mesh cluster',
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static heartbeat(req, res, next) {
    try {
      const { collectorId } = req.body;
      if (!collectorId) {
        throw new ProblemDetailsException({
          type: 'https://aegis.local/errors/validation',
          title: 'Validation Error',
          status: 400,
          detail: 'collectorId is required.',
          correlationId: req.correlationId
        });
      }

      const recorded = zoneRouter.recordHeartbeat(collectorId);
      if (!recorded) {
        throw new ProblemDetailsException({
          type: 'https://aegis.local/errors/not-found',
          title: 'Collector Not Registered',
          status: 404,
          detail: `Collector with id "${collectorId}" not found in mesh.`,
          correlationId: req.correlationId
        });
      }

      return res.status(200).json(successResponse({ collectorId, heartbeatRecorded: true }, {
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static getThrottling(req, res, next) {
    try {
      const metrics = bandwidthLimiter.getSubnetMetrics();
      return res.status(200).json(successResponse(metrics, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }
}
