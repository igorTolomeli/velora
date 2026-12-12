import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  at,
  book,
  futureDate,
  patch,
  post,
  put,
  setUpBusiness,
  type Business,
} from './business-fixtures.js';
import { weekdayOf } from '../../src/shared/time/zoned-time.js';
import { createTestContext, credentials, onboardedAgent, type Agent } from './test-context.js';

const context = createTestContext();

afterAll(() => context.close());

describe('availability and appointments', () => {
  let agent: Agent;
  let business: Business;
  let organizationId: string;
  const day = futureDate(3);

  beforeEach(async () => {
    await context.resetDatabase();
    ({ agent, organizationId } = await onboardedAgent(
      context.app,
      credentials('Ana Prado'),
      'Estúdio Ana',
    ));
    business = await setUpBusiness(agent);
  });

  function slots(from = day, to?: string) {
    return agent.get('/api/availability/slots').query({
      serviceId: business.serviceId,
      locationId: business.locationId,
      from,
      ...(to ? { to } : {}),
    });
  }

  it('stores business hours and returns them in the organization time zone', async () => {
    const saved = await put(agent, '/api/business-hours', {
      intervals: [
        { weekday: 1, start: '13:00', end: '18:00' },
        { weekday: 1, start: '08:00', end: '12:00' },
      ],
    });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual({
      timezone: 'America/Sao_Paulo',
      intervals: [
        { weekday: 1, start: '08:00', end: '12:00' },
        { weekday: 1, start: '13:00', end: '18:00' },
      ],
    });

    const overlapping = await put(agent, '/api/business-hours', {
      intervals: [
        { weekday: 2, start: '08:00', end: '12:00' },
        { weekday: 2, start: '11:00', end: '14:00' },
      ],
    });
    expect(overlapping.status).toBe(400);
  });

  it('lists free slots that fit the service duration inside business hours', async () => {
    const response = await slots();
    expect(response.status).toBe(200);
    const times = response.body.slots.map((slot: { localTime: string }) => slot.localTime);
    expect(times[0]).toBe('08:00');
    expect(times.at(-1)).toBe('17:00');
    expect(response.body.slots[0]).toMatchObject({
      startsAt: at(day, '08:00'),
      endsAt: at(day, '09:00'),
      localDate: day,
      localStart: `${day}T08:00:00-03:00`,
    });

    await book(agent, business, at(day, '10:00'));
    const after = (await slots()).body.slots.map((slot: { localTime: string }) => slot.localTime);
    expect(after).not.toContain('09:30');
    expect(after).not.toContain('10:00');
    expect(after).not.toContain('10:30');
    expect(after).toContain('09:00');
    expect(after).toContain('11:00');
  });

  it('limits the slot query range', async () => {
    const response = await slots(day, futureDate(30));
    expect(response.status).toBe(400);
  });

  it('creates appointments, rejecting overlaps but allowing back-to-back bookings', async () => {
    const first = await book(agent, business, at(day, '09:00'));
    expect(first.status).toBe(201);
    expect(first.body.appointment).toMatchObject({
      startsAt: at(day, '09:00'),
      endsAt: at(day, '10:00'),
      status: 'confirmed',
      source: 'staff',
      customer: { id: business.customerId, phone: '+5511987654321' },
    });

    const overlapping = await book(agent, business, at(day, '09:30'));
    expect(overlapping.status).toBe(409);
    expect(overlapping.body.error.code).toBe('SLOT_UNAVAILABLE');

    expect((await book(agent, business, at(day, '10:00'))).status).toBe(201);
    expect((await book(agent, business, at(day, '08:00'))).status).toBe(201);
  });

  it('rejects appointments outside business hours or in the past', async () => {
    const lateEnd = await book(agent, business, at(day, '17:30'));
    expect(lateEnd.status).toBe(422);
    expect(lateEnd.body.error.code).toBe('OUTSIDE_BUSINESS_HOURS');

    await put(agent, '/api/business-hours', { intervals: [] });
    const closed = await book(agent, business, at(day, '09:00'));
    expect(closed.body.error.code).toBe('OUTSIDE_BUSINESS_HOURS');

    const past = await book(agent, business, at(futureDate(-1), '09:00'));
    expect(past.status).toBe(422);
    expect(past.body.error.code).toBe('APPOINTMENT_IN_PAST');
  });

  it('rejects services that are inactive or not offered at the location', async () => {
    const otherLocation = await post(agent, '/api/locations', { name: 'Sala 2', type: 'other' });
    const notLinked = await post(agent, '/api/appointments', {
      customerId: business.customerId,
      serviceId: business.serviceId,
      locationId: otherLocation.body.location.id,
      startsAt: at(day, '09:00'),
    });
    expect(notLinked.status).toBe(400);

    await patch(agent, `/api/services/${business.serviceId}`, { active: false });
    expect((await book(agent, business, at(day, '09:00'))).status).toBe(400);
    expect((await slots()).status).toBe(400);
  });

  it('allows exactly one of several concurrent bookings for the same time', async () => {
    const responses = await Promise.all(
      Array.from({ length: 6 }, () => book(agent, business, at(day, '14:00'))),
    );
    const statuses = responses.map((response) => response.status).sort();
    expect(statuses).toEqual([201, 409, 409, 409, 409, 409]);
    const stored = await context.prisma.appointment.count({
      where: { organizationId, status: { not: 'CANCELLED' } },
    });
    expect(stored).toBe(1);
  });

  it('enforces non-overlap in the database itself', async () => {
    const created = await book(agent, business, at(day, '11:00'));
    expect(created.status).toBe(201);
    await expect(
      context.prisma.appointment.create({
        data: {
          organizationId,
          customerId: business.customerId,
          serviceId: business.serviceId,
          locationId: business.locationId,
          startsAt: new Date(at(day, '11:30')),
          endsAt: new Date(at(day, '12:30')),
        },
      }),
    ).rejects.toThrow(/appointments_no_overlap/);
  });

  it('frees the time when an appointment is cancelled', async () => {
    const first = await book(agent, business, at(day, '15:00'));
    const cancelled = await post(
      agent,
      `/api/appointments/${first.body.appointment.id}/cancel`,
      {},
    );
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.appointment.status).toBe('cancelled');

    expect((await book(agent, business, at(day, '15:00'))).status).toBe(201);

    const reopen = await patch(agent, `/api/appointments/${first.body.appointment.id}`, {
      status: 'confirmed',
    });
    expect(reopen.status).toBe(409);
    expect(reopen.body.error.code).toBe('APPOINTMENT_LOCKED');
  });

  it('reschedules with the same rules and updates the status', async () => {
    const first = await book(agent, business, at(day, '09:00'));
    await book(agent, business, at(day, '11:00'));
    const id = first.body.appointment.id as string;

    const conflict = await patch(agent, `/api/appointments/${id}`, {
      startsAt: at(day, '10:30'),
    });
    expect(conflict.status).toBe(409);

    const sameSlotShift = await patch(agent, `/api/appointments/${id}`, {
      startsAt: at(day, '09:30'),
    });
    expect(sameSlotShift.status).toBe(200);
    expect(sameSlotShift.body.appointment.endsAt).toBe(at(day, '10:30'));

    const completed = await patch(agent, `/api/appointments/${id}`, { status: 'completed' });
    expect(completed.body.appointment.status).toBe('completed');
    const notes = await patch(agent, `/api/appointments/${id}`, { notes: 'Compareceu' });
    expect(notes.status).toBe(200);
  });

  it('previews a recurring series and books only the dates that are still free', async () => {
    const start = futureDate(1);
    const weekday = weekdayOf(start);
    const dates = [start, futureDate(8), futureDate(15)];
    await book(agent, business, at(futureDate(8), '10:30'));

    const rule = {
      serviceId: business.serviceId,
      locationId: business.locationId,
      startDate: start,
      time: '10:00',
      weekdays: [weekday],
      sessions: 3,
    };
    const preview = await post(agent, '/api/appointments/series/preview', rule);
    expect(preview.status).toBe(200);
    expect(preview.body.timezone).toBe('America/Sao_Paulo');
    expect(
      preview.body.occurrences.map((item: { localDate: string; status: string }) => [
        item.localDate,
        item.status,
      ]),
    ).toEqual([
      [dates[0], 'available'],
      [dates[1], 'conflict'],
      [dates[2], 'available'],
    ]);
    expect(preview.body.occurrences[0]).toMatchObject({
      startsAt: at(start, '10:00'),
      endsAt: at(start, '11:00'),
      localTime: '10:00',
    });

    const late = await post(agent, '/api/appointments/series/preview', { ...rule, time: '17:30' });
    expect(late.body.occurrences.map((item: { status: string }) => item.status)).toEqual([
      'outside_hours',
      'outside_hours',
      'outside_hours',
    ]);

    const occurrences = dates.map((date) => at(date, '10:00'));
    const series = await post(agent, '/api/appointments/series', {
      customerId: business.customerId,
      serviceId: business.serviceId,
      locationId: business.locationId,
      occurrences,
      notes: 'Pacote de sessões',
    });
    expect(series.status).toBe(201);
    expect(series.body.appointments.map((item: { startsAt: string }) => item.startsAt)).toEqual([
      occurrences[0],
      occurrences[2],
    ]);
    expect(series.body.appointments[0]).toMatchObject({ status: 'confirmed', source: 'staff' });
    expect(series.body.skipped).toEqual([{ startsAt: occurrences[1], code: 'SLOT_UNAVAILABLE' }]);

    const again = await post(agent, '/api/appointments/series', {
      customerId: business.customerId,
      serviceId: business.serviceId,
      locationId: business.locationId,
      occurrences: [occurrences[0]],
    });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('SERIES_UNAVAILABLE');
  });

  it('validates recurring series input', async () => {
    const base = {
      serviceId: business.serviceId,
      locationId: business.locationId,
      startDate: day,
      time: '10:00',
      weekdays: [1],
    };
    const noLimit = await post(agent, '/api/appointments/series/preview', base);
    expect(noLimit.status).toBe(400);
    const noDays = await post(agent, '/api/appointments/series/preview', {
      ...base,
      weekdays: [],
      months: 1,
    });
    expect(noDays.status).toBe(400);
    const badTime = await post(agent, '/api/appointments/series/preview', {
      ...base,
      time: '25:00',
      months: 1,
    });
    expect(badTime.status).toBe(400);

    const duplicated = await post(agent, '/api/appointments/series', {
      customerId: business.customerId,
      serviceId: business.serviceId,
      locationId: business.locationId,
      occurrences: [at(day, '09:00'), at(day, '09:00')],
    });
    expect(duplicated.status).toBe(400);
  });

  it('lists appointments for a period', async () => {
    await book(agent, business, at(day, '09:00'));
    await book(agent, business, at(futureDate(4), '09:00'));
    const response = await agent
      .get('/api/appointments')
      .query({ from: at(day, '00:00'), to: at(futureDate(4), '00:00') });
    expect(response.status).toBe(200);
    expect(response.body.appointments).toHaveLength(1);
  });
});

describe('tenant isolation for appointments', () => {
  beforeEach(() => context.resetDatabase());

  it('keeps each organization’s agenda separate', async () => {
    const day = futureDate(3);
    const { agent: ownerA } = await onboardedAgent(context.app, credentials('Dona A'), 'Negócio A');
    const { agent: ownerB } = await onboardedAgent(context.app, credentials('Dona B'), 'Negócio B');
    const a = await setUpBusiness(ownerA, 'A');
    const b = await setUpBusiness(ownerB, 'B');

    const appointmentA = await book(ownerA, a, at(day, '09:00'));
    expect(appointmentA.status).toBe(201);
    const id = appointmentA.body.appointment.id as string;

    expect((await book(ownerB, b, at(day, '09:00'))).status).toBe(201);

    expect((await ownerB.get(`/api/appointments/${id}`)).status).toBe(404);
    expect((await patch(ownerB, `/api/appointments/${id}`, { notes: 'x' })).status).toBe(404);
    expect((await post(ownerB, `/api/appointments/${id}/cancel`, {})).status).toBe(404);

    const list = await ownerB
      .get('/api/appointments')
      .query({ from: at(day, '00:00'), to: at(futureDate(4), '00:00') });
    expect(list.body.appointments).toHaveLength(1);
    expect(list.body.appointments[0].customer.id).toBe(b.customerId);

    const foreignCustomer = await book(
      ownerB,
      { ...b, customerId: a.customerId },
      at(day, '11:00'),
    );
    expect(foreignCustomer.status).toBe(400);
    const foreignService = await book(ownerB, { ...b, serviceId: a.serviceId }, at(day, '11:00'));
    expect(foreignService.status).toBe(400);
    const foreignSlots = await ownerB
      .get('/api/availability/slots')
      .query({ serviceId: a.serviceId, locationId: a.locationId, from: day });
    expect(foreignSlots.status).toBe(400);

    const foreignPreview = await post(ownerB, '/api/appointments/series/preview', {
      serviceId: a.serviceId,
      locationId: a.locationId,
      startDate: day,
      time: '10:00',
      weekdays: [1],
      months: 1,
    });
    expect(foreignPreview.status).toBe(400);
    const foreignSeries = await post(ownerB, '/api/appointments/series', {
      customerId: a.customerId,
      serviceId: b.serviceId,
      locationId: b.locationId,
      occurrences: [at(day, '13:00'), at(futureDate(10), '13:00')],
    });
    expect(foreignSeries.status).toBe(400);

    const stillThere = await ownerA.get(`/api/appointments/${id}`);
    expect(stillThere.body.appointment.status).toBe('confirmed');
  });
});
