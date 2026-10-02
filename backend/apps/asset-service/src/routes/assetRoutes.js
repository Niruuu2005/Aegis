import { Router } from 'express';
import { AssetController } from '../controllers/assetController.js';

export const assetRouter = Router();

assetRouter.post('/', AssetController.create);
assetRouter.get('/', AssetController.list);
assetRouter.get('/:id', AssetController.getById);
assetRouter.put('/:id', AssetController.update);
assetRouter.delete('/:id', AssetController.remove);
