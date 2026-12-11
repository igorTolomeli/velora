import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AppError } from '../shared/errors/app-error.js';
import { errorHandler } from './error-handler.js';

function appThrowing(error: unknown) {
  const app = express();
  app.get('/boom', () => {
    throw error;
  });
  app.get('/async-boom', async () => {
    await Promise.resolve();
    throw error;
  });
  app.use(errorHandler);
  return app;
}

describe('errorHandler', () => {
  it('maps AppError to its status code and error code', async () => {
    const app = appThrowing(new AppError(409, 'CONFLICT', 'Slug already taken'));

    const response = await request(app).get('/boom');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({ error: { code: 'CONFLICT', message: 'Slug already taken' } });
  });

  it('hides internal details of unexpected errors', async () => {
    const app = appThrowing(new Error('password=secret leaked'));

    const response = await request(app).get('/boom');

    expect(response.status).toBe(500);
    expect(response.body).toEqual({
      error: { code: 'INTERNAL_SERVER_ERROR', message: 'An unexpected error occurred.' },
    });
  });

  it('handles errors thrown from async handlers', async () => {
    const app = appThrowing(new AppError(422, 'UNPROCESSABLE', 'Invalid input'));

    const response = await request(app).get('/async-boom');

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('UNPROCESSABLE');
  });
});
