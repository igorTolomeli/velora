import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '../api/http-client';

export interface ApiResource<T> {
  data: T | null;
  error: unknown;
  isLoading: boolean;
  reload: () => void;
}

interface Loaded<T> {
  path: string | null;
  /** `path#version` of the request that produced this state. */
  key: string | null;
  data: T | null;
  error: unknown;
}

/**
 * Loads `path` with GET and reloads whenever it changes. Pass `null` to skip loading.
 * Responses for an outdated path are discarded; while reloading, the previous data stays visible.
 */
export function useApiResource<T>(path: string | null): ApiResource<T> {
  const [state, setState] = useState<Loaded<T>>({ path: null, key: null, data: null, error: null });
  const [version, setVersion] = useState(0);
  const requestKey = path === null ? null : `${path}#${version}`;

  useEffect(() => {
    if (path === null || requestKey === null) {
      return;
    }
    const controller = new AbortController();
    apiGet<T>(path, { signal: controller.signal })
      .then((data) => setState({ path, key: requestKey, data, error: null }))
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setState((previous) => ({
            path,
            key: requestKey,
            data: previous.path === path ? previous.data : null,
            error,
          }));
        }
      });
    return () => controller.abort();
  }, [path, requestKey]);

  const reload = useCallback(() => setVersion((value) => value + 1), []);
  const isCurrent = state.path === path;

  return {
    data: isCurrent ? state.data : null,
    error: isCurrent ? state.error : null,
    isLoading: requestKey !== null && state.key !== requestKey,
    reload,
  };
}
