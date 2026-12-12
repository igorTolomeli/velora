/**
 * Date helpers in the business time zone (not the browser's). A "local date" is `YYYY-MM-DD`
 * in that zone; instants travel to and from the API as ISO strings.
 */
const LOCALE = 'pt-BR';
const MS_PER_MINUTE = 60_000;

const partsCache = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = partsCache.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
    partsCache.set(timeZone, formatter);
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
    month: values.month ?? 1,
    day: values.day ?? 1,
    hour: values.hour ?? 0,
    minute: values.minute ?? 0,
  };
}

function pad(value: number, length = 2): string {
  return String(value).padStart(length, '0');
}

function splitDate(localDate: string): [number, number, number] {
  const [year = 0, month = 1, day = 1] = localDate.split('-').map(Number);
  return [year, month, day];
}

export function localDateOf(instant: Date, timeZone: string): string {
  const { year, month, day } = wallClock(instant, timeZone);
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

export function todayIn(timeZone: string): string {
  return localDateOf(new Date(), timeZone);
}

export function addDays(localDate: string, days: number): string {
  const [year, month, day] = splitDate(localDate);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(localDate: string): number {
  const [year, month, day] = splitDate(localDate);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

/** Monday of the week containing `localDate`. */
export function startOfWeek(localDate: string): string {
  return addDays(localDate, -((weekdayOf(localDate) + 6) % 7));
}

function offsetMinutes(instant: Date, timeZone: string): number {
  const local = wallClock(instant, timeZone);
  const asUtc = Date.UTC(local.year, local.month - 1, local.day, local.hour, local.minute);
  const truncated = Math.floor(instant.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE;
  return Math.round((asUtc - truncated) / MS_PER_MINUTE);
}

/** The instant when the business clock shows `localDate` at `time` (`HH:MM`). */
export function zonedToInstant(localDate: string, time: string, timeZone: string): Date {
  const [year, month, day] = splitDate(localDate);
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  const naive = Date.UTC(year, month - 1, day, hours, minutes);
  let result = naive - offsetMinutes(new Date(naive), timeZone) * MS_PER_MINUTE;
  result = naive - offsetMinutes(new Date(result), timeZone) * MS_PER_MINUTE;
  return new Date(result);
}

export function formatTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, { timeZone, hour: '2-digit', minute: '2-digit' }).format(
    new Date(iso),
  );
}

export function formatDateTime(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone,
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** e.g. "seg., 14 de dez." for a local date. */
export function formatLocalDate(
  localDate: string,
  options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' },
): string {
  const [year, month, day] = splitDate(localDate);
  return new Intl.DateTimeFormat(LOCALE, { ...options, timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, day, 12)),
  );
}

/** "Hoje", "Amanhã" or a short date, relative to today in the business time zone. */
export function relativeDayLabel(iso: string, timeZone: string): string {
  const day = localDateOf(new Date(iso), timeZone);
  const today = todayIn(timeZone);
  if (day === today) {
    return 'Hoje';
  }
  if (day === addDays(today, 1)) {
    return 'Amanhã';
  }
  return formatLocalDate(day, { weekday: 'short', day: '2-digit', month: '2-digit' });
}

export const WEEKDAY_LABELS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;
