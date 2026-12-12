/**
 * Calendar helpers for an IANA time zone, built on `Intl` so no time zone database has to be
 * bundled. Business hours are stored as local wall-clock minutes; appointments as UTC instants.
 * A "local date" is a `YYYY-MM-DD` string in the organization's time zone.
 */

export const MINUTES_PER_DAY = 24 * 60;
const MS_PER_MINUTE = 60_000;
const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface ZonedParts {
  localDate: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** Minutes after local midnight. */
  minuteOfDay: number;
}

const formatterCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

function wallClock(instant: Date, timeZone: string) {
  const values: Record<string, number> = {};
  for (const part of partsFormatter(timeZone).formatToParts(instant)) {
    if (part.type !== 'literal') {
      values[part.type] = Number(part.value);
    }
  }
  return {
    year: values.year ?? 0,
    month: values.month ?? 0,
    day: values.day ?? 0,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
    second: values.second ?? 0,
  };
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    partsFormatter(timeZone);
    return true;
  } catch {
    return false;
  }
}

export function isValidLocalDate(value: string): boolean {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function parseLocalDate(localDate: string): { year: number; month: number; day: number } {
  const match = LOCAL_DATE_PATTERN.exec(localDate);
  if (!match || !isValidLocalDate(localDate)) {
    throw new Error(`Invalid local date "${localDate}".`);
  }
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

/** Offset of the time zone from UTC at `instant`, in minutes (e.g. -180 for America/Sao_Paulo). */
export function timeZoneOffsetMinutes(instant: Date, timeZone: string): number {
  const local = wallClock(instant, timeZone);
  const asUtc = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second,
  );
  const instantSeconds = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((asUtc - instantSeconds) / MS_PER_MINUTE);
}

export function zonedParts(instant: Date, timeZone: string): ZonedParts {
  const local = wallClock(instant, timeZone);
  const localDate = `${pad(local.year, 4)}-${pad(local.month)}-${pad(local.day)}`;
  return {
    localDate,
    weekday: weekdayOf(localDate),
    minuteOfDay: local.hour * 60 + local.minute,
  };
}

/**
 * The instant at which the wall clock in `timeZone` shows `localDate` + `minuteOfDay`.
 * Wall-clock times skipped by a DST jump resolve to the instant just after the jump.
 */
export function zonedTimeToUtc(localDate: string, minuteOfDay: number, timeZone: string): Date {
  const { year, month, day } = parseLocalDate(localDate);
  const naiveUtc = Date.UTC(year, month - 1, day, 0, minuteOfDay);
  let offset = timeZoneOffsetMinutes(new Date(naiveUtc), timeZone);
  let result = naiveUtc - offset * MS_PER_MINUTE;
  const correctedOffset = timeZoneOffsetMinutes(new Date(result), timeZone);
  if (correctedOffset !== offset) {
    offset = correctedOffset;
    result = naiveUtc - offset * MS_PER_MINUTE;
  }
  return new Date(result);
}

export function weekdayOf(localDate: string): number {
  const { year, month, day } = parseLocalDate(localDate);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function addDays(localDate: string, days: number): string {
  const { year, month, day } = parseLocalDate(localDate);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  const a = parseLocalDate(from);
  const b = parseLocalDate(to);
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) /
      (MINUTES_PER_DAY * MS_PER_MINUTE),
  );
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MS_PER_MINUTE);
}

export function formatMinuteOfDay(minuteOfDay: number): string {
  return `${pad(Math.floor(minuteOfDay / 60))}:${pad(minuteOfDay % 60)}`;
}

/** Parses `HH:MM` (00:00–24:00) into minutes after midnight; `null` when invalid. */
export function parseTimeOfDay(value: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  if (!match) {
    return null;
  }
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (minutes > 59 || hours > 24 || (hours === 24 && minutes !== 0)) {
    return null;
  }
  return hours * 60 + minutes;
}

/** ISO 8601 with the local offset, e.g. `2026-12-14T09:00:00-03:00`. */
export function toZonedIso(instant: Date, timeZone: string): string {
  const local = wallClock(instant, timeZone);
  const offset = timeZoneOffsetMinutes(instant, timeZone);
  const sign = offset < 0 ? '-' : '+';
  const absolute = Math.abs(offset);
  return (
    `${pad(local.year, 4)}-${pad(local.month)}-${pad(local.day)}` +
    `T${pad(local.hour)}:${pad(local.minute)}:${pad(local.second)}` +
    `${sign}${pad(Math.floor(absolute / 60))}:${pad(absolute % 60)}`
  );
}

export const WEEKDAY_NAMES_PT = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
] as const;

/** e.g. `segunda-feira, 14/12/2026 às 09:00`. */
export function describeLocalDateTime(instant: Date, timeZone: string): string {
  const { localDate, weekday, minuteOfDay } = zonedParts(instant, timeZone);
  return `${describeLocalDate(localDate, weekday)} às ${formatMinuteOfDay(minuteOfDay)}`;
}

export function describeLocalDate(localDate: string, weekday = weekdayOf(localDate)): string {
  const [year, month, day] = localDate.split('-');
  return `${WEEKDAY_NAMES_PT[weekday] ?? ''}, ${day}/${month}/${year}`;
}
