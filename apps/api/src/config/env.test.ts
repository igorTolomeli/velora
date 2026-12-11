import { describe, expect, it } from 'vitest';
import { loadConfig } from './env.js';

const DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';

describe('loadConfig', () => {
  it('applies defaults when optional variables are missing', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      nodeEnv: 'development',
      port: 3000,
      databaseUrl: DATABASE_URL,
    });
  });

  it('parses explicit values', () => {
    const config = loadConfig({ DATABASE_URL, NODE_ENV: 'production', PORT: '8080' });

    expect(config.nodeEnv).toBe('production');
    expect(config.port).toBe(8080);
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow('DATABASE_URL');
  });

  it.each(['abc', '0', '70000', '3000.5'])('rejects invalid PORT "%s"', (port) => {
    expect(() => loadConfig({ DATABASE_URL, PORT: port })).toThrow('Invalid PORT');
  });

  it('rejects unknown NODE_ENV values', () => {
    expect(() => loadConfig({ DATABASE_URL, NODE_ENV: 'staging' })).toThrow('Invalid NODE_ENV');
  });
});
