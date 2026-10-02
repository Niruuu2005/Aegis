import { Router } from 'express';
import { AssessmentController } from '../controllers/assessmentController.js';

export const assessmentRouter = Router();

assessmentRouter.post('/', AssessmentController.trigger);
assessmentRouter.get('/', AssessmentController.list);
assessmentRouter.get('/:id', AssessmentController.getById);
assessmentRouter.get('/:id/results', AssessmentController.getResults);
assessmentRouter.post('/:id/cancel', AssessmentController.cancel);
