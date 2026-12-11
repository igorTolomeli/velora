const NODE_ENVS = ['development', 'production', 'test'] as const;

export type NodeEnv = (typeof NODE_ENVS)[number];

export interface AuthConfig {
  secret: string;
  /** Public origin of the web app. The browser reaches Better Auth through it at `/api/auth`. */
  baseUrl: string;
  /** Extra origins allowed to call state-changing endpoints (wildcards such as `https://*.trycloudflare.com`). */
  trustedOrigins: string[];
  /** Proxy IPs/CIDRs skipped when reading the client IP from `X-Forwarded-For`. */
  trustedProxies: string[];
  rateLimitEnabled: boolean;
}

export interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
}

export interface MailConfig {
  from: string;
  /** `null` when SMTP_HOST is not set: emails are then reported as failed, never as sent. */
  smtp: SmtpConfig | null;
}

export interface AppConfig {
  nodeEnv: NodeEnv;
  port: number;
  databaseUrl: string;
  auth: AuthConfig;
  mail: MailConfig;
}

const DEFAULT_PORT = 3000;
const DEFAULT_SMTP_PORT = 587;
const DEFAULT_DEV_APP_URL = 'http://localhost:5173';
const DEFAULT_MAIL_FROM = 'VELORA <no-reply@velora.local>';
const MIN_SECRET_LENGTH = 32;
const PLACEHOLDER_SECRET_MARKER = 'change-me';

function isNodeEnv(value: string): value is NodeEnv {
  return (NODE_ENVS as readonly string[]).includes(value);
}

function isBlank(value: string | undefined): value is undefined | '' {
  return value === undefined || value.trim() === '';
}

function parsePortValue(name: string, value: string | undefined, fallback: number): number {
  if (isBlank(value)) {
    return fallback;
  }

  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`Invalid ${name} "${value}". Expected an integer between 1 and 65535.`);
  }
  return port;
}

function parseBoolean(name: string, value: string | undefined, fallback: boolean): boolean {
  if (isBlank(value)) {
    return fallback;
  }
  if (value === 'true') {
    return true;
  }
  if (value === 'false') {
    return false;
  }
  throw new Error(`Invalid ${name} "${value}". Expected "true" or "false".`);
}

function parseList(value: string | undefined): string[] {
  if (isBlank(value)) {
    return [];
  }
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

function parseOrigin(name: string, value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Invalid ${name} "${value}". Expected an absolute http(s) URL.`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Invalid ${name} "${value}". Expected an absolute http(s) URL.`);
  }
  return url.origin;
}

function parseAuthConfig(source: NodeJS.ProcessEnv, nodeEnv: NodeEnv): AuthConfig {
  const secret = source.BETTER_AUTH_SECRET;
  if (isBlank(secret)) {
    throw new Error('Missing required environment variable BETTER_AUTH_SECRET.');
  }
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters long.`);
  }
  if (nodeEnv === 'production' && secret.includes(PLACEHOLDER_SECRET_MARKER)) {
    throw new Error('BETTER_AUTH_SECRET still contains the example placeholder value.');
  }

  const rawBaseUrl = source.BETTER_AUTH_URL;
  if (isBlank(rawBaseUrl) && nodeEnv === 'production') {
    throw new Error('Missing required environment variable BETTER_AUTH_URL.');
  }

  return {
    secret,
    baseUrl: parseOrigin('BETTER_AUTH_URL', isBlank(rawBaseUrl) ? DEFAULT_DEV_APP_URL : rawBaseUrl),
    trustedOrigins: parseList(source.AUTH_TRUSTED_ORIGINS),
    trustedProxies: parseList(source.AUTH_TRUSTED_PROXIES),
    rateLimitEnabled: parseBoolean('AUTH_RATE_LIMIT_ENABLED', source.AUTH_RATE_LIMIT_ENABLED, true),
  };
}

function parseMailConfig(source: NodeJS.ProcessEnv): MailConfig {
  const from = isBlank(source.MAIL_FROM) ? DEFAULT_MAIL_FROM : source.MAIL_FROM.trim();
  const host = source.SMTP_HOST;
  if (isBlank(host)) {
    return { from, smtp: null };
  }

  const user = isBlank(source.SMTP_USER) ? undefined : source.SMTP_USER;
  const password = isBlank(source.SMTP_PASSWORD) ? undefined : source.SMTP_PASSWORD;
  if ((user === undefined) !== (password === undefined)) {
    throw new Error('SMTP_USER and SMTP_PASSWORD must be set together.');
  }

  return {
    from,
    smtp: {
      host: host.trim(),
      port: parsePortValue('SMTP_PORT', source.SMTP_PORT, DEFAULT_SMTP_PORT),
      secure: parseBoolean('SMTP_SECURE', source.SMTP_SECURE, false),
      user,
      password,
    },
  };
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = source.NODE_ENV ?? 'development';
  if (!isNodeEnv(nodeEnv)) {
    throw new Error(`Invalid NODE_ENV "${nodeEnv}". Expected one of: ${NODE_ENVS.join(', ')}.`);
  }

  const databaseUrl = source.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('Missing required environment variable DATABASE_URL.');
  }

  return {
    nodeEnv,
    port: parsePortValue('PORT', source.PORT, DEFAULT_PORT),
    databaseUrl,
    auth: parseAuthConfig(source, nodeEnv),
    mail: parseMailConfig(source),
  };
}
