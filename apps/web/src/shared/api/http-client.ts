const API_BASE_PATH = '/api';

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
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
    throw new ApiError(response.status, `Request to ${path} failed with status ${response.status}`);
  }

  return (await response.json()) as TResponse;
}
