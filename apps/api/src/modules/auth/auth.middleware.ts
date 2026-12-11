import type { Request, RequestHandler } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import { ForbiddenError, UnauthorizedError } from '../../shared/errors/app-error.js';
import type { Auth } from './auth.js';

export interface AuthContext {
  user: { id: string; email: string; name: string };
  session: { id: string; activeOrganizationId: string | null };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Resolves the Better Auth session from the request cookie. Better Auth may slide the session
 * expiry while reading it; the refreshed cookie it returns is forwarded to the client.
 */
export function createRequireAuth(auth: Auth): RequestHandler {
  return async (req, res, next) => {
    const { headers, response } = await auth.api.getSession({
      headers: fromNodeHeaders(req.headers),
      returnHeaders: true,
    });

    const cookies = headers.getSetCookie();
    if (cookies.length > 0) {
      res.append('Set-Cookie', cookies);
    }

    if (!response) {
      throw new UnauthorizedError();
    }

    req.authContext = {
      user: { id: response.user.id, email: response.user.email, name: response.user.name },
      session: {
        id: response.session.id,
        activeOrganizationId: response.session.activeOrganizationId ?? null,
      },
    };
    next();
  };
}

function requestOrigin(req: Request): string | null {
  const origin = req.get('origin');
  if (origin && origin !== 'null') {
    return origin;
  }
  const referer = req.get('referer');
  if (!referer) {
    return null;
  }
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

/**
 * CSRF defense for VELORA's own cookie-authenticated endpoints, mirroring Better Auth's check:
 * state-changing requests must come from one of Better Auth's trusted origins.
 */
export function createRequireTrustedOrigin(auth: Auth): RequestHandler {
  return async (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) {
      next();
      return;
    }

    const origin = requestOrigin(req);
    const context = await auth.$context;
    if (!origin || !context.isTrustedOrigin(origin)) {
      throw new ForbiddenError('INVALID_ORIGIN', 'Request origin is not allowed.');
    }
    next();
  };
}

export function getAuthContext(req: Request): AuthContext {
  if (!req.authContext) {
    throw new Error('requireAuth must run before handlers that read the auth context.');
  }
  return req.authContext;
}
