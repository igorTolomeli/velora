import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import type { Auth } from '../modules/auth/auth.js';
import { createRequireAuth, createRequireTrustedOrigin } from '../modules/auth/auth.middleware.js';
import { createHealthRouter } from '../modules/health/health.routes.js';
import type { DatabaseCheck } from '../modules/health/health.service.js';
import { createMeRouter } from '../modules/organizations/me.routes.js';
import { createTenantMiddleware } from '../modules/organizations/organization.middleware.js';
import { createOrganizationRouter } from '../modules/organizations/organization.routes.js';
import { createOrganizationService } from '../modules/organizations/organization.service.js';

export interface AccountDependencies {
  auth: Auth;
  prisma: PrismaClient;
}

export interface ApiDependencies {
  checkDatabase: DatabaseCheck;
  /** Authentication and tenant routes. Infrastructure-only tests may omit them. */
  accounts?: AccountDependencies;
}

const noStore: RequestHandler = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createApiRouter(dependencies: ApiDependencies): Router {
  const router = Router();

  router.use('/health', createHealthRouter(dependencies.checkDatabase));

  if (dependencies.accounts) {
    const { auth, prisma } = dependencies.accounts;
    const organizations = createOrganizationService(prisma);
    const tenant = createTenantMiddleware(organizations);
    const protectedRoute = [noStore, createRequireTrustedOrigin(auth), createRequireAuth(auth)];

    router.use('/me', ...protectedRoute, createMeRouter(organizations));
    router.use(
      '/organizations',
      ...protectedRoute,
      createOrganizationRouter({ organizations, tenant }),
    );
  }

  return router;
}
