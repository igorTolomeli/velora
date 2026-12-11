import { createContext } from 'react';
import type { MeResponse } from './auth.types';
import type { SessionStatus } from './route-access';

export type AuthState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'unauthenticated' }
  | { status: 'authenticated'; me: MeResponse };

export interface AuthContextValue {
  state: AuthState;
  /** Reloads the session from the API. Rejects when the API cannot be reached. */
  refresh: () => Promise<void>;
  /** Ends the session on the server. Rejects if the session is still active afterwards. */
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function toSessionStatus(state: AuthState): SessionStatus {
  if (state.status !== 'authenticated') {
    return state.status;
  }
  return state.me.activeOrganization ? 'ready' : 'needs_onboarding';
}
