import { expect } from 'vitest';
import { addDays, zonedParts, zonedTimeToUtc } from '../../src/shared/time/zoned-time.js';
import { APP_ORIGIN, type Agent } from './test-context.js';

export const TIME_ZONE = 'America/Sao_Paulo';

/** A local date `days` days after today in the organization's time zone. */
export function futureDate(days: number): string {
  return addDays(zonedParts(new Date(), TIME_ZONE).localDate, days);
}

/** ISO instant for a local date and `HH:MM` time in São Paulo. */
export function at(localDate: string, time: string): string {
  const [hours, minutes] = time.split(':').map(Number);
  return zonedTimeToUtc(localDate, (hours ?? 0) * 60 + (minutes ?? 0), TIME_ZONE).toISOString();
}

export function post(agent: Agent, path: string, body: unknown) {
  return agent
    .post(path)
    .set('Origin', APP_ORIGIN)
    .send(body as object);
}

export function patch(agent: Agent, path: string, body: unknown) {
  return agent
    .patch(path)
    .set('Origin', APP_ORIGIN)
    .send(body as object);
}

export function put(agent: Agent, path: string, body: unknown) {
  return agent
    .put(path)
    .set('Origin', APP_ORIGIN)
    .send(body as object);
}

export function del(agent: Agent, path: string) {
  return agent.delete(path).set('Origin', APP_ORIGIN);
}

/** Every day 08:00–18:00. */
export const ALL_WEEK_HOURS = Array.from({ length: 7 }, (_, weekday) => ({
  weekday,
  start: '08:00',
  end: '18:00',
}));

export interface Business {
  locationId: string;
  serviceId: string;
  customerId: string;
}

/** Creates a clinic, a 60-minute service offered there, business hours and one customer. */
export async function setUpBusiness(agent: Agent, label = 'A'): Promise<Business> {
  const location = await post(agent, '/api/locations', {
    name: `Clínica ${label}`,
    address: 'Rua das Flores, 100',
    type: 'clinic',
  });
  expect(location.status).toBe(201);

  const service = await post(agent, '/api/services', {
    name: `Limpeza de pele ${label}`,
    description: 'Limpeza profunda',
    durationMinutes: 60,
    priceCents: 15000,
    locationIds: [location.body.location.id],
  });
  expect(service.status).toBe(201);

  const hours = await put(agent, '/api/business-hours', { intervals: ALL_WEEK_HOURS });
  expect(hours.status).toBe(200);

  const customer = await post(agent, '/api/customers', {
    fullName: `Cliente ${label}`,
    phone: label === 'A' ? '(11) 98765-4321' : '(21) 99876-5432',
  });
  expect(customer.status).toBe(201);

  return {
    locationId: location.body.location.id as string,
    serviceId: service.body.service.id as string,
    customerId: customer.body.customer.id as string,
  };
}

export function book(agent: Agent, business: Business, startsAt: string) {
  return post(agent, '/api/appointments', {
    customerId: business.customerId,
    serviceId: business.serviceId,
    locationId: business.locationId,
    startsAt,
  });
}
