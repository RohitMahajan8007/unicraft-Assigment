import { Router } from 'express';
import {
  validateUrlsHandler,
  createJobHandler,
  listJobsHandler,
  getJobHandler,
  cancelJobHandler,
  deleteJobHandler,
  streamJobHandler,
  exportJobHandler,
  listCompaniesHandler,
  exportCompaniesHandler,
  getRecentLogsHandler,
} from '../controllers/jobController.js';

const router = Router();

router.post('/validate-urls', validateUrlsHandler);

router.get('/jobs', listJobsHandler);
router.post('/jobs', createJobHandler);
router.get('/jobs/:id', getJobHandler);
router.post('/jobs/:id/cancel', cancelJobHandler);
router.delete('/jobs/:id', deleteJobHandler);
router.get('/jobs/:id/stream', streamJobHandler);
router.get('/jobs/:id/export', exportJobHandler);

router.get('/companies', listCompaniesHandler);
router.get('/companies/export', exportCompaniesHandler);

router.get('/logs', getRecentLogsHandler);

export default router;
