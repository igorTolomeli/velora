import { Router } from 'express';
import { createHealthRouter } from '../modules/health/health.routes.js';
import type { DatabaseCheck } from '../modules/health/health.service.js';

export interface ApiDependencies {
  checkDatabase: DatabaseCheck;
}

export function createApiRouter(dependencies: ApiDependencies): Router {
  const router = Router();

  router.use('/health', createHealthRouter(dependencies.checkDatabase));

  return router;
}
