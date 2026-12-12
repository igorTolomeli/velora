import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';
const BETTER_AUTH_SECRET = 'a-very-long-local-secret-value-0123456789';
const REQUIRED = { DATABASE_URL, BETTER_AUTH_SECRET };

describe('loadConfig', () => {
  it('applies defaults when optional variables are missing', () => {
    expect(loadConfig(REQUIRED)).toEqual({
      nodeEnv: 'development',
      port: 3000,
      databaseUrl: DATABASE_URL,
      auth: {
        secret: BETTER_AUTH_SECRET,
        baseUrl: 'http://localhost:5173',
        trustedOrigins: [],
        trustedProxies: [],
        rateLimitEnabled: true,
      },
      mail: { from: 'VELORA <no-reply@velora.local>', smtp: null },
      assistant: {
        apiKey: null,
        model: 'gpt-6.1-terra',
        timeoutMs: 45_000,
        maxCompletionTokens: 3000,
        reasoningEffort: 'none',
      },
    });
  });

  it('parses explicit values', () => {
    const config = loadConfig({
      ...REQUIRED,
      NODE_ENV: 'production',
      PORT: '8080',
      BETTER_AUTH_URL: 'https://app.velora.com.br/',
      AUTH_TRUSTED_ORIGINS: 'https://admin.velora.com.br, https://*.trycloudflare.com',
      AUTH_TRUSTED_PROXIES: '10.0.0.0/8,172.16.0.0/12',
      AUTH_RATE_LIMIT_ENABLED: 'false',
      SMTP_HOST: 'smtp.example.com',
      SMTP_PORT: '465',
      SMTP_SECURE: 'true',
      SMTP_USER: 'mailer',
      SMTP_PASSWORD: 'mailer-password',
      MAIL_FROM: 'VELORA <contato@velora.com.br>',
    });

    expect(config.nodeEnv).toBe('production');
    expect(config.port).toBe(8080);
    expect(config.auth).toMatchObject({
      baseUrl: 'https://app.velora.com.br',
      trustedOrigins: ['https://admin.velora.com.br', 'https://*.trycloudflare.com'],
      trustedProxies: ['10.0.0.0/8', '172.16.0.0/12'],
      rateLimitEnabled: false,
    });
    expect(config.mail).toEqual({
      from: 'VELORA <contato@velora.com.br>',
      smtp: {
        host: 'smtp.example.com',
        port: 465,
        secure: true,
        user: 'mailer',
        password: 'mailer-password',
      },
    });
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadConfig({ BETTER_AUTH_SECRET })).toThrow('DATABASE_URL');
  });

  it.each(['abc', '0', '70000', '3000.5'])('rejects invalid PORT "%s"', (port) => {
    expect(() => loadConfig({ ...REQUIRED, PORT: port })).toThrow('Invalid PORT');
  });

  it('rejects unknown NODE_ENV values', () => {
    expect(() => loadConfig({ ...REQUIRED, NODE_ENV: 'staging' })).toThrow('Invalid NODE_ENV');
  });

  describe('auth', () => {
    it('requires a sufficiently long BETTER_AUTH_SECRET', () => {
      expect(() => loadConfig({ DATABASE_URL })).toThrow('BETTER_AUTH_SECRET');
      expect(() => loadConfig({ DATABASE_URL, BETTER_AUTH_SECRET: 'short' })).toThrow(
        'at least 32 characters',
      );
    });

    it('rejects the example placeholder secret in production', () => {
      expect(() =>
        loadConfig({
          DATABASE_URL,
          NODE_ENV: 'production',
          BETTER_AUTH_URL: 'https://app.velora.com.br',
          BETTER_AUTH_SECRET: 'change-me-generate-a-random-32-plus-character-secret',
        }),
      ).toThrow('placeholder');
    });

    it('requires BETTER_AUTH_URL in production', () => {
      expect(() => loadConfig({ ...REQUIRED, NODE_ENV: 'production' })).toThrow('BETTER_AUTH_URL');
    });

    it('rejects a non-http BETTER_AUTH_URL', () => {
      expect(() => loadConfig({ ...REQUIRED, BETTER_AUTH_URL: 'ftp://example.com' })).toThrow(
        'Invalid BETTER_AUTH_URL',
      );
    });

    it('rejects invalid boolean flags', () => {
      expect(() => loadConfig({ ...REQUIRED, AUTH_RATE_LIMIT_ENABLED: 'yes' })).toThrow(
        'AUTH_RATE_LIMIT_ENABLED',
      );
    });
  });

  describe('assistant', () => {
    it('parses the OpenAI settings', () => {
      const { assistant } = loadConfig({
        ...REQUIRED,
        OPENAI_API_KEY: ' sk-test-key ',
        OPENAI_MODEL: 'gpt-5',
        OPENAI_TIMEOUT_MS: '20000',
        OPENAI_MAX_COMPLETION_TOKENS: '1500',
        OPENAI_REASONING_EFFORT: 'medium',
      });
      expect(assistant).toEqual({
        apiKey: 'sk-test-key',
        model: 'gpt-5',
        timeoutMs: 20_000,
        maxCompletionTokens: 1500,
        reasoningEffort: 'medium',
      });
    });

    it('sends "none" literally and leaves the parameter out with "omit"', () => {
      expect(
        loadConfig({ ...REQUIRED, OPENAI_REASONING_EFFORT: 'none' }).assistant.reasoningEffort,
      ).toBe('none');
      expect(
        loadConfig({ ...REQUIRED, OPENAI_REASONING_EFFORT: 'omit' }).assistant.reasoningEffort,
      ).toBeNull();
    });

    it('rejects invalid values', () => {
      expect(() => loadConfig({ ...REQUIRED, OPENAI_TIMEOUT_MS: '10' })).toThrow(
        'OPENAI_TIMEOUT_MS',
      );
      expect(() => loadConfig({ ...REQUIRED, OPENAI_REASONING_EFFORT: 'turbo' })).toThrow(
        'OPENAI_REASONING_EFFORT',
      );
    });
  });

  describe('mail', () => {
    it('defaults the SMTP port and leaves credentials empty', () => {
      const { mail } = loadConfig({ ...REQUIRED, SMTP_HOST: 'mailpit' });

      expect(mail.smtp).toEqual({
        host: 'mailpit',
        port: 587,
        secure: false,
        user: undefined,
        password: undefined,
      });
    });

    it('requires SMTP_USER and SMTP_PASSWORD together', () => {
      expect(() => loadConfig({ ...REQUIRED, SMTP_HOST: 'smtp', SMTP_USER: 'only-user' })).toThrow(
        'SMTP_USER and SMTP_PASSWORD',
      );
    });
  });
});
