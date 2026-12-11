import { useContext } from 'react';
import { AuthContext, type AuthContextValue } from './auth-context';
import type { MemberOrganization, SessionUser } from './auth.types';

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return value;
}

export interface ActiveSession {
  user: SessionUser;
  organization: MemberOrganization;
}

/** For screens rendered only after onboarding: the signed-in user and their active organization. */
export function useActiveSession(): ActiveSession {
  const { state } = useAuth();
  if (state.status !== 'authenticated' || !state.me.activeOrganization) {
    throw new Error('useActiveSession requires a signed-in user with an active organization');
  }
  return { user: state.me.user, organization: state.me.activeOrganization };
}
