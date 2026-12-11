/*
 * Decides which screen a visitor may see. This only shapes the UX: every protected API endpoint
 * checks the session and organization membership on the server.
 */
import { DASHBOARD_PATH } from '../../layouts/app-shell/navigation';
import { RESET_PASSWORD_PATH } from './auth.api';

export const AUTH_PATHS = {
  login: '/entrar',
  register: '/criar-conta',
  forgotPassword: '/esqueci-a-senha',
  resetPassword: RESET_PASSWORD_PATH,
  onboarding: '/configurar-negocio',
} as const;

export type SessionStatus = 'loading' | 'error' | 'unauthenticated' | 'needs_onboarding' | 'ready';

export type RouteDecision =
  { kind: 'render' } | { kind: 'redirect'; to: string } | { kind: 'wait' };

const GUEST_PATHS: ReadonlySet<string> = new Set([
  AUTH_PATHS.login,
  AUTH_PATHS.register,
  AUTH_PATHS.forgotPassword,
]);

const RENDER: RouteDecision = { kind: 'render' };

function redirect(to: string): RouteDecision {
  return { kind: 'redirect', to };
}

export function resolveRouteAccess(status: SessionStatus, path: string): RouteDecision {
  if (status === 'loading' || status === 'error') {
    return { kind: 'wait' };
  }
  // Reset links work whether or not the visitor is signed in (a reset revokes all sessions).
  if (path === AUTH_PATHS.resetPassword) {
    return RENDER;
  }

  switch (status) {
    case 'unauthenticated':
      return GUEST_PATHS.has(path) ? RENDER : redirect(AUTH_PATHS.login);
    case 'needs_onboarding':
      return path === AUTH_PATHS.onboarding ? RENDER : redirect(AUTH_PATHS.onboarding);
    case 'ready':
      return GUEST_PATHS.has(path) || path === AUTH_PATHS.onboarding
        ? redirect(DASHBOARD_PATH)
        : RENDER;
  }
}
