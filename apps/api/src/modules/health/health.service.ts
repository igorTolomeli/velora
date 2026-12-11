import { describeError, logger } from '../../shared/logger.js';

export type DatabaseCheck = () => Promise<void>;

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

export const DATABASE_CHECK_TIMEOUT_MS = 2_000;

function withTimeout(promise: Promise<void>, timeoutMs: number): Promise<void> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Database check timed out after ${timeoutMs}ms`)),
      timeoutMs,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function checkDatabase(
  check: DatabaseCheck,
  timeoutMs: number,
): Promise<HealthReport['checks']['database']> {
  const startedAt = performance.now();
  try {
    await withTimeout(check(), timeoutMs);
    return { status: 'up', latencyMs: Math.round(performance.now() - startedAt) };
  } catch (error) {
    logger.warn('Database health check failed', { error: describeError(error) });
    return { status: 'down', latencyMs: Math.round(performance.now() - startedAt) };
  }
}

export async function getHealthReport(
  databaseCheck: DatabaseCheck,
  timeoutMs = DATABASE_CHECK_TIMEOUT_MS,
): Promise<HealthReport> {
  const database = await checkDatabase(databaseCheck, timeoutMs);

  return {
    status: database.status === 'up' ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    checks: {
      api: { status: 'up' },
      database,
    },
  };
}
