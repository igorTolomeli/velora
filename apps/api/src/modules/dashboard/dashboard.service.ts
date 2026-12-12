import type { PrismaClient } from '../../generated/prisma/client.js';
import { addDays, addMinutes, zonedParts, zonedTimeToUtc } from '../../shared/time/zoned-time.js';
import {
  APPOINTMENT_SUMMARY_SELECT,
  toAppointmentSummary,
  type AppointmentSummary,
} from '../scheduling/appointment.mapper.js';
import type { SchedulingTenant } from '../scheduling/appointment.service.js';

const UPCOMING_LIMIT = 5;
const ACTIVITY_LIMIT = 8;
const WEEK_MINUTES = 7 * 24 * 60;

export type ActivityKind =
  'appointment_booked' | 'appointment_cancelled' | 'customer_created' | 'handoff_requested';

export interface ActivityDto {
  id: string;
  kind: ActivityKind;
  occurredAt: string;
  customerName: string | null;
  serviceName: string | null;
  startsAt: string | null;
  bookedByAssistant: boolean;
}

export interface DashboardSummary {
  timezone: string;
  metrics: {
    totalCustomers: number;
    appointmentsToday: number;
    upcomingWeek: number;
    appointmentsThisMonth: number;
    assistantBookingsThisMonth: number;
    pendingHandoffs: number;
  };
  upcoming: AppointmentSummary[];
  recentActivity: ActivityDto[];
}

function monthBounds(localDate: string): { start: string; next: string } {
  const [year = 0, month = 1] = localDate.split('-').map(Number);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const pad = (value: number) => String(value).padStart(2, '0');
  return { start: `${year}-${pad(month)}-01`, next: `${nextYear}-${pad(nextMonth)}-01` };
}

export function createDashboardService(prisma: PrismaClient) {
  async function getSummary(tenant: SchedulingTenant, now = new Date()): Promise<DashboardSummary> {
    const organizationId = tenant.id;
    const today = zonedParts(now, tenant.timezone).localDate;
    const dayStart = zonedTimeToUtc(today, 0, tenant.timezone);
    const dayEnd = zonedTimeToUtc(addDays(today, 1), 0, tenant.timezone);
    const month = monthBounds(today);
    const monthStart = zonedTimeToUtc(month.start, 0, tenant.timezone);
    const monthEnd = zonedTimeToUtc(month.next, 0, tenant.timezone);
    const active = { organizationId, status: { not: 'CANCELLED' as const } };

    const [
      totalCustomers,
      appointmentsToday,
      upcomingWeek,
      appointmentsThisMonth,
      assistantBookingsThisMonth,
      pendingHandoffs,
      upcoming,
      booked,
      cancelled,
      customers,
      handoffs,
    ] = await Promise.all([
      prisma.customer.count({ where: { organizationId } }),
      prisma.appointment.count({ where: { ...active, startsAt: { gte: dayStart, lt: dayEnd } } }),
      prisma.appointment.count({
        where: { ...active, startsAt: { gte: now, lt: addMinutes(now, WEEK_MINUTES) } },
      }),
      prisma.appointment.count({
        where: { ...active, startsAt: { gte: monthStart, lt: monthEnd } },
      }),
      prisma.appointment.count({
        where: { ...active, source: 'AI_ASSISTANT', createdAt: { gte: monthStart, lt: monthEnd } },
      }),
      prisma.conversation.count({ where: { organizationId, status: 'HANDOFF' } }),
      prisma.appointment.findMany({
        where: { ...active, startsAt: { gte: now } },
        select: APPOINTMENT_SUMMARY_SELECT,
        orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        take: UPCOMING_LIMIT,
      }),
      prisma.appointment.findMany({
        where: { organizationId },
        select: {
          id: true,
          createdAt: true,
          startsAt: true,
          source: true,
          customer: { select: { fullName: true } },
          service: { select: { name: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: ACTIVITY_LIMIT,
      }),
      prisma.appointment.findMany({
        where: { organizationId, cancelledAt: { not: null } },
        select: {
          id: true,
          cancelledAt: true,
          startsAt: true,
          customer: { select: { fullName: true } },
          service: { select: { name: true } },
        },
        orderBy: { cancelledAt: 'desc' },
        take: ACTIVITY_LIMIT,
      }),
      prisma.customer.findMany({
        where: { organizationId },
        select: { id: true, fullName: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: ACTIVITY_LIMIT,
      }),
      prisma.conversation.findMany({
        where: { organizationId, status: 'HANDOFF' },
        select: { id: true, updatedAt: true, customer: { select: { fullName: true } } },
        orderBy: { updatedAt: 'desc' },
        take: ACTIVITY_LIMIT,
      }),
    ]);

    const activity: ActivityDto[] = [
      ...booked.map((row) => ({
        id: `booked:${row.id}`,
        kind: 'appointment_booked' as const,
        occurredAt: row.createdAt.toISOString(),
        customerName: row.customer.fullName,
        serviceName: row.service.name,
        startsAt: row.startsAt.toISOString(),
        bookedByAssistant: row.source === 'AI_ASSISTANT',
      })),
      ...cancelled.map((row) => ({
        id: `cancelled:${row.id}`,
        kind: 'appointment_cancelled' as const,
        occurredAt: (row.cancelledAt ?? row.startsAt).toISOString(),
        customerName: row.customer.fullName,
        serviceName: row.service.name,
        startsAt: row.startsAt.toISOString(),
        bookedByAssistant: false,
      })),
      ...customers.map((row) => ({
        id: `customer:${row.id}`,
        kind: 'customer_created' as const,
        occurredAt: row.createdAt.toISOString(),
        customerName: row.fullName,
        serviceName: null,
        startsAt: null,
        bookedByAssistant: false,
      })),
      ...handoffs.map((row) => ({
        id: `handoff:${row.id}`,
        kind: 'handoff_requested' as const,
        occurredAt: row.updatedAt.toISOString(),
        customerName: row.customer?.fullName ?? null,
        serviceName: null,
        startsAt: null,
        bookedByAssistant: false,
      })),
    ]
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, ACTIVITY_LIMIT);

    return {
      timezone: tenant.timezone,
      metrics: {
        totalCustomers,
        appointmentsToday,
        upcomingWeek,
        appointmentsThisMonth,
        assistantBookingsThisMonth,
        pendingHandoffs,
      },
      upcoming: upcoming.map(toAppointmentSummary),
      recentActivity: activity,
    };
  }

  return { getSummary };
}

export type DashboardService = ReturnType<typeof createDashboardService>;
