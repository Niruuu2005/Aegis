import { Router } from 'express';
import { MeshController } from '../controllers/meshController.js';

export const meshRouter = Router();

meshRouter.get('/status', MeshController.getStatus);
meshRouter.post('/collectors/register', MeshController.register);
meshRouter.post('/collectors/heartbeat', MeshController.heartbeat);
meshRouter.get('/throttling', MeshController.getThrottling);
