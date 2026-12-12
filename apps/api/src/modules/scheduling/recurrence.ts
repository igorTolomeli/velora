import { addDays, daysBetween, weekdayOf } from '../../shared/time/zoned-time.js';

export const MAX_SERIES_MONTHS = 12;
export const MAX_SERIES_OCCURRENCES = 100;

export interface RecurrenceRule {
  /** First local date considered (inclusive). */
  startDate: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekdays: readonly number[];
  /** Sessions picked inside each month; `null` books every matching weekday. */
  sessionsPerMonth: number | null;
  /** The series stops at whichever limit is reached first; at least one must be set. */
  months: number | null;
  sessions: number | null;
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Same day `months` later, clamped to the end of shorter months (31/01 + 1 → 28/02). */
export function addMonths(localDate: string, months: number): string {
  const [year = 0, month = 1, day = 1] = localDate.split('-').map(Number);
  const target = new Date(Date.UTC(year, month - 1 + months, 1));
  const targetYear = target.getUTCFullYear();
  const targetMonth = target.getUTCMonth() + 1;
  const clampedDay = Math.min(day, daysInMonth(targetYear, targetMonth));
  return `${String(targetYear).padStart(4, '0')}-${String(targetMonth).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Picks `count` dates spread evenly across the month, rotating through the chosen weekdays so
 * "Tuesday and Thursday, twice a month" yields one Tuesday and one Thursday about two weeks apart.
 */
function pickEvenly(candidates: readonly string[], count: number | null): string[] {
  if (count === null || count >= candidates.length) {
    return [...candidates];
  }
  const weekdayOrder = [...new Set(candidates.map(weekdayOf))];
  const picked: string[] = [];
  for (let k = 0; k < count; k += 1) {
    const base = Math.floor((k * candidates.length) / count);
    const limit = Math.floor(((k + 1) * candidates.length) / count);
    const wanted = weekdayOrder[k % weekdayOrder.length];
    let index = base;
    for (let probe = base; probe < limit; probe += 1) {
      if (weekdayOf(candidates[probe] ?? '') === wanted) {
        index = probe;
        break;
      }
    }
    const date = candidates[index];
    if (date) {
      picked.push(date);
    }
  }
  return picked;
}

/** Local dates of a recurring series, in order. Months are counted from `startDate`. */
export function expandRecurrence(rule: RecurrenceRule): string[] {
  const weekdays = new Set(rule.weekdays);
  const monthCount = Math.min(rule.months ?? MAX_SERIES_MONTHS, MAX_SERIES_MONTHS);
  const limit = Math.min(rule.sessions ?? MAX_SERIES_OCCURRENCES, MAX_SERIES_OCCURRENCES);
  const dates: string[] = [];

  for (let month = 0; month < monthCount && dates.length < limit; month += 1) {
    const windowStart = addMonths(rule.startDate, month);
    const windowEnd = addMonths(rule.startDate, month + 1);
    const candidates: string[] = [];
    for (let date = windowStart; daysBetween(date, windowEnd) > 0; date = addDays(date, 1)) {
      if (weekdays.has(weekdayOf(date))) {
        candidates.push(date);
      }
    }
    for (const date of pickEvenly(candidates, rule.sessionsPerMonth)) {
      if (dates.length >= limit) {
        break;
      }
      dates.push(date);
    }
  }
  return dates;
}
