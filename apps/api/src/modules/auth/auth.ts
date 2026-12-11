import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { APIError } from 'better-auth/api';
import type { AuthConfig } from '../../config/env.js';
import type { PrismaClient } from '../../generated/prisma/client.js';
import type { Mailer } from '../../shared/mail/mailer.js';
import { logger, type LogContext } from '../../shared/logger.js';
import {
  AUTH_BASE_PATH,
  EMAIL_MAX_LENGTH,
  NAME_MAX_LENGTH,
  NAME_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  RESET_PASSWORD_TOKEN_EXPIRES_IN_SECONDS,
  SESSION_EXPIRES_IN_SECONDS,
  SESSION_UPDATE_AGE_SECONDS,
} from './auth.constants.js';
import { buildPasswordResetLink, passwordResetEmail } from './password-reset-email.js';

export interface AuthDependencies {
  prisma: PrismaClient;
  config: AuthConfig;
  mailer: Mailer;
}

function normalizeName(name: unknown): string {
  const normalized = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ') : '';
  if (normalized.length < NAME_MIN_LENGTH || normalized.length > NAME_MAX_LENGTH) {
    throw APIError.from('BAD_REQUEST', {
      code: 'INVALID_NAME',
      message: `Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters.`,
    });
  }
  return normalized;
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (normalized.length > EMAIL_MAX_LENGTH) {
    throw APIError.from('BAD_REQUEST', { code: 'INVALID_EMAIL', message: 'Invalid email' });
  }
  return normalized;
}

function describeLogArgument(argument: unknown): unknown {
  return argument instanceof Error ? `${argument.name}: ${argument.message}` : argument;
}

export function createAuth({ prisma, config, mailer }: AuthDependencies) {
  return betterAuth({
    appName: 'VELORA',
    baseURL: config.baseUrl,
    basePath: AUTH_BASE_PATH,
    secret: config.secret,
    trustedOrigins: config.trustedOrigins,
    database: prismaAdapter(prisma, { provider: 'postgresql', transaction: true }),
    telemetry: { enabled: false },
    logger: {
      level: 'warn',
      log(level, message, ...args) {
        const context: LogContext | undefined =
          args.length > 0 ? { details: args.map(describeLogArgument) } : undefined;
        const write = level === 'error' ? logger.error : logger.warn;
        write(`[auth] ${message}`, context);
      },
    },
    emailAndPassword: {
      enabled: true,
      autoSignIn: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      resetPasswordTokenExpiresIn: RESET_PASSWORD_TOKEN_EXPIRES_IN_SECONDS,
      revokeSessionsOnPasswordReset: true,
      // Not awaited: the response must not reveal (by status or timing) whether the account
      // exists, so delivery failures are logged instead of returned. The token is never logged.
      sendResetPassword: async ({ user, url, token }) => {
        const link = buildPasswordResetLink(url, token, config.baseUrl);
        mailer
          .send(passwordResetEmail({ to: user.email, name: user.name, link }))
          .catch((error: unknown) => {
            logger.error('Password reset email could not be delivered', {
              userId: user.id,
              error: describeLogArgument(error),
            });
          });
      },
    },
    session: {
      expiresIn: SESSION_EXPIRES_IN_SECONDS,
      updateAge: SESSION_UPDATE_AGE_SECONDS,
      additionalFields: {
        activeOrganizationId: { type: 'string', required: false, input: false },
      },
    },
    verification: {
      storeIdentifier: 'hashed',
    },
    rateLimit: {
      enabled: config.rateLimitEnabled,
      storage: 'memory',
      window: 60,
      max: 100,
      customRules: {
        '/sign-in/email': { window: 60, max: 5 },
        '/sign-up/email': { window: 60, max: 5 },
        '/request-password-reset': { window: 300, max: 3 },
        '/reset-password': { window: 300, max: 5 },
      },
    },
    disabledPaths: ['/update-session'],
    advanced: {
      // Explicit: Better Auth otherwise skips origin validation when NODE_ENV=test.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      cookiePrefix: 'velora',
      database: { generateId: false },
      ipAddress: { trustedProxies: config.trustedProxies },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => ({
            data: { ...user, name: normalizeName(user.name), email: normalizeEmail(user.email) },
          }),
        },
        update: {
          before: async (user) => ({
            data: {
              ...user,
              ...(user.name === undefined ? {} : { name: normalizeName(user.name) }),
              ...(user.email === undefined ? {} : { email: normalizeEmail(user.email) }),
            },
          }),
        },
      },
    },
  });
}

export type Auth = ReturnType<typeof createAuth>;
