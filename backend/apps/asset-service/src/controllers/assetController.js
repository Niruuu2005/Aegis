import { AssetService } from '../services/assetService.js';
import { successResponse } from '@aegis/contracts';

export class AssetController {
  static async create(req, res, next) {
    try {
      const asset = await AssetService.createAsset(req.body, req.correlationId);
      return res.status(201).json(successResponse(asset, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async list(req, res, next) {
    try {
      const result = await AssetService.listAssets(req.query);
      return res.status(200).json(successResponse(result.assets, {
        pagination: result.pagination,
        correlationId: req.correlationId
      }));
    } catch (err) {
      next(err);
    }
  }

  static async getById(req, res, next) {
    try {
      const asset = await AssetService.getAssetById(req.params.id, req.correlationId);
      return res.status(200).json(successResponse(asset, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async update(req, res, next) {
    try {
      const updated = await AssetService.updateAsset(req.params.id, req.body, req.correlationId);
      return res.status(200).json(successResponse(updated, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  static async remove(req, res, next) {
    try {
      const result = await AssetService.deleteAsset(req.params.id, req.correlationId);
      return res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/assets/discovery/cloud (CSPM)
   */
  static async discoverCloud(req, res, next) {
    try {
      const result = await AssetService.discoverCloud(req.body, req.correlationId);
      return res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/assets/discovery/k8s (Kubernetes node discovery)
   */
  static async discoverK8s(req, res, next) {
    try {
      const result = await AssetService.discoverK8s(req.body, req.correlationId);
      return res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/assets/discovery/appliance (Network appliance registration)
   */
  static async registerAppliance(req, res, next) {
    try {
      const asset = await AssetService.registerAppliance(req.body, req.correlationId);
      return res.status(201).json(successResponse(asset, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/assets/reconcile/lifecycle (Ephemeral target auto-pruning)
   */
  static async reconcileLifecycle(req, res, next) {
    try {
      const result = await AssetService.reconcileLifecycle(req.body, req.correlationId);
      return res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/v1/assets/sync/cmdb (ServiceNow / Jira synchronization)
   */
  static async syncCmdb(req, res, next) {
    try {
      const result = await AssetService.syncCmdb(req.body, req.correlationId);
      return res.status(200).json(successResponse(result, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/v1/assets/sync/cmdb/history (CMDB synchronization history)
   */
  static async getCmdbSyncHistory(req, res, next) {
    try {
      const history = await AssetService.getCmdbSyncHistory(req.query.limit);
      return res.status(200).json(successResponse(history, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }
}
