import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { at, book, del, futureDate, patch, post, setUpBusiness } from './business-fixtures.js';
import {
  createTestContext,
  credentials,
  onboardedAgent,
  registeredAgent,
  type Agent,
} from './test-context.js';

const context = createTestContext();

afterAll(() => context.close());

describe('business routes access', () => {
  beforeEach(() => context.resetDatabase());

  it('requires authentication', async () => {
    const response = await request(context.app).get('/api/customers');
    expect(response.status).toBe(401);
  });

  it('requires a completed onboarding', async () => {
    const agent = await registeredAgent(context.app, credentials('Sem Negocio'));
    const response = await agent.get('/api/services');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ONBOARDING_REQUIRED');
  });

  it('lets members manage customers but not the catalog or business hours', async () => {
    const { organizationId } = await onboardedAgent(
      context.app,
      credentials('Dona Clinica'),
      'Clínica Dona',
    );
    const member = await registeredAgent(context.app, credentials('Membro Equipe'));
    const memberUser = await context.prisma.user.findUniqueOrThrow({
      where: { email: 'membro.equipe@example.com' },
    });
    await context.prisma.organizationMembership.create({
      data: { organizationId, userId: memberUser.id, role: 'MEMBER' },
    });

    const service = await post(member, '/api/services', {
      name: 'Massagem',
      durationMinutes: 60,
      priceCents: 10000,
    });
    expect(service.status).toBe(403);
    expect(service.body.error.code).toBe('INSUFFICIENT_ROLE');

    const hours = await member
      .put('/api/business-hours')
      .set('Origin', 'http://localhost:5173')
      .send({ intervals: [] });
    expect(hours.status).toBe(403);

    const customer = await post(member, '/api/customers', {
      fullName: 'Paciente Novo',
      phone: '11987654321',
    });
    expect(customer.status).toBe(201);
    expect((await member.get('/api/services')).status).toBe(200);
  });
});

describe('customers', () => {
  let agent: Agent;

  beforeEach(async () => {
    await context.resetDatabase();
    ({ agent } = await onboardedAgent(context.app, credentials('Ana Prado'), 'Estúdio Ana'));
  });

  it('creates customers with a normalized phone and rejects duplicates', async () => {
    const created = await post(agent, '/api/customers', {
      fullName: '  Maria Souza ',
      phone: '(11) 98765-4321',
      email: 'Maria@Example.com',
      notes: '',
    });
    expect(created.status).toBe(201);
    expect(created.body.customer).toMatchObject({
      fullName: 'Maria Souza',
      phone: '+5511987654321',
      email: 'maria@example.com',
      notes: null,
    });

    const duplicate = await post(agent, '/api/customers', {
      fullName: 'Outra Maria',
      phone: '11 98765 4321',
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('CUSTOMER_PHONE_TAKEN');
  });

  it('validates input', async () => {
    const response = await post(agent, '/api/customers', {
      fullName: 'M',
      phone: '123',
      email: 'not-an-email',
      organizationId: '00000000-0000-7000-8000-000000000000',
    });
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('searches by name, email and phone digits', async () => {
    await post(agent, '/api/customers', { fullName: 'Maria Souza', phone: '11987654321' });
    await post(agent, '/api/customers', {
      fullName: 'João Lima',
      phone: '21912345678',
      email: 'joao@lima.com',
    });

    const names = async (q: string) =>
      (
        (await agent.get('/api/customers').query({ q })).body.customers as { fullName: string }[]
      ).map((customer) => customer.fullName);

    expect(await names('mar')).toEqual(['Maria Souza']);
    expect(await names('lima.com')).toEqual(['João Lima']);
    expect(await names('91234')).toEqual(['João Lima']);
    expect(await names('')).toEqual(['João Lima', 'Maria Souza']);
  });

  it('updates customers and returns their appointment history', async () => {
    const business = await setUpBusiness(agent);
    const appointment = await book(agent, business, at(futureDate(3), '10:00'));
    expect(appointment.status).toBe(201);

    const updated = await patch(agent, `/api/customers/${business.customerId}`, {
      notes: 'Prefere horários pela manhã',
    });
    expect(updated.status).toBe(200);
    expect(updated.body.customer.notes).toBe('Prefere horários pela manhã');

    const detail = await agent.get(`/api/customers/${business.customerId}`);
    expect(detail.status).toBe(200);
    expect(detail.body.customer.appointments).toHaveLength(1);
    expect(detail.body.customer.appointments[0]).toMatchObject({
      id: appointment.body.appointment.id,
      service: { name: 'Limpeza de pele A' },
      location: { name: 'Clínica A', type: 'clinic' },
      status: 'confirmed',
    });
  });
});

describe('services and locations', () => {
  let agent: Agent;

  beforeEach(async () => {
    await context.resetDatabase();
    ({ agent } = await onboardedAgent(context.app, credentials('Ana Prado'), 'Estúdio Ana'));
  });

  it('creates, links, updates and lists services', async () => {
    const clinic = await post(agent, '/api/locations', { name: 'Clínica', type: 'clinic' });
    const home = await post(agent, '/api/locations', {
      name: 'Atendimento domiciliar',
      type: 'home_visit',
    });
    expect(home.body.location).toMatchObject({ type: 'home_visit', address: null, active: true });

    const service = await post(agent, '/api/services', {
      name: 'Drenagem linfática',
      durationMinutes: 50,
      priceCents: 18000,
      locationIds: [clinic.body.location.id, home.body.location.id],
    });
    expect(service.status).toBe(201);
    expect(service.body.service.locations).toHaveLength(2);

    const updated = await patch(agent, `/api/services/${service.body.service.id}`, {
      priceCents: 19000,
      locationIds: [home.body.location.id],
      active: false,
    });
    expect(updated.status).toBe(200);
    expect(updated.body.service).toMatchObject({ priceCents: 19000, active: false });
    expect(updated.body.service.locations.map((l: { id: string }) => l.id)).toEqual([
      home.body.location.id,
    ]);

    const list = await agent.get('/api/services');
    expect(list.body.services).toHaveLength(1);
  });

  it('rejects invalid durations and prices', async () => {
    const response = await post(agent, '/api/services', {
      name: 'Serviço',
      durationMinutes: 7,
      priceCents: -1,
    });
    expect(response.status).toBe(400);
    expect(response.body.error.details.map((d: { field: string }) => d.field)).toEqual([
      'durationMinutes',
      'priceCents',
    ]);
  });

  it('does not delete services or locations that have appointments', async () => {
    const business = await setUpBusiness(agent);
    await book(agent, business, at(futureDate(2), '09:00'));

    const service = await del(agent, `/api/services/${business.serviceId}`);
    expect(service.status).toBe(409);
    expect(service.body.error.code).toBe('SERVICE_IN_USE');

    const location = await del(agent, `/api/locations/${business.locationId}`);
    expect(location.status).toBe(409);
    expect(location.body.error.code).toBe('LOCATION_IN_USE');

    const unused = await post(agent, '/api/locations', { name: 'Sala 2', type: 'other' });
    expect((await del(agent, `/api/locations/${unused.body.location.id}`)).status).toBe(204);
  });
});

describe('tenant isolation for customers, services and locations', () => {
  let ownerA: Agent;
  let ownerB: Agent;

  beforeEach(async () => {
    await context.resetDatabase();
    ({ agent: ownerA } = await onboardedAgent(context.app, credentials('Dona A'), 'Negócio A'));
    ({ agent: ownerB } = await onboardedAgent(context.app, credentials('Dona B'), 'Negócio B'));
  });

  it('never exposes or modifies another organization’s records', async () => {
    const a = await setUpBusiness(ownerA, 'A');
    const b = await setUpBusiness(ownerB, 'B');

    expect((await ownerB.get('/api/customers')).body.customers).toHaveLength(1);
    expect((await ownerB.get(`/api/customers/${a.customerId}`)).status).toBe(404);
    expect(
      (await patch(ownerB, `/api/customers/${a.customerId}`, { fullName: 'Invasor' })).status,
    ).toBe(404);

    expect((await ownerB.get('/api/services')).body.services).toHaveLength(1);
    expect((await ownerB.get(`/api/services/${a.serviceId}`)).status).toBe(404);
    expect((await patch(ownerB, `/api/services/${a.serviceId}`, { priceCents: 1 })).status).toBe(
      404,
    );
    expect((await del(ownerB, `/api/services/${a.serviceId}`)).status).toBe(404);

    expect((await ownerB.get('/api/locations')).body.locations).toHaveLength(1);
    expect(
      (await patch(ownerB, `/api/locations/${a.locationId}`, { name: 'Invasão' })).status,
    ).toBe(404);
    expect((await del(ownerB, `/api/locations/${a.locationId}`)).status).toBe(404);

    const linkForeignLocation = await patch(ownerB, `/api/services/${b.serviceId}`, {
      locationIds: [a.locationId],
    });
    expect(linkForeignLocation.status).toBe(400);

    const customerA = await ownerA.get(`/api/customers/${a.customerId}`);
    expect(customerA.body.customer.fullName).toBe('Cliente A');
    const serviceA = await ownerA.get(`/api/services/${a.serviceId}`);
    expect(serviceA.body.service.priceCents).toBe(15000);
  });

  it('allows the same phone number in different organizations', async () => {
    const phone = '11 91111-2222';
    expect((await post(ownerA, '/api/customers', { fullName: 'Pessoa', phone })).status).toBe(201);
    expect((await post(ownerB, '/api/customers', { fullName: 'Pessoa', phone })).status).toBe(201);
  });
});
