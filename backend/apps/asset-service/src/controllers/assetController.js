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
}
