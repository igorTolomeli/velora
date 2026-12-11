import { useMemo, useSyncExternalStore } from 'react';

export interface HashLocation {
  /** Path without the query string, e.g. `/redefinir-senha`. */
  path: string;
  params: URLSearchParams;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

function getHash(): string {
  return window.location.hash.replace(/^#/, '') || '/';
}

export function parseHashLocation(hash: string): HashLocation {
  const queryStart = hash.indexOf('?');
  const path = queryStart === -1 ? hash : hash.slice(0, queryStart);
  const query = queryStart === -1 ? '' : hash.slice(queryStart + 1);
  return { path: path || '/', params: new URLSearchParams(query) };
}

export function useHashLocation(): HashLocation {
  const hash = useSyncExternalStore(subscribe, getHash);
  return useMemo(() => parseHashLocation(hash), [hash]);
}

/** Replaces the current history entry, so redirects do not trap the back button. */
export function replaceHashPath(path: string): void {
  window.location.replace(`#${path}`);
}
