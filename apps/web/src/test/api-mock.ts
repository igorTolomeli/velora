import { vi } from 'vitest';
import type { MeResponse, MemberOrganization } from '../modules/auth/auth.types';

export interface RecordedRequest {
  method: string;
  path: string;
  body: unknown;
}

type Handler = (request: RecordedRequest) => Response | Promise<Response>;

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export const unauthenticated = () =>
  json(401, { error: { code: 'UNAUTHENTICATED', message: 'Authentication required.' } });

export const ORGANIZATION: MemberOrganization = {
  id: '0193b7e2-0000-7000-8000-000000000001',
  name: 'Clínica Bem-Estar',
  slug: 'clinica-bem-estar',
  type: 'health_wellness',
  timezone: 'America/Sao_Paulo',
  role: 'owner',
};

export function meResponse(
  activeOrganization: MemberOrganization | null = ORGANIZATION,
): MeResponse {
  return {
    user: { id: 'user-1', email: 'maria.souza@example.com', name: 'Maria Souza' },
    organizations: activeOrganization ? [activeOrganization] : [],
    activeOrganization,
  };
}

/**
 * Stubs `fetch` with handlers keyed by `"METHOD /api/path"`. A handler may be a function, or a
 * queue of responses consumed in order (the last one repeats). Unknown routes answer 404.
 */
export function mockApi(routes: Record<string, Handler | Handler[]>) {
  const requests: RecordedRequest[] = [];
  const queues = new Map(
    Object.entries(routes).map(([key, value]) => [
      key,
      Array.isArray(value) ? [...value] : [value],
    ]),
  );

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const path = new URL(String(input), 'http://localhost').pathname;
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined;
    const request = { method, path, body };
    requests.push(request);

    const queue = queues.get(`${method} ${path}`);
    const handler = queue && (queue.length > 1 ? queue.shift() : queue[0]);
    return handler ? handler(request) : json(404, { error: { code: 'NOT_FOUND', message: '' } });
  });

  vi.stubGlobal('fetch', fetchMock);

  return {
    requests,
    callsTo: (method: string, path: string) =>
      requests.filter((request) => request.method === method && request.path === path),
  };
}
