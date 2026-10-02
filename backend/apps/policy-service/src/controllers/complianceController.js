import { ComplianceService } from '../services/complianceService.js';
import { successResponse } from '@aegis/contracts';

export class ComplianceController {
  static async getMatrix(req, res, next) {
    try {
      const matrix = await ComplianceService.getComplianceMatrix(req.correlationId);
      return res.status(200).json(successResponse(matrix, { correlationId: req.correlationId }));
    } catch (err) {
      next(err);
    }
  }
}
