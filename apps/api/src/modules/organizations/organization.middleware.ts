import type { Request, RequestHandler } from 'express';
import { z } from 'zod';
import { ForbiddenError, NotFoundError } from '../../shared/errors/app-error.js';
import { getAuthContext } from '../auth/auth.middleware.js';
import { hasPermission, type Permission } from './organization.permissions.js';
import type { OrganizationService } from './organization.service.js';
import type { MemberOrganization } from './organization.types.js';

export interface TenantContext {
  organization: MemberOrganization;
}

const organizationIdSchema = z.uuid();

export function createTenantMiddleware(organizations: OrganizationService) {
  /** Business routes scoped to the session's active organization. Requires completed onboarding. */
  const requireActiveOrganization: RequestHandler = async (req, _res, next) => {
    const { user, session } = getAuthContext(req);
    const organization = await organizations.resolveActive(
      { userId: user.id, sessionId: session.id },
      session.activeOrganizationId,
    );
    if (!organization) {
      throw new ForbiddenError(
        'ONBOARDING_REQUIRED',
        'Create or join an organization before accessing this resource.',
      );
    }
    req.tenant = { organization };
    next();
  };

  /**
   * Routes addressing an organization explicitly (`:organizationId`). The id comes from the client,
   * so it is only trusted after confirming membership. Non-members get the same 404 as unknown ids,
   * which does not reveal whether another tenant's organization exists.
   */
  function requireOrganizationMember(param = 'organizationId'): RequestHandler {
    return async (req, _res, next) => {
      const { user } = getAuthContext(req);
      const parsed = organizationIdSchema.safeParse(req.params[param]);
      const organization = parsed.success
        ? await organizations.findForMember(user.id, parsed.data)
        : null;
      if (!organization) {
        throw new NotFoundError('Organization not found.');
      }
      req.tenant = { organization };
      next();
    };
  }

  return { requireActiveOrganization, requireOrganizationMember };
}

export function getTenantContext(req: Request): TenantContext {
  if (!req.tenant) {
    throw new Error('A tenant middleware must run before handlers that read the tenant context.');
  }
  return req.tenant;
}

export function requirePermission(permission: Permission): RequestHandler {
  return (req, _res, next) => {
    const { organization } = getTenantContext(req);
    if (!hasPermission(organization.role, permission)) {
      throw new ForbiddenError(
        'INSUFFICIENT_ROLE',
        'Your role in this organization does not allow this action.',
      );
    }
    next();
  };
}
