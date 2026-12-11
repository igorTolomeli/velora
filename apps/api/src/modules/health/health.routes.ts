import { Router } from 'express';
import { getHealthReport, type DatabaseCheck } from './health.service.js';

export function createHealthRouter(checkDatabase: DatabaseCheck): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const report = await getHealthReport(checkDatabase);
    res
      .status(report.status === 'ok' ? 200 : 503)
      .set('Cache-Control', 'no-store')
      .json(report);
  });

  return router;
}
