import { apiGet } from '../../shared/api/http-client';
import type { HealthReport } from './health.types';

const SERVICE_UNAVAILABLE = 503;

export function fetchHealth(signal?: AbortSignal): Promise<HealthReport> {
  return apiGet<HealthReport>('/health', {
    signal,
    acceptedErrorStatuses: [SERVICE_UNAVAILABLE],
  });
}
