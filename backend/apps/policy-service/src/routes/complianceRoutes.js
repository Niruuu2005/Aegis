import { Router } from 'express';
import { ComplianceController } from '../controllers/complianceController.js';

export const complianceRouter = Router();

complianceRouter.get('/matrix', ComplianceController.getMatrix);
