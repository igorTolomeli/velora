import { PrismaPg } from '@prisma/adapter-pg';
import type { Express } from 'express';
import request from 'supertest';
import { inject } from 'vitest';
import { createApp } from '../../src/app.js';
import type { AuthConfig } from '../../src/config/env.js';
import { PrismaClient } from '../../src/generated/prisma/client.js';
import type { ChatModel } from '../../src/modules/assistant/chat-model.js';
import { createAuth, type Auth } from '../../src/modules/auth/auth.js';
import type { Mailer, MailMessage } from '../../src/shared/mail/mailer.js';

export const APP_ORIGIN = 'http://localhost:5173';
export const UNTRUSTED_ORIGIN = 'https://attacker.example';
export const DEFAULT_PASSWORD = 'senha-segura-123';

export interface TestContext {
  prisma: PrismaClient;
  auth: Auth;
  app: Express;
  outbox: MailMessage[];
  mailer: { failNext: boolean };
  resetDatabase(): Promise<void>;
  close(): Promise<void>;
}

export interface TestContextOptions {
  chatModel?: ChatModel | null;
}

export function createTestContext(
  overrides: Partial<AuthConfig> = {},
  options: TestContextOptions = {},
): TestContext {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: inject('testDatabaseUrl') }),
  });
  const outbox: MailMessage[] = [];
  const mailerState = { failNext: false };
  const mailer: Mailer = {
    send: async (message) => {
      if (mailerState.failNext) {
        mailerState.failNext = false;
        throw new Error('SMTP unavailable');
      }
      outbox.push(message);
    },
  };

  const auth = createAuth({
    prisma,
    mailer,
    config: {
      secret: 'integration-test-secret-with-at-least-32-chars',
      baseUrl: APP_ORIGIN,
      trustedOrigins: [],
      trustedProxies: [],
      rateLimitEnabled: false,
      ...overrides,
    },
  });
  const app = createApp({
    checkDatabase: async () => undefined,
    accounts: { auth, prisma, chatModel: options.chatModel ?? null },
  });

  return {
    prisma,
    auth,
    app,
    outbox,
    mailer: mailerState,
    async resetDatabase() {
      outbox.length = 0;
      await prisma.$executeRawUnsafe(
        'TRUNCATE TABLE conversation_messages, appointments, conversations, business_hours, service_locations, services, locations, customers, organization_memberships, sessions, accounts, verifications, organizations, users CASCADE',
      );
    },
    close: () => prisma.$disconnect(),
  };
}

export type Agent = ReturnType<typeof request.agent>;

export interface Credentials {
  name: string;
  email: string;
  password: string;
}

export function credentials(name: string, overrides: Partial<Credentials> = {}): Credentials {
  const handle = name.toLowerCase().replace(/\s+/g, '.');
  return { name, email: `${handle}@example.com`, password: DEFAULT_PASSWORD, ...overrides };
}

export function signUp(agent: Agent, user: Credentials) {
  return agent.post('/api/auth/sign-up/email').set('Origin', APP_ORIGIN).send(user);
}

export function signIn(agent: Agent, email: string, password: string, rememberMe = true) {
  return agent
    .post('/api/auth/sign-in/email')
    .set('Origin', APP_ORIGIN)
    .send({ email, password, rememberMe });
}

/** Registers a user and returns an agent holding their session cookie. */
export async function registeredAgent(app: Express, user: Credentials): Promise<Agent> {
  const agent = request.agent(app);
  const response = await signUp(agent, user);
  if (response.status !== 200) {
    throw new Error(`Sign-up failed with ${response.status}: ${JSON.stringify(response.body)}`);
  }
  return agent;
}

export function createOrganization(agent: Agent, body: Record<string, unknown>) {
  return agent.post('/api/organizations').set('Origin', APP_ORIGIN).send(body);
}

/** Registers a user who completed onboarding; returns the agent and the organization id. */
export async function onboardedAgent(
  app: Express,
  user: Credentials,
  organizationName: string,
): Promise<{ agent: Agent; organizationId: string }> {
  const agent = await registeredAgent(app, user);
  const response = await createOrganization(agent, { name: organizationName });
  if (response.status !== 201) {
    throw new Error(`Onboarding failed with ${response.status}: ${JSON.stringify(response.body)}`);
  }
  return { agent, organizationId: response.body.organization.id as string };
}
