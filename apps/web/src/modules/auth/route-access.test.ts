import { describe, expect, it } from 'vitest';
import { AUTH_PATHS, resolveRouteAccess, type SessionStatus } from './route-access';

const render = { kind: 'render' };
const redirect = (to: string) => ({ kind: 'redirect', to });

describe('resolveRouteAccess', () => {
  it.each<[SessionStatus, string, object]>([
    ['loading', '/', { kind: 'wait' }],
    ['error', AUTH_PATHS.login, { kind: 'wait' }],

    ['unauthenticated', '/', redirect(AUTH_PATHS.login)],
    ['unauthenticated', '/clientes', redirect(AUTH_PATHS.login)],
    ['unauthenticated', AUTH_PATHS.onboarding, redirect(AUTH_PATHS.login)],
    ['unauthenticated', AUTH_PATHS.login, render],
    ['unauthenticated', AUTH_PATHS.register, render],
    ['unauthenticated', AUTH_PATHS.forgotPassword, render],
    ['unauthenticated', AUTH_PATHS.resetPassword, render],

    ['needs_onboarding', '/', redirect(AUTH_PATHS.onboarding)],
    ['needs_onboarding', AUTH_PATHS.login, redirect(AUTH_PATHS.onboarding)],
    ['needs_onboarding', AUTH_PATHS.onboarding, render],
    ['needs_onboarding', AUTH_PATHS.resetPassword, render],

    ['ready', '/', render],
    ['ready', '/agenda', render],
    ['ready', AUTH_PATHS.login, redirect('/')],
    ['ready', AUTH_PATHS.register, redirect('/')],
    ['ready', AUTH_PATHS.onboarding, redirect('/')],
    ['ready', AUTH_PATHS.resetPassword, render],
  ])('%s at %s', (status, path, expected) => {
    expect(resolveRouteAccess(status, path)).toEqual(expected);
  });
});
