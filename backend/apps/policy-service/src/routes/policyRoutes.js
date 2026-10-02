import { Router } from 'express';
import { PolicyController } from '../controllers/policyController.js';

export const policyRouter = Router();

policyRouter.get('/', PolicyController.list);
policyRouter.post('/', PolicyController.create);
policyRouter.get('/:id', PolicyController.getById);
policyRouter.get('/:id/controls', PolicyController.getControls);
policyRouter.post('/:id/versions', PolicyController.createVersion);
policyRouter.post('/:id/versions/:versionId/publish', PolicyController.publishVersion);
