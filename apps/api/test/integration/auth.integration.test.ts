import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  APP_ORIGIN,
  DEFAULT_PASSWORD,
  UNTRUSTED_ORIGIN,
  createTestContext,
  credentials,
  registeredAgent,
  signIn,
  signUp,
} from './test-context.js';

const ctx = createTestContext();

beforeEach(() => ctx.resetDatabase());
afterAll(() => ctx.close());

function sessionCookie(setCookie: string[] | string | undefined): string | undefined {
  const cookies = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  return cookies.find((cookie) => cookie.startsWith('velora.session_token='));
}

function extractToken(link: string): string {
  const token = new URL(link.replace('/#/', '/')).searchParams.get('token');
  if (!token) {
    throw new Error(`No token in ${link}`);
  }
  return token;
}

function linkFrom(text: string): string {
  const match = /https?:\/\/\S+/.exec(text);
  if (!match) {
    throw new Error('No link in email body');
  }
  return match[0];
}

describe('registration', () => {
  it('creates the user with a normalized email, a hashed password and a session cookie', async () => {
    const agent = request.agent(ctx.app);

    const response = await signUp(agent, {
      name: '  Ana   Ribeiro ',
      email: 'Ana.Ribeiro@Example.COM',
      password: DEFAULT_PASSWORD,
    });

    expect(response.status).toBe(200);
    const cookie = sessionCookie(response.headers['set-cookie']);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Lax');

    const user = await ctx.prisma.user.findUniqueOrThrow({
      where: { email: 'ana.ribeiro@example.com' },
      include: { accounts: true },
    });
    expect(user.name).toBe('Ana Ribeiro');
    expect(user.accounts).toHaveLength(1);
    expect(user.accounts[0]?.providerId).toBe('credential');
    expect(user.accounts[0]?.password).toBeTruthy();
    expect(user.accounts[0]?.password).not.toContain(DEFAULT_PASSWORD);

    const me = await agent.get('/api/me');
    expect(me.status).toBe(200);
    expect(me.body).toEqual({
      user: { id: user.id, email: 'ana.ribeiro@example.com', name: 'Ana Ribeiro' },
      organizations: [],
      activeOrganization: null,
    });
  });

  it('rejects a duplicate email regardless of letter case', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await signUp(request.agent(ctx.app), {
      ...credentials('Ana Ribeiro'),
      email: 'ANA.RIBEIRO@example.com',
    });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL');
    expect(await ctx.prisma.user.count()).toBe(1);
  });

  it('validates password length and name', async () => {
    const shortPassword = await signUp(request.agent(ctx.app), {
      ...credentials('Ana Ribeiro'),
      password: 'curta',
    });
    expect(shortPassword.status).toBe(400);
    expect(shortPassword.body.code).toBe('PASSWORD_TOO_SHORT');

    const blankName = await signUp(request.agent(ctx.app), {
      ...credentials('Ana Ribeiro'),
      name: ' ',
    });
    expect(blankName.status).toBe(400);
    expect(blankName.body.code).toBe('INVALID_NAME');

    expect(await ctx.prisma.user.count()).toBe(0);
  });

  it('rejects sign-up requests from untrusted origins', async () => {
    const response = await request(ctx.app)
      .post('/api/auth/sign-up/email')
      .set('Origin', UNTRUSTED_ORIGIN)
      .send(credentials('Ana Ribeiro'));

    expect(response.status).toBe(403);
    expect(await ctx.prisma.user.count()).toBe(0);
  });
});

describe('login', () => {
  it('signs in with a case-insensitive email and grants access to protected routes', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));
    const agent = request.agent(ctx.app);

    const response = await signIn(agent, 'ANA.RIBEIRO@example.com', DEFAULT_PASSWORD);

    expect(response.status).toBe(200);
    expect(sessionCookie(response.headers['set-cookie'])).toBeDefined();
    expect((await agent.get('/api/me')).status).toBe(200);
  });

  it('signs in behind chained proxies (cloudflared -> Vite) with a list in X-Forwarded-Proto', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await request(ctx.app)
      .post('/api/auth/sign-in/email')
      .set('Origin', APP_ORIGIN)
      .set('X-Forwarded-Proto', 'https,http')
      .send({ email: 'ana.ribeiro@example.com', password: DEFAULT_PASSWORD });

    expect(response.status).toBe(200);
  });

  it('returns the same generic error for a wrong password and an unknown email', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const wrongPassword = await signIn(
      request.agent(ctx.app),
      'ana.ribeiro@example.com',
      'senha-errada-000',
    );
    const unknownEmail = await signIn(
      request.agent(ctx.app),
      'ninguem@example.com',
      DEFAULT_PASSWORD,
    );

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body.code).toBe('INVALID_EMAIL_OR_PASSWORD');
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(sessionCookie(wrongPassword.headers['set-cookie'])).toBeUndefined();
  });

  it('issues a persistent cookie with "remember me" and a browser-session cookie without it', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const remembered = await signIn(
      request.agent(ctx.app),
      'ana.ribeiro@example.com',
      DEFAULT_PASSWORD,
    );
    const notRemembered = await signIn(
      request.agent(ctx.app),
      'ana.ribeiro@example.com',
      DEFAULT_PASSWORD,
      false,
    );

    expect(sessionCookie(remembered.headers['set-cookie'])).toMatch(/Max-Age=\d+/);
    expect(sessionCookie(notRemembered.headers['set-cookie'])).not.toMatch(/Max-Age=/);
  });
});

describe('session', () => {
  it('persists across requests (browser refreshes) using only the cookie', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));
    const login = await signIn(request.agent(ctx.app), 'ana.ribeiro@example.com', DEFAULT_PASSWORD);
    const cookie = sessionCookie(login.headers['set-cookie'])?.split(';')[0] ?? '';

    for (let reload = 0; reload < 3; reload += 1) {
      const me = await request(ctx.app).get('/api/me').set('Cookie', cookie);
      expect(me.status).toBe(200);
      expect(me.body.user.email).toBe('ana.ribeiro@example.com');
    }
  });

  it('logout invalidates the session on the server, not only in the browser', async () => {
    const agent = request.agent(ctx.app);
    const login = await signUp(agent, credentials('Ana Ribeiro'));
    const cookie = sessionCookie(login.headers['set-cookie'])?.split(';')[0] ?? '';

    const logout = await agent.post('/api/auth/sign-out').set('Origin', APP_ORIGIN).send({});

    expect(logout.status).toBe(200);
    expect(await ctx.prisma.session.count()).toBe(0);
    expect((await agent.get('/api/me')).status).toBe(401);
    expect((await request(ctx.app).get('/api/me').set('Cookie', cookie)).status).toBe(401);
  });

  it('rejects logout requests from untrusted origins', async () => {
    const agent = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await agent
      .post('/api/auth/sign-out')
      .set('Origin', UNTRUSTED_ORIGIN)
      .send({});

    expect(response.status).toBe(403);
    expect(await ctx.prisma.session.count()).toBe(1);
  });

  it('does not expose a way for clients to change server-owned session fields', async () => {
    const agent = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await agent
      .post('/api/auth/update-session')
      .set('Origin', APP_ORIGIN)
      .send({ activeOrganizationId: '0196f3c1-0000-7000-8000-000000000000' });

    expect(response.status).toBe(404);
  });
});

describe('protected endpoints', () => {
  it.each([
    ['GET', '/api/me'],
    ['PUT', '/api/me/active-organization'],
    ['POST', '/api/organizations'],
    ['GET', '/api/organizations/current'],
  ])('%s %s requires a valid session', async (method, path) => {
    const response = await request(ctx.app)
      [method.toLowerCase() as 'get' | 'put' | 'post'](path)
      .set('Origin', APP_ORIGIN)
      .send({});

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('ignores forged session cookies', async () => {
    const response = await request(ctx.app)
      .get('/api/me')
      .set('Cookie', 'velora.session_token=forged-token.signature');

    expect(response.status).toBe(401);
  });
});

describe('password recovery', () => {
  const redirectTo = `${APP_ORIGIN}/#/redefinir-senha`;

  function requestReset(email: string, target = redirectTo) {
    return request(ctx.app)
      .post('/api/auth/request-password-reset')
      .set('Origin', APP_ORIGIN)
      .send({ email, redirectTo: target });
  }

  it('emails a single-use link, updates the password and revokes existing sessions', async () => {
    const existingSession = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await requestReset('Ana.Ribeiro@example.com');

    expect(response.status).toBe(200);
    expect(ctx.outbox).toHaveLength(1);
    const email = ctx.outbox[0];
    expect(email?.to).toBe('ana.ribeiro@example.com');
    const link = linkFrom(email?.text ?? '');
    expect(link.startsWith(`${redirectTo}?token=`)).toBe(true);
    const token = extractToken(link);

    const storedIdentifiers = await ctx.prisma.verification.findMany({
      select: { identifier: true },
    });
    expect(storedIdentifiers.some(({ identifier }) => identifier.includes(token))).toBe(false);

    const reset = await request(ctx.app)
      .post('/api/auth/reset-password')
      .set('Origin', APP_ORIGIN)
      .send({ token, newPassword: 'nova-senha-456' });
    expect(reset.status).toBe(200);

    expect((await existingSession.get('/api/me')).status).toBe(401);
    expect(
      (await signIn(request.agent(ctx.app), 'ana.ribeiro@example.com', DEFAULT_PASSWORD)).status,
    ).toBe(401);
    expect(
      (await signIn(request.agent(ctx.app), 'ana.ribeiro@example.com', 'nova-senha-456')).status,
    ).toBe(200);

    const reuse = await request(ctx.app)
      .post('/api/auth/reset-password')
      .set('Origin', APP_ORIGIN)
      .send({ token, newPassword: 'outra-senha-789' });
    expect(reuse.status).toBe(400);
    expect(reuse.body.code).toBe('INVALID_TOKEN');
  });

  it('answers identically for unknown emails and sends nothing', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const known = await requestReset('ana.ribeiro@example.com');
    const unknown = await requestReset('ninguem@example.com');

    expect(unknown.status).toBe(known.status);
    expect(unknown.body).toEqual(known.body);
    expect(ctx.outbox).toHaveLength(1);
  });

  it('keeps the generic answer when the email provider fails', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));
    ctx.mailer.failNext = true;

    const response = await requestReset('ana.ribeiro@example.com');

    expect(response.status).toBe(200);
    expect(ctx.outbox).toHaveLength(0);
  });

  it('refuses reset links that would point to an untrusted site', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await requestReset('ana.ribeiro@example.com', `${UNTRUSTED_ORIGIN}/reset`);

    expect(response.status).toBe(403);
    expect(ctx.outbox).toHaveLength(0);
  });

  it('rejects invalid tokens and too-short new passwords', async () => {
    await registeredAgent(ctx.app, credentials('Ana Ribeiro'));
    await requestReset('ana.ribeiro@example.com');
    const token = extractToken(linkFrom(ctx.outbox[0]?.text ?? ''));

    const invalid = await request(ctx.app)
      .post('/api/auth/reset-password')
      .set('Origin', APP_ORIGIN)
      .send({ token: 'not-a-real-token', newPassword: 'nova-senha-456' });
    const tooShort = await request(ctx.app)
      .post('/api/auth/reset-password')
      .set('Origin', APP_ORIGIN)
      .send({ token, newPassword: 'curta' });

    expect(invalid.status).toBe(400);
    expect(invalid.body.code).toBe('INVALID_TOKEN');
    expect(tooShort.status).toBe(400);
    expect(tooShort.body.code).toBe('PASSWORD_TOO_SHORT');
  });
});

describe('rate limiting', () => {
  const limited = createTestContext({ rateLimitEnabled: true });

  afterAll(() => limited.close());

  it('blocks repeated sign-in attempts from the same IP', async () => {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await request(limited.app)
        .post('/api/auth/sign-in/email')
        .set('Origin', APP_ORIGIN)
        .set('X-Forwarded-For', '203.0.113.7')
        .send({ email: 'ana.ribeiro@example.com', password: 'senha-errada-000' });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });
});
