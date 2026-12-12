import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import type { AppointmentStatus as AppointmentStatusDb } from '../../generated/prisma/enums.js';
import { isExclusionViolation } from '../../shared/database/prisma-errors.js';
import {
  AppError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error.js';
import { addDays, addMinutes, zonedTimeToUtc } from '../../shared/time/zoned-time.js';
import type { BookableOffering, CatalogService } from '../catalog/catalog.service.js';
import {
  APPOINTMENT_SUMMARY_SELECT,
  toAppointmentStatusDb,
  toAppointmentSummary,
  type AppointmentStatus,
  type AppointmentSummary,
} from './appointment.mapper.js';
import {
  computeAvailableSlots,
  fitsBusinessHours,
  MIN_BOOKING_NOTICE_MINUTES,
  rangesOverlap,
  type Slot,
  type TimeRange,
} from './availability.js';
import type { BusinessHoursService } from './business-hours.service.js';
import { expandRecurrence } from './recurrence.js';
import type {
  CreateAppointmentInput,
  CreateSeriesInput,
  ListAppointmentsInput,
  SeriesPreviewInput,
  SlotQueryInput,
  UpdateAppointmentInput,
} from './scheduling.schemas.js';

export const NO_OVERLAP_CONSTRAINT = 'appointments_no_overlap';
const LIST_LIMIT = 500;
const SKIPPABLE_SERIES_ERRORS = new Set([
  'SLOT_UNAVAILABLE',
  'OUTSIDE_BUSINESS_HOURS',
  'APPOINTMENT_IN_PAST',
]);

export type SeriesOccurrenceStatus = 'available' | 'conflict' | 'outside_hours' | 'past';

export interface SeriesOccurrence {
  startsAt: Date;
  endsAt: Date;
  status: SeriesOccurrenceStatus;
}

export interface SkippedOccurrence {
  startsAt: Date;
  code: string;
}

/** The tenant as the scheduling rules need it. Always taken from the authenticated context. */
export interface SchedulingTenant {
  id: string;
  timezone: string;
}

export interface BookingContext {
  source: 'STAFF' | 'AI_ASSISTANT';
  conversationId?: string | null;
  now?: Date;
}

const ALLOWED_TRANSITIONS: Record<AppointmentStatusDb, readonly AppointmentStatusDb[]> = {
  PENDING: ['CONFIRMED', 'COMPLETED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export function slotUnavailable(): ConflictError {
  return new ConflictError(
    'SLOT_UNAVAILABLE',
    'This time is no longer available. Choose another time.',
  );
}

function offeringUnavailable(field: string): ValidationError {
  return new ValidationError([{ field, message: 'Este serviço não está disponível neste local.' }]);
}

export function createAppointmentService(
  prisma: PrismaClient,
  catalog: CatalogService,
  businessHours: BusinessHoursService,
) {
  async function busyRanges(
    organizationId: string,
    range: TimeRange,
    excludeId?: string,
  ): Promise<TimeRange[]> {
    const rows = await prisma.appointment.findMany({
      where: {
        organizationId,
        status: { not: 'CANCELLED' },
        startsAt: { lt: range.end },
        endsAt: { gt: range.start },
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { startsAt: true, endsAt: true },
    });
    return rows.map((row) => ({ start: row.startsAt, end: row.endsAt }));
  }

  /**
   * Business rules shared by creation and rescheduling. The final overlap guarantee is the
   * database exclusion constraint; this check only produces a friendlier error first.
   */
  async function assertBookable(
    tenant: SchedulingTenant,
    offering: BookableOffering,
    startsAt: Date,
    now: Date,
    excludeId?: string,
  ): Promise<Date> {
    if (startsAt <= now) {
      throw new AppError(422, 'APPOINTMENT_IN_PAST', 'Appointments must start in the future.');
    }
    const hours = await businessHours.getIntervals(tenant.id);
    if (!fitsBusinessHours(startsAt, offering.service.durationMinutes, tenant.timezone, hours)) {
      throw new AppError(
        422,
        'OUTSIDE_BUSINESS_HOURS',
        'The appointment must fit inside the business hours.',
      );
    }
    const endsAt = addMinutes(startsAt, offering.service.durationMinutes);
    const conflicts = await busyRanges(tenant.id, { start: startsAt, end: endsAt }, excludeId);
    if (conflicts.length > 0) {
      throw slotUnavailable();
    }
    return endsAt;
  }

  async function findOne(organizationId: string, id: string) {
    const row = await prisma.appointment.findUnique({
      where: { id },
      select: {
        ...APPOINTMENT_SUMMARY_SELECT,
        organizationId: true,
        serviceId: true,
        locationId: true,
      },
    });
    return row && row.organizationId === organizationId ? row : null;
  }

  async function get(organizationId: string, id: string): Promise<AppointmentSummary> {
    const row = await findOne(organizationId, id);
    if (!row) {
      throw new NotFoundError('Appointment not found.');
    }
    return toAppointmentSummary(row);
  }

  async function list(
    organizationId: string,
    input: ListAppointmentsInput,
  ): Promise<AppointmentSummary[]> {
    const where: Prisma.AppointmentWhereInput = {
      organizationId,
      startsAt: { lt: input.to },
      endsAt: { gt: input.from },
    };
    if (input.status) {
      where.status = toAppointmentStatusDb(input.status);
    }
    if (input.customerId) {
      where.customerId = input.customerId;
    }
    const rows = await prisma.appointment.findMany({
      where,
      select: APPOINTMENT_SUMMARY_SELECT,
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
      take: LIST_LIMIT,
    });
    return rows.map(toAppointmentSummary);
  }

  async function getSlots(
    tenant: SchedulingTenant,
    query: SlotQueryInput,
    now = new Date(),
  ): Promise<{ offering: BookableOffering; slots: Slot[] }> {
    const offering = await catalog.findBookableOffering(
      tenant.id,
      query.serviceId,
      query.locationId,
    );
    if (!offering) {
      throw offeringUnavailable('serviceId');
    }
    const hours = await businessHours.getIntervals(tenant.id);
    const rangeStart = zonedTimeToUtc(query.from, 0, tenant.timezone);
    const rangeEnd = zonedTimeToUtc(addDays(query.to, 1), 0, tenant.timezone);
    const busy = await busyRanges(tenant.id, { start: rangeStart, end: rangeEnd });
    const slots = computeAvailableSlots({
      fromDate: query.from,
      toDate: query.to,
      timeZone: tenant.timezone,
      hours,
      durationMinutes: offering.service.durationMinutes,
      busy,
      earliestStart: addMinutes(now, MIN_BOOKING_NOTICE_MINUTES),
    });
    return { offering, slots };
  }

  async function create(
    tenant: SchedulingTenant,
    input: CreateAppointmentInput,
    context: BookingContext,
  ): Promise<AppointmentSummary> {
    const now = context.now ?? new Date();
    const customer = await prisma.customer.findUnique({
      where: { organizationId_id: { organizationId: tenant.id, id: input.customerId } },
      select: { id: true },
    });
    if (!customer) {
      throw new ValidationError([{ field: 'customerId', message: 'Cliente não encontrado.' }]);
    }
    const offering = await catalog.findBookableOffering(
      tenant.id,
      input.serviceId,
      input.locationId,
    );
    if (!offering) {
      throw offeringUnavailable('serviceId');
    }
    const endsAt = await assertBookable(tenant, offering, input.startsAt, now);

    try {
      const row = await prisma.appointment.create({
        data: {
          organizationId: tenant.id,
          customerId: customer.id,
          serviceId: offering.service.id,
          locationId: offering.location.id,
          startsAt: input.startsAt,
          endsAt,
          status: toAppointmentStatusDb(input.status),
          notes: input.notes,
          source: context.source,
          conversationId: context.conversationId ?? null,
        },
        select: APPOINTMENT_SUMMARY_SELECT,
      });
      return toAppointmentSummary(row);
    } catch (error) {
      if (isExclusionViolation(error, NO_OVERLAP_CONSTRAINT)) {
        throw slotUnavailable();
      }
      throw error;
    }
  }

  async function update(
    tenant: SchedulingTenant,
    id: string,
    input: UpdateAppointmentInput,
    now = new Date(),
  ): Promise<AppointmentSummary> {
    const current = await findOne(tenant.id, id);
    if (!current) {
      throw new NotFoundError('Appointment not found.');
    }

    const data: Prisma.AppointmentUncheckedUpdateInput = {};
    if (input.notes !== undefined) {
      data.notes = input.notes;
    }

    const nextStatus = input.status === undefined ? undefined : toAppointmentStatusDb(input.status);
    const reschedules =
      (input.startsAt !== undefined && input.startsAt.getTime() !== current.startsAt.getTime()) ||
      (input.locationId !== undefined && input.locationId !== current.locationId);
    const statusChanges = nextStatus !== undefined && nextStatus !== current.status;

    if ((reschedules || statusChanges) && ALLOWED_TRANSITIONS[current.status].length === 0) {
      throw new ConflictError(
        'APPOINTMENT_LOCKED',
        'Cancelled or completed appointments cannot be changed.',
      );
    }
    if (statusChanges && !ALLOWED_TRANSITIONS[current.status].includes(nextStatus)) {
      throw new ConflictError('INVALID_STATUS_TRANSITION', 'This status change is not allowed.');
    }
    if (statusChanges) {
      data.status = nextStatus;
      if (nextStatus === 'CANCELLED') {
        data.cancelledAt = now;
      }
    }

    if (reschedules && nextStatus !== 'CANCELLED') {
      const locationId = input.locationId ?? current.locationId;
      const startsAt = input.startsAt ?? current.startsAt;
      const offering = await catalog.findBookableOffering(tenant.id, current.serviceId, locationId);
      if (!offering) {
        throw offeringUnavailable('locationId');
      }
      data.endsAt = await assertBookable(tenant, offering, startsAt, now, current.id);
      data.startsAt = startsAt;
      data.locationId = locationId;
    }

    try {
      const row = await prisma.appointment.update({
        where: { id: current.id },
        data,
        select: APPOINTMENT_SUMMARY_SELECT,
      });
      return toAppointmentSummary(row);
    } catch (error) {
      if (isExclusionViolation(error, NO_OVERLAP_CONSTRAINT)) {
        throw slotUnavailable();
      }
      throw error;
    }
  }

  async function cancel(
    tenant: SchedulingTenant,
    id: string,
    now = new Date(),
  ): Promise<AppointmentSummary> {
    const current = await findOne(tenant.id, id);
    if (!current) {
      throw new NotFoundError('Appointment not found.');
    }
    if (current.status === 'CANCELLED') {
      return toAppointmentSummary(current);
    }
    return update(tenant, id, { status: 'cancelled' satisfies AppointmentStatus }, now);
  }

  /** Lists the dates of a recurring series and whether each one can be booked right now. */
  async function previewSeries(
    tenant: SchedulingTenant,
    input: SeriesPreviewInput,
    now = new Date(),
  ): Promise<SeriesOccurrence[]> {
    const offering = await catalog.findBookableOffering(
      tenant.id,
      input.serviceId,
      input.locationId,
    );
    if (!offering) {
      throw offeringUnavailable('serviceId');
    }
    const duration = offering.service.durationMinutes;
    const dates = expandRecurrence({
      startDate: input.startDate,
      weekdays: input.weekdays,
      sessionsPerMonth: input.sessionsPerMonth,
      months: input.months,
      sessions: input.sessions,
    });
    const candidates = dates.map((localDate) => {
      const startsAt = zonedTimeToUtc(localDate, input.time, tenant.timezone);
      return { startsAt, endsAt: addMinutes(startsAt, duration) };
    });
    const first = candidates[0];
    const last = candidates.at(-1);
    if (!first || !last) {
      return [];
    }
    const hours = await businessHours.getIntervals(tenant.id);
    const busy = await busyRanges(tenant.id, { start: first.startsAt, end: last.endsAt });

    return candidates.map((candidate) => {
      let status: SeriesOccurrenceStatus = 'available';
      if (candidate.startsAt <= now) {
        status = 'past';
      } else if (!fitsBusinessHours(candidate.startsAt, duration, tenant.timezone, hours)) {
        status = 'outside_hours';
      } else if (
        busy.some((range) =>
          rangesOverlap({ start: candidate.startsAt, end: candidate.endsAt }, range),
        )
      ) {
        status = 'conflict';
      }
      return { ...candidate, status };
    });
  }

  /**
   * Books each occurrence independently: the free ones are created and the ones that became
   * unavailable are reported back, so one taken date does not block the rest of the series.
   */
  async function createSeries(
    tenant: SchedulingTenant,
    input: CreateSeriesInput,
    context: BookingContext,
  ): Promise<{ created: AppointmentSummary[]; skipped: SkippedOccurrence[] }> {
    const created: AppointmentSummary[] = [];
    const skipped: SkippedOccurrence[] = [];
    const occurrences = [...input.occurrences].sort((a, b) => a.getTime() - b.getTime());
    for (const startsAt of occurrences) {
      try {
        created.push(
          await create(
            tenant,
            {
              customerId: input.customerId,
              serviceId: input.serviceId,
              locationId: input.locationId,
              startsAt,
              notes: input.notes,
              status: input.status,
            },
            context,
          ),
        );
      } catch (error) {
        if (error instanceof AppError && SKIPPABLE_SERIES_ERRORS.has(error.code)) {
          skipped.push({ startsAt, code: error.code });
          continue;
        }
        throw error;
      }
    }
    if (created.length === 0) {
      throw new ConflictError(
        'SERIES_UNAVAILABLE',
        'None of the selected dates is available anymore.',
      );
    }
    return { created, skipped };
  }

  return { get, list, getSlots, create, update, cancel, previewSeries, createSeries };
}

export type AppointmentService = ReturnType<typeof createAppointmentService>;
