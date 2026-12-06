import { Router } from 'express';
import {
  listSchedulesHandler,
  createScheduleHandler,
  toggleScheduleHandler,
  triggerScheduleHandler,
  deleteScheduleHandler,
} from '../controllers/scheduleController.js';

const router = Router();

router.get('/schedules', listSchedulesHandler);
router.post('/schedules', createScheduleHandler);
router.patch('/schedules/:id/toggle', toggleScheduleHandler);
router.post('/schedules/:id/trigger', triggerScheduleHandler);
router.delete('/schedules/:id', deleteScheduleHandler);

export default router;
