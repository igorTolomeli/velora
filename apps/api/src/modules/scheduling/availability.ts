import {
  addDays,
  addMinutes,
  daysBetween,
  MINUTES_PER_DAY,
  weekdayOf,
  zonedParts,
  zonedTimeToUtc,
} from '../../shared/time/zoned-time.js';

/** Granularity of the start times offered to customers. */
export const SLOT_STEP_MINUTES = 30;
/** Customers (and the assistant) cannot book closer to now than this. */
export const MIN_BOOKING_NOTICE_MINUTES = 60;
export const MAX_SLOT_RANGE_DAYS = 14;

export interface WeeklyInterval {
  weekday: number;
  startMinute: number;
  endMinute: number;
}

export interface TimeRange {
  start: Date;
  end: Date;
}

export interface Slot {
  startsAt: Date;
  endsAt: Date;
}

export function rangesOverlap(a: TimeRange, b: TimeRange): boolean {
  return a.start < b.end && b.start < a.end;
}

/**
 * True when `[start, start + duration)` lies entirely inside one opening interval of the local
 * day on which it starts. Appointments never span intervals or midnight.
 */
export function fitsBusinessHours(
  start: Date,
  durationMinutes: number,
  timeZone: string,
  hours: readonly WeeklyInterval[],
): boolean {
  const startParts = zonedParts(start, timeZone);
  const endParts = zonedParts(addMinutes(start, durationMinutes), timeZone);
  let endMinute: number;
  if (endParts.localDate === startParts.localDate) {
    endMinute = endParts.minuteOfDay;
  } else if (
    endParts.localDate === addDays(startParts.localDate, 1) &&
    endParts.minuteOfDay === 0
  ) {
    endMinute = MINUTES_PER_DAY;
  } else {
    return false;
  }
  if (endMinute <= startParts.minuteOfDay) {
    return false;
  }
  return hours.some(
    (interval) =>
      interval.weekday === startParts.weekday &&
      interval.startMinute <= startParts.minuteOfDay &&
      endMinute <= interval.endMinute,
  );
}

export interface SlotQuery {
  /** First and last local dates (inclusive). */
  fromDate: string;
  toDate: string;
  timeZone: string;
  hours: readonly WeeklyInterval[];
  durationMinutes: number;
  /** Existing non-cancelled appointments. */
  busy: readonly TimeRange[];
  /** Slots starting before this instant are not offered. */
  earliestStart: Date;
  stepMinutes?: number;
}

export function computeAvailableSlots(query: SlotQuery): Slot[] {
  const step = query.stepMinutes ?? SLOT_STEP_MINUTES;
  const slots: Slot[] = [];
  const dayCount = daysBetween(query.fromDate, query.toDate);

  for (let offset = 0; offset <= dayCount; offset += 1) {
    const localDate = addDays(query.fromDate, offset);
    const weekday = weekdayOf(localDate);
    const intervals = query.hours
      .filter((interval) => interval.weekday === weekday)
      .sort((a, b) => a.startMinute - b.startMinute);

    for (const interval of intervals) {
      for (
        let minute = interval.startMinute;
        minute + query.durationMinutes <= interval.endMinute;
        minute += step
      ) {
        const startsAt = zonedTimeToUtc(localDate, minute, query.timeZone);
        if (startsAt < query.earliestStart) {
          continue;
        }
        const candidate = { start: startsAt, end: addMinutes(startsAt, query.durationMinutes) };
        if (query.busy.some((range) => rangesOverlap(candidate, range))) {
          continue;
        }
        slots.push({ startsAt: candidate.start, endsAt: candidate.end });
      }
    }
  }
  return slots;
}
