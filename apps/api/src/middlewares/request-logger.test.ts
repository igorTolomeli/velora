import { describe, expect, it } from 'vitest';
import { redactRequestPath } from './request-logger.js';

describe('redactRequestPath', () => {
  it('masks password reset tokens embedded in the path', () => {
    expect(
      redactRequestPath('/api/auth/reset-password/abc123TOKEN?callbackURL=http%3A%2F%2Flocalhost'),
    ).toBe('/api/auth/reset-password/[redacted]');
  });

  it('drops query strings, which may carry tokens', () => {
    expect(redactRequestPath('/api/auth/verify-email?token=secret')).toBe('/api/auth/verify-email');
  });

  it('keeps ordinary paths untouched', () => {
    expect(redactRequestPath('/api/organizations/current')).toBe('/api/organizations/current');
  });
});
