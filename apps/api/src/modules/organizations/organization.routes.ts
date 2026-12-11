import { Router } from 'express';
import { parseInput } from '../../shared/validation.js';
import { getAuthContext } from '../auth/auth.middleware.js';
import {
  getTenantContext,
  requirePermission,
  type createTenantMiddleware,
} from './organization.middleware.js';
import { createOrganizationSchema, updateOrganizationSchema } from './organization.schemas.js';
import type { OrganizationService } from './organization.service.js';

interface OrganizationRouterDependencies {
  organizations: OrganizationService;
  tenant: ReturnType<typeof createTenantMiddleware>;
}

/** Mounted behind `requireAuth`. */
export function createOrganizationRouter({
  organizations,
  tenant,
}: OrganizationRouterDependencies): Router {
  const router = Router();

  router.post('/', async (req, res) => {
    const { user, session } = getAuthContext(req);
    const input = parseInput(createOrganizationSchema, req.body);
    const organization = await organizations.createInitial(
      { userId: user.id, sessionId: session.id },
      input,
    );
    res.status(201).json({ organization });
  });

  router.get('/current', tenant.requireActiveOrganization, (req, res) => {
    res.json({ organization: getTenantContext(req).organization });
  });

  router.get(
    '/:organizationId',
    tenant.requireOrganizationMember(),
    requirePermission('organization:read'),
    (req, res) => {
      res.json({ organization: getTenantContext(req).organization });
    },
  );

  router.patch(
    '/:organizationId',
    tenant.requireOrganizationMember(),
    requirePermission('organization:update'),
    async (req, res) => {
      const input = parseInput(updateOrganizationSchema, req.body);
      const organization = await organizations.update(getTenantContext(req).organization, input);
      res.json({ organization });
    },
  );

  return router;
}
