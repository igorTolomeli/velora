/*
 * Better Auth endpoints (served by the API under /api/auth through the Vite proxy) and the
 * VELORA account endpoints. The session lives in an HttpOnly cookie set by the API; nothing
 * here reads or stores tokens.
 */
import { apiGet, apiSend } from '../../shared/api/http-client';
import type { MeResponse, MemberOrganization, OrganizationType } from './auth.types';

export const RESET_PASSWORD_PATH = '/redefinir-senha';

export function signIn(input: { email: string; password: string; rememberMe: boolean }) {
  return apiSend<unknown>('POST', '/auth/sign-in/email', input);
}

export function signUp(input: { name: string; email: string; password: string }) {
  return apiSend<unknown>('POST', '/auth/sign-up/email', input);
}

export function signOut() {
  return apiSend<unknown>('POST', '/auth/sign-out');
}

export function requestPasswordReset(email: string) {
  return apiSend<unknown>('POST', '/auth/request-password-reset', {
    email,
    redirectTo: `${window.location.origin}/#${RESET_PASSWORD_PATH}`,
  });
}

export function resetPassword(input: { token: string; newPassword: string }) {
  return apiSend<unknown>('POST', '/auth/reset-password', input);
}

export function fetchMe(signal?: AbortSignal) {
  return apiGet<MeResponse>('/me', { signal });
}

export function createOrganization(input: { name: string; type: OrganizationType | null }) {
  return apiSend<{ organization: MemberOrganization }>('POST', '/organizations', input);
}
