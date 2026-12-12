import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  APP_ORIGIN,
  UNTRUSTED_ORIGIN,
  createOrganization,
  createTestContext,
  credentials,
  onboardedAgent,
  registeredAgent,
  type Agent,
} from './test-context.js';

const ctx = createTestContext();

beforeEach(() => ctx.resetDatabase());
afterAll(() => ctx.close());

function patchOrganization(agent: Agent, organizationId: string, body: Record<string, unknown>) {
  return agent.patch(`/api/organizations/${organizationId}`).set('Origin', APP_ORIGIN).send(body);
}

function selectOrganization(agent: Agent, organizationId: string) {
  return agent
    .put('/api/me/active-organization')
    .set('Origin', APP_ORIGIN)
    .send({ organizationId });
}

async function userId(email: string): Promise<string> {
  return (await ctx.prisma.user.findUniqueOrThrow({ where: { email } })).id;
}

describe('onboarding', () => {
  it('creates the organization, the owner membership and selects it in the session', async () => {
    const agent = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await createOrganization(agent, {
      name: '  Clínica   Bem-Estar ',
      type: 'health_wellness',
    });

    expect(response.status).toBe(201);
    expect(response.body.organization).toEqual({
      id: expect.any(String),
      name: 'Clínica Bem-Estar',
      slug: 'clinica-bem-estar',
      type: 'health_wellness',
      timezone: 'America/Sao_Paulo',
      role: 'owner',
    });

    const organizationId = response.body.organization.id as string;
    const membership = await ctx.prisma.organizationMembership.findFirstOrThrow({
      where: { organizationId },
    });
    expect(membership.role).toBe('OWNER');
    expect(membership.userId).toBe(await userId('ana.ribeiro@example.com'));

    const session = await ctx.prisma.session.findFirstOrThrow();
    expect(session.activeOrganizationId).toBe(organizationId);

    const me = await agent.get('/api/me');
    expect(me.body.activeOrganization).toEqual(response.body.organization);
    expect(me.body.organizations).toEqual([response.body.organization]);
  });

  it('treats the organization type as optional', async () => {
    const agent = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await createOrganization(agent, { name: 'Studio Ana' });

    expect(response.status).toBe(201);
    expect(response.body.organization.type).toBeNull();
  });

  it('does not create a second organization for a user who already has one', async () => {
    const { agent } = await onboardedAgent(ctx.app, credentials('Ana Ribeiro'), 'Clínica Ana');

    const response = await createOrganization(agent, { name: 'Outra Clínica' });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe('ALREADY_ONBOARDED');
    expect(await ctx.prisma.organization.count()).toBe(1);
  });

  it('creates exactly one organization when the form is submitted twice concurrently', async () => {
    const agent = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const responses = await Promise.all([
      createOrganization(agent, { name: 'Clínica Ana' }),
      createOrganization(agent, { name: 'Clínica Ana' }),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await ctx.prisma.organization.count()).toBe(1);
    expect(await ctx.prisma.organizationMembership.count()).toBe(1);
  });

  it('gives organizations with the same name distinct slugs', async () => {
    const first = await onboardedAgent(ctx.app, credentials('Ana Ribeiro'), 'Clínica Vida');
    const second = await onboardedAgent(ctx.app, credentials('Bruno Lima'), 'Clínica Vida');

    const slugs = await ctx.prisma.organization.findMany({
      where: { id: { in: [first.organizationId, second.organizationId] } },
      select: { slug: true },
    });
    expect(new Set(slugs.map(({ slug }) => slug)).size).toBe(2);
    expect(slugs.map(({ slug }) => slug)).toContain('clinica-vida');
  });

  it.each([
    [{ name: 'A' }, 'name'],
    [{ name: 'x'.repeat(121) }, 'name'],
    [{ name: 'Clínica', type: 'restaurant' }, 'type'],
    [{ name: 'Clínica', role: 'OWNER' }, '(root)'],
    [{}, 'name'],
  ])('rejects invalid input %j', async (body, field) => {
    const agent = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await createOrganization(agent, body);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(response.body.error.details.map((detail: { field: string }) => detail.field)).toContain(
      field,
    );
    expect(await ctx.prisma.organization.count()).toBe(0);
  });

  it('rejects onboarding requests from untrusted origins', async () => {
    const agent = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await agent
      .post('/api/organizations')
      .set('Origin', UNTRUSTED_ORIGIN)
      .send({ name: 'Clínica Ana' });

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('INVALID_ORIGIN');
    expect(await ctx.prisma.organization.count()).toBe(0);
  });
});

describe('tenant access', () => {
  it('blocks business routes for users who have not completed onboarding', async () => {
    const agent = await registeredAgent(ctx.app, credentials('Ana Ribeiro'));

    const response = await agent.get('/api/organizations/current');

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ONBOARDING_REQUIRED');
  });

  it('lets members access their own organization', async () => {
    const { agent, organizationId } = await onboardedAgent(
      ctx.app,
      credentials('Ana Ribeiro'),
      'Clínica Ana',
    );

    const current = await agent.get('/api/organizations/current');
    const byId = await agent.get(`/api/organizations/${organizationId}`);

    expect(current.status).toBe(200);
    expect(current.body.organization.id).toBe(organizationId);
    expect(byId.status).toBe(200);
    expect(byId.body.organization).toEqual(current.body.organization);
  });

  it("never exposes another organization's data", async () => {
    const ana = await onboardedAgent(ctx.app, credentials('Ana Ribeiro'), 'Clínica Ana');
    const bruno = await onboardedAgent(ctx.app, credentials('Bruno Lima'), 'Academia Bruno');

    const read = await ana.agent.get(`/api/organizations/${bruno.organizationId}`);
    const write = await patchOrganization(ana.agent, bruno.organizationId, { name: 'Invadida' });
    const select = await selectOrganization(ana.agent, bruno.organizationId);
    const unknown = await ana.agent.get('/api/organizations/0196f3c1-0000-7000-8000-000000000000');
    const malformed = await ana.agent.get('/api/organizations/not-a-uuid');

    for (const response of [read, write, select, unknown]) {
      expect(response.status).toBe(404);
      expect(response.body.error).toEqual({
        code: 'NOT_FOUND',
        message: 'Organization not found.',
      });
    }
    expect(malformed.status).toBe(404);
    expect(JSON.stringify([read.body, write.body, select.body])).not.toContain('Academia Bruno');

    const brunoOrganization = await ctx.prisma.organization.findUniqueOrThrow({
      where: { id: bruno.organizationId },
    });
    expect(brunoOrganization.name).toBe('Academia Bruno');
    expect((await ana.agent.get('/api/me')).body.activeOrganization.id).toBe(ana.organizationId);
  });

  it('switches the active organization only between organizations the user belongs to', async () => {
    const ana = await onboardedAgent(ctx.app, credentials('Ana Ribeiro'), 'Clínica Ana');
    const bruno = await onboardedAgent(ctx.app, credentials('Bruno Lima'), 'Academia Bruno');
    await ctx.prisma.organizationMembership.create({
      data: {
        organizationId: bruno.organizationId,
        userId: await userId('ana.ribeiro@example.com'),
        role: 'MEMBER',
      },
    });

    const response = await selectOrganization(ana.agent, bruno.organizationId);

    expect(response.status).toBe(200);
    expect(response.body.activeOrganization).toMatchObject({
      id: bruno.organizationId,
      role: 'member',
    });
    const me = await ana.agent.get('/api/me');
    expect(me.body.activeOrganization.id).toBe(bruno.organizationId);
    expect(me.body.organizations).toHaveLength(2);
  });

  it('drops access as soon as the membership is removed', async () => {
    const ana = await onboardedAgent(ctx.app, credentials('Ana Ribeiro'), 'Clínica Ana');

    await ctx.prisma.organizationMembership.deleteMany({
      where: { organizationId: ana.organizationId },
    });

    expect((await ana.agent.get(`/api/organizations/${ana.organizationId}`)).status).toBe(404);
    expect((await ana.agent.get('/api/organizations/current')).body.error.code).toBe(
      'ONBOARDING_REQUIRED',
    );
    expect((await ana.agent.get('/api/me')).body.activeOrganization).toBeNull();
  });
});

describe('roles', () => {
  async function addMember(organizationId: string, email: string, role: 'ADMIN' | 'MEMBER') {
    await ctx.prisma.organizationMembership.create({
      data: { organizationId, userId: await userId(email), role },
    });
  }

  it('allows owners and admins to update the organization but not members', async () => {
    const owner = await onboardedAgent(ctx.app, credentials('Ana Ribeiro'), 'Clínica Ana');
    const member = await registeredAgent(ctx.app, credentials('Carla Souza'));
    const admin = await registeredAgent(ctx.app, credentials('Davi Rocha'));
    await addMember(owner.organizationId, 'carla.souza@example.com', 'MEMBER');
    await addMember(owner.organizationId, 'davi.rocha@example.com', 'ADMIN');

    const memberRead = await member.get(`/api/organizations/${owner.organizationId}`);
    const memberWrite = await patchOrganization(member, owner.organizationId, {
      name: 'Tentativa',
    });
    const adminWrite = await patchOrganization(admin, owner.organizationId, {
      type: 'beauty_aesthetics',
    });
    const ownerWrite = await patchOrganization(owner.agent, owner.organizationId, {
      name: 'Clínica Ana Ribeiro',
    });

    expect(memberRead.status).toBe(200);
    expect(memberRead.body.organization.role).toBe('member');
    expect(memberWrite.status).toBe(403);
    expect(memberWrite.body.error.code).toBe('INSUFFICIENT_ROLE');
    expect(adminWrite.status).toBe(200);
    expect(adminWrite.body.organization).toMatchObject({
      role: 'admin',
      type: 'beauty_aesthetics',
    });
    expect(ownerWrite.status).toBe(200);
    expect(ownerWrite.body.organization).toMatchObject({
      role: 'owner',
      name: 'Clínica Ana Ribeiro',
      type: 'beauty_aesthetics',
    });
  });

  it('validates update payloads', async () => {
    const owner = await onboardedAgent(ctx.app, credentials('Ana Ribeiro'), 'Clínica Ana');

    const empty = await patchOrganization(owner.agent, owner.organizationId, {});
    const slugChange = await patchOrganization(owner.agent, owner.organizationId, { slug: 'nova' });

    expect(empty.status).toBe(400);
    expect(slugChange.status).toBe(400);
  });

  it('requires a session even for organization ids that exist', async () => {
    const owner = await onboardedAgent(ctx.app, credentials('Ana Ribeiro'), 'Clínica Ana');

    const response = await request(ctx.app).get(`/api/organizations/${owner.organizationId}`);

    expect(response.status).toBe(401);
  });
});
