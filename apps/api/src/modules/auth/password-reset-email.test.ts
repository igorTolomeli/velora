import { describe, expect, it } from 'vitest';
import { buildPasswordResetLink, passwordResetEmail } from './password-reset-email.js';

const APP = 'http://localhost:5173';

function betterAuthUrl(callbackURL?: string): string {
  const query = callbackURL ? encodeURIComponent(callbackURL) : '';
  return `${APP}/api/auth/reset-password/tok?callbackURL=${query}`;
}

describe('buildPasswordResetLink', () => {
  it('links to the requested SPA route with the token', () => {
    expect(buildPasswordResetLink(betterAuthUrl(`${APP}/#/redefinir-senha`), 'abc', APP)).toBe(
      `${APP}/#/redefinir-senha?token=abc`,
    );
  });

  it('keeps the tunnel origin the request came from', () => {
    const tunnel = 'https://calm-river.trycloudflare.com/#/redefinir-senha';
    expect(buildPasswordResetLink(betterAuthUrl(tunnel), 'abc', APP)).toBe(`${tunnel}?token=abc`);
  });

  it('falls back to the app reset page and resolves relative targets', () => {
    expect(buildPasswordResetLink(betterAuthUrl(), 'abc', APP)).toBe(
      `${APP}/#/redefinir-senha?token=abc`,
    );
    expect(buildPasswordResetLink(betterAuthUrl('/#/redefinir-senha'), 'abc', APP)).toBe(
      `${APP}/#/redefinir-senha?token=abc`,
    );
  });

  it('encodes the token', () => {
    expect(buildPasswordResetLink(betterAuthUrl(), 'a+b/c', APP)).toContain('token=a%2Bb%2Fc');
  });
});

describe('passwordResetEmail', () => {
  it('addresses the user by first name and escapes HTML', () => {
    const email = passwordResetEmail({
      to: 'ana@example.com',
      name: 'Ana <b>Ribeiro</b>',
      link: `${APP}/#/redefinir-senha?token=abc&x="1"`,
    });

    expect(email.to).toBe('ana@example.com');
    expect(email.text).toContain('Olá, Ana!');
    expect(email.html).not.toContain('<b>');
    expect(email.html).toContain('token=abc&amp;x=&quot;1&quot;');
  });
});
