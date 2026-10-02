import { Router } from 'express';
import { ScheduleController } from '../controllers/scheduleController.js';

export const scheduleRouter = Router();

scheduleRouter.post('/', ScheduleController.create);
scheduleRouter.get('/', ScheduleController.list);
scheduleRouter.get('/:id', ScheduleController.getById);
scheduleRouter.put('/:id', ScheduleController.update);
scheduleRouter.delete('/:id', ScheduleController.delete);
scheduleRouter.post('/:id/trigger', ScheduleController.trigger);
