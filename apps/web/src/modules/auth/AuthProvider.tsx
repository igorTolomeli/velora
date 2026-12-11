import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ApiError } from '../../shared/api/http-client';
import { fetchMe, signOut as endSession } from './auth.api';
import { AuthContext, type AuthState } from './auth-context';

const UNAUTHORIZED = 401;

async function loadSession(signal?: AbortSignal): Promise<AuthState> {
  try {
    return { status: 'authenticated', me: await fetchMe(signal) };
  } catch (error) {
    if (error instanceof ApiError && error.status === UNAUTHORIZED) {
      return { status: 'unauthenticated' };
    }
    throw error;
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: 'loading' });

  useEffect(() => {
    const controller = new AbortController();
    loadSession(controller.signal).then(setState, () => {
      if (!controller.signal.aborted) {
        setState({ status: 'error' });
      }
    });
    return () => controller.abort();
  }, []);

  const refresh = useCallback(async () => {
    setState(await loadSession());
  }, []);

  const signOut = useCallback(async () => {
    let failure: unknown = null;
    try {
      await endSession();
    } catch (error) {
      failure = error;
    }
    const next = await loadSession();
    setState(next);
    if (next.status === 'authenticated') {
      throw failure ?? new Error('The session is still active.');
    }
  }, []);

  const value = useMemo(() => ({ state, refresh, signOut }), [state, refresh, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
