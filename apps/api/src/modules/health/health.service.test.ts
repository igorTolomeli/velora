import { describe, expect, it } from 'vitest';
import { getHealthReport } from './health.service.js';

describe('getHealthReport', () => {
  it('marks the database down when the check exceeds the timeout', async () => {
    const neverResolves = () => new Promise<void>(() => undefined);

    const report = await getHealthReport(neverResolves, 20);

    expect(report.status).toBe('degraded');
    expect(report.checks.database.status).toBe('down');
  });
});
