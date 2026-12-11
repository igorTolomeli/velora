import type { Request, Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { normalizeForwardedProto } from './forwarded-proto.js';

function run(headers: Request['headers']) {
  const req = { headers: { ...headers } } as Request;
  const next = vi.fn();
  normalizeForwardedProto(req, {} as Response, next);
  expect(next).toHaveBeenCalledOnce();
  return req.headers['x-forwarded-proto'];
}

describe('normalizeForwardedProto', () => {
  it('keeps the first value of a chained header', () => {
    expect(run({ 'x-forwarded-proto': 'https,http' })).toBe('https');
    expect(run({ 'x-forwarded-proto': ' HTTP , https' })).toBe('http');
  });

  it('leaves single values and missing headers alone', () => {
    expect(run({ 'x-forwarded-proto': 'https' })).toBe('https');
    expect(run({})).toBeUndefined();
  });

  it('drops values that are not http or https', () => {
    expect(run({ 'x-forwarded-proto': 'javascript' })).toBeUndefined();
    expect(run({ 'x-forwarded-proto': '' })).toBeUndefined();
  });
});
