import { Router } from 'express';
import { PolicyController } from '../controllers/policyController.js';

export const policyRouter = Router();

// Standard Policy Catalog
policyRouter.get('/', PolicyController.list);
policyRouter.post('/', PolicyController.create);
policyRouter.post('/custom', PolicyController.createCustom);

// OPA / Rego Evaluation (Item 3.13)
policyRouter.post('/evaluate/rego', PolicyController.evaluateRego);

// SCAP / XCCDF Ingestion (Item 3.14)
policyRouter.post('/import/scap', PolicyController.importScap);

// Formal Exception & Waiver Governance (Item 3.17)
policyRouter.get('/waivers', PolicyController.listWaivers);
policyRouter.get('/waivers/check', PolicyController.checkWaiver);
policyRouter.post('/waivers', PolicyController.requestWaiver);
policyRouter.post('/waivers/:id/approve', PolicyController.approveWaiver);
policyRouter.post('/waivers/:id/revoke', PolicyController.revokeWaiver);

// Benchmark Version Drift & Comparison (Item 3.18)
policyRouter.post('/:id/compare-versions', PolicyController.compareVersions);

// Policy by ID & Versions
policyRouter.get('/:id', PolicyController.getById);
policyRouter.get('/:id/controls', PolicyController.getControls);
policyRouter.post('/:id/versions', PolicyController.createVersion);
policyRouter.post('/:id/versions/:versionId/publish', PolicyController.publishVersion);
