import { Router, type RequestHandler } from 'express';
import type { PrismaClient } from '../generated/prisma/client.js';
import {
  createAssistantRouter,
  createConversationRouter,
} from '../modules/assistant/assistant.routes.js';
import { createAssistantService } from '../modules/assistant/assistant.service.js';
import type { ChatModel } from '../modules/assistant/chat-model.js';
import { createConversationService } from '../modules/assistant/conversation.service.js';
import type { Auth } from '../modules/auth/auth.js';
import { createRequireAuth, createRequireTrustedOrigin } from '../modules/auth/auth.middleware.js';
import { createLocationRouter, createServiceRouter } from '../modules/catalog/catalog.routes.js';
import { createCatalogService } from '../modules/catalog/catalog.service.js';
import { createCustomerRouter } from '../modules/customers/customer.routes.js';
import { createCustomerService } from '../modules/customers/customer.service.js';
import { createDashboardRouter } from '../modules/dashboard/dashboard.routes.js';
import { createDashboardService } from '../modules/dashboard/dashboard.service.js';
import { createHealthRouter } from '../modules/health/health.routes.js';
import type { DatabaseCheck } from '../modules/health/health.service.js';
import { createMeRouter } from '../modules/organizations/me.routes.js';
import { createTenantMiddleware } from '../modules/organizations/organization.middleware.js';
import { createOrganizationRouter } from '../modules/organizations/organization.routes.js';
import { createOrganizationService } from '../modules/organizations/organization.service.js';
import { createAppointmentService } from '../modules/scheduling/appointment.service.js';
import { createBusinessHoursService } from '../modules/scheduling/business-hours.service.js';
import {
  createAppointmentRouter,
  createAvailabilityRouter,
  createBusinessHoursRouter,
} from '../modules/scheduling/scheduling.routes.js';

export interface AccountDependencies {
  auth: Auth;
  prisma: PrismaClient;
  /** `null`/omitted when no AI provider is configured; the rest of the app still works. */
  chatModel?: ChatModel | null;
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

    // Business modules: the organization always comes from the session, never from the request.
    const businessRoute = [...protectedRoute, tenant.requireActiveOrganization];
    const customers = createCustomerService(prisma);
    const catalog = createCatalogService(prisma);
    const businessHours = createBusinessHoursService(prisma);
    const appointments = createAppointmentService(prisma, catalog, businessHours);

    router.use('/customers', ...businessRoute, createCustomerRouter(customers));
    router.use('/services', ...businessRoute, createServiceRouter(catalog));
    router.use('/locations', ...businessRoute, createLocationRouter(catalog));
    router.use('/business-hours', ...businessRoute, createBusinessHoursRouter(businessHours));
    router.use('/availability', ...businessRoute, createAvailabilityRouter(appointments));
    router.use('/appointments', ...businessRoute, createAppointmentRouter(appointments));

    const dashboard = createDashboardService(prisma);
    const conversations = createConversationService(prisma);
    const assistant = createAssistantService({
      chatModel: dependencies.accounts.chatModel ?? null,
      catalog,
      customers,
      businessHours,
      appointments,
      conversations,
    });

    router.use('/dashboard', ...businessRoute, createDashboardRouter(dashboard));
    router.use('/assistant', ...businessRoute, createAssistantRouter(assistant));
    router.use(
      '/conversations',
      ...businessRoute,
      createConversationRouter(conversations, assistant),
    );
  }

  return router;
}
