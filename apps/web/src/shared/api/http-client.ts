const API_BASE_PATH = '/api';

export interface ApiErrorDetail {
  field: string;
  message: string;
}

export class ApiError extends Error {
  readonly status: number;
  /** Machine-readable code from the API (`{ error: { code } }`) or Better Auth (`{ code }`). */
  readonly code: string | null;
  readonly details: readonly ApiErrorDetail[];

  constructor(
    status: number,
    message: string,
    code: string | null = null,
    details: readonly ApiErrorDetail[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

interface RequestOptions {
  signal?: AbortSignal;
  acceptedErrorStatuses?: readonly number[];
}

export async function apiGet<TResponse>(
  path: string,
  { signal, acceptedErrorStatuses = [] }: RequestOptions = {},
): Promise<TResponse> {
  const response = await fetch(`${API_BASE_PATH}${path}`, {
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok && !acceptedErrorStatuses.includes(response.status)) {
    throw await toApiError(response, path);
  }

  return (await response.json()) as TResponse;
}

type MutationMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Sends a JSON request with the session cookie (same origin) and throws `ApiError` on failure. */
export async function apiSend<TResponse>(
  method: MutationMethod,
  path: string,
  body: unknown = {},
  { signal }: Pick<RequestOptions, 'signal'> = {},
): Promise<TResponse> {
  const response = await fetch(`${API_BASE_PATH}${path}`, {
    method,
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });

  if (!response.ok) {
    throw await toApiError(response, path);
  }

  const text = await response.text();
  return (text ? JSON.parse(text) : null) as TResponse;
}

async function toApiError(response: Response, path: string): Promise<ApiError> {
  const fallback = `Request to ${path} failed with status ${response.status}`;
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return new ApiError(response.status, fallback);
  }

  const source = isRecord(payload) && isRecord(payload.error) ? payload.error : payload;
  if (!isRecord(source)) {
    return new ApiError(response.status, fallback);
  }

  const code = typeof source.code === 'string' ? source.code : null;
  const message = typeof source.message === 'string' ? source.message : fallback;
  const details = Array.isArray(source.details) ? source.details.filter(isErrorDetail) : [];
  return new ApiError(response.status, message, code, details);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isErrorDetail(value: unknown): value is ApiErrorDetail {
  return isRecord(value) && typeof value.field === 'string' && typeof value.message === 'string';
}
