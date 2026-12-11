import type { AuthContext } from '../modules/auth/auth.middleware.js';
import type { TenantContext } from '../modules/organizations/organization.middleware.js';

declare global {
  namespace Express {
    interface Request {
      /** Set by `requireAuth`. Read it through `getAuthContext(req)`. */
      authContext?: AuthContext;
      /** Set by the tenant middlewares. Read it through `getTenantContext(req)`. */
      tenant?: TenantContext;
    }
  }
}

export {};
