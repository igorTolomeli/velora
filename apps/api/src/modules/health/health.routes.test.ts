import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';

describe('GET /api/health', () => {
  it('returns 200 and reports all components up when the database is reachable', async () => {
    const checkDatabase = vi.fn().mockResolvedValue(undefined);
    const app = createApp({ checkDatabase });

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.body).toMatchObject({
      status: 'ok',
      checks: {
        api: { status: 'up' },
        database: { status: 'up' },
      },
    });
    expect(typeof response.body.timestamp).toBe('string');
    expect(checkDatabase).toHaveBeenCalledOnce();
  });

  it('returns 503 and reports the database down when the check fails', async () => {
    const checkDatabase = vi.fn().mockRejectedValue(new Error('connection refused'));
    const app = createApp({ checkDatabase });

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toMatchObject({
      status: 'degraded',
      checks: {
        api: { status: 'up' },
        database: { status: 'down' },
      },
    });
    expect(JSON.stringify(response.body)).not.toContain('connection refused');
  });
});
