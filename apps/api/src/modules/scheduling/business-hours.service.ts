import type { PrismaClient } from '../../generated/prisma/client.js';
import { formatMinuteOfDay } from '../../shared/time/zoned-time.js';
import type { WeeklyInterval } from './availability.js';

export interface BusinessHoursDto {
  weekday: number;
  start: string;
  end: string;
}

export function toBusinessHoursDto(intervals: readonly WeeklyInterval[]): BusinessHoursDto[] {
  return intervals.map((interval) => ({
    weekday: interval.weekday,
    start: formatMinuteOfDay(interval.startMinute),
    end: formatMinuteOfDay(interval.endMinute),
  }));
}

export function createBusinessHoursService(prisma: PrismaClient) {
  async function getIntervals(organizationId: string): Promise<WeeklyInterval[]> {
    return prisma.businessHours.findMany({
      where: { organizationId },
      select: { weekday: true, startMinute: true, endMinute: true },
      orderBy: [{ weekday: 'asc' }, { startMinute: 'asc' }],
    });
  }

  /** Replaces the whole weekly schedule atomically. Existing appointments are kept as they are. */
  async function replace(
    organizationId: string,
    intervals: readonly WeeklyInterval[],
  ): Promise<WeeklyInterval[]> {
    await prisma.$transaction([
      prisma.businessHours.deleteMany({ where: { organizationId } }),
      prisma.businessHours.createMany({
        data: intervals.map((interval) => ({ organizationId, ...interval })),
      }),
    ]);
    return getIntervals(organizationId);
  }

  return { getIntervals, replace };
}

export type BusinessHoursService = ReturnType<typeof createBusinessHoursService>;
