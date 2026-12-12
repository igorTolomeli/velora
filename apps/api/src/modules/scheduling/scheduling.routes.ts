import { Router } from 'express';
import { idParam } from '../../shared/http/params.js';
import { toZonedIso, zonedParts, formatMinuteOfDay } from '../../shared/time/zoned-time.js';
import { parseInput } from '../../shared/validation.js';
import { getTenantContext, requirePermission } from '../organizations/organization.middleware.js';
import type { AppointmentService } from './appointment.service.js';
import { toBusinessHoursDto, type BusinessHoursService } from './business-hours.service.js';
import {
  businessHoursSchema,
  createAppointmentSchema,
  createSeriesSchema,
  listAppointmentsSchema,
  seriesPreviewSchema,
  slotQuerySchema,
  updateAppointmentSchema,
} from './scheduling.schemas.js';

const APPOINTMENT_NOT_FOUND = 'Appointment not found.';

/** Mounted behind `requireAuth` + `requireActiveOrganization`. */
export function createBusinessHoursRouter(businessHours: BusinessHoursService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    const intervals = await businessHours.getIntervals(organization.id);
    res.json({ timezone: organization.timezone, intervals: toBusinessHoursDto(intervals) });
  });

  router.put('/', requirePermission('schedule:manage'), async (req, res) => {
    const { organization } = getTenantContext(req);
    const intervals = parseInput(businessHoursSchema, req.body);
    const saved = await businessHours.replace(organization.id, intervals);
    res.json({ timezone: organization.timezone, intervals: toBusinessHoursDto(saved) });
  });

  return router;
}

export function createAvailabilityRouter(appointments: AppointmentService): Router {
  const router = Router();

  router.get('/slots', async (req, res) => {
    const { organization } = getTenantContext(req);
    const query = parseInput(slotQuerySchema, req.query);
    const { slots } = await appointments.getSlots(organization, query);
    res.json({
      timezone: organization.timezone,
      slots: slots.map((slot) => {
        const local = zonedParts(slot.startsAt, organization.timezone);
        return {
          startsAt: slot.startsAt.toISOString(),
          endsAt: slot.endsAt.toISOString(),
          localStart: toZonedIso(slot.startsAt, organization.timezone),
          localDate: local.localDate,
          localTime: formatMinuteOfDay(local.minuteOfDay),
        };
      }),
    });
  });

  return router;
}

/** All roles may manage appointments. */
export function createAppointmentRouter(appointments: AppointmentService): Router {
  const router = Router();

  router.get('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    const input = parseInput(listAppointmentsSchema, req.query);
    res.json({ appointments: await appointments.list(organization.id, input) });
  });

  router.post('/', async (req, res) => {
    const { organization } = getTenantContext(req);
    const input = parseInput(createAppointmentSchema, req.body);
    const appointment = await appointments.create(organization, input, { source: 'STAFF' });
    res.status(201).json({ appointment });
  });

  router.post('/series/preview', async (req, res) => {
    const { organization } = getTenantContext(req);
    const input = parseInput(seriesPreviewSchema, req.body);
    const occurrences = await appointments.previewSeries(organization, input);
    res.json({
      timezone: organization.timezone,
      occurrences: occurrences.map((occurrence) => {
        const local = zonedParts(occurrence.startsAt, organization.timezone);
        return {
          startsAt: occurrence.startsAt.toISOString(),
          endsAt: occurrence.endsAt.toISOString(),
          localDate: local.localDate,
          localTime: formatMinuteOfDay(local.minuteOfDay),
          status: occurrence.status,
        };
      }),
    });
  });

  router.post('/series', async (req, res) => {
    const { organization } = getTenantContext(req);
    const input = parseInput(createSeriesSchema, req.body);
    const { created, skipped } = await appointments.createSeries(organization, input, {
      source: 'STAFF',
    });
    res.status(201).json({
      appointments: created,
      skipped: skipped.map((occurrence) => ({
        startsAt: occurrence.startsAt.toISOString(),
        code: occurrence.code,
      })),
    });
  });

  router.get('/:id', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', APPOINTMENT_NOT_FOUND);
    res.json({ appointment: await appointments.get(organization.id, id) });
  });

  router.patch('/:id', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', APPOINTMENT_NOT_FOUND);
    const input = parseInput(updateAppointmentSchema, req.body);
    res.json({ appointment: await appointments.update(organization, id, input) });
  });

  router.post('/:id/cancel', async (req, res) => {
    const { organization } = getTenantContext(req);
    const id = idParam(req, 'id', APPOINTMENT_NOT_FOUND);
    res.json({ appointment: await appointments.cancel(organization, id) });
  });

  return router;
}
