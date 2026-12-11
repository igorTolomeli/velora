export type ComponentStatus = 'up' | 'down';

export interface HealthReport {
  status: 'ok' | 'degraded';
  timestamp: string;
  uptimeSeconds: number;
  checks: {
    api: { status: 'up' };
    database: { status: ComponentStatus; latencyMs: number };
  };
}
