import { Router } from 'express';
import { AssetController } from '../controllers/assetController.js';

export const assetRouter = Router();

// Specialized discovery & lifecycle operations (mounted before /:id)
assetRouter.post('/discovery/cloud', AssetController.discoverCloud);
assetRouter.post('/discovery/k8s', AssetController.discoverK8s);
assetRouter.post('/discovery/appliance', AssetController.registerAppliance);
assetRouter.post('/reconcile/lifecycle', AssetController.reconcileLifecycle);
assetRouter.post('/sync/cmdb', AssetController.syncCmdb);
assetRouter.get('/sync/cmdb/history', AssetController.getCmdbSyncHistory);

// Core Asset CRUD
assetRouter.post('/', AssetController.create);
assetRouter.get('/', AssetController.list);
assetRouter.get('/:id', AssetController.getById);
assetRouter.put('/:id', AssetController.update);
assetRouter.delete('/:id', AssetController.remove);
