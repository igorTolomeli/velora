import { Router } from 'express';
import { parseInput } from '../../shared/validation.js';
import { getAuthContext } from '../auth/auth.middleware.js';
import { setActiveOrganizationSchema } from './organization.schemas.js';
import type { OrganizationService } from './organization.service.js';

/** Mounted behind `requireAuth`. Describes the signed-in user and their organization context. */
export function createMeRouter(organizations: OrganizationService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { user, session } = getAuthContext(req);
    const ref = { userId: user.id, sessionId: session.id };
    const activeOrganization = await organizations.resolveActive(ref, session.activeOrganizationId);
    const memberOrganizations = await organizations.listForUser(user.id);

    res.json({
      user,
      organizations: memberOrganizations,
      activeOrganization,
    });
  });

  router.put('/active-organization', async (req, res) => {
    const { user, session } = getAuthContext(req);
    const { organizationId } = parseInput(setActiveOrganizationSchema, req.body);
    const activeOrganization = await organizations.setActive(
      { userId: user.id, sessionId: session.id },
      organizationId,
    );
    res.json({ activeOrganization });
  });

  return router;
}
