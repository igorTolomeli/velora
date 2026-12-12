import { Router } from 'express';
import { getTenantContext } from '../organizations/organization.middleware.js';
import type { DashboardService } from './dashboard.service.js';

/** Mounted behind `requireAuth` + `requireActiveOrganization`. */
export function createDashboardRouter(dashboard: DashboardService): Router {
  const router = Router();

  router.get('/summary', async (req, res) => {
    const { organization } = getTenantContext(req);
    res.json({ summary: await dashboard.getSummary(organization) });
  });

  return router;
}
