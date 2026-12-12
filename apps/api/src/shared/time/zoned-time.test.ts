import { describe, expect, it } from 'vitest';
import {
  addDays,
  daysBetween,
  describeLocalDateTime,
  isValidLocalDate,
  parseTimeOfDay,
  toZonedIso,
  weekdayOf,
  zonedParts,
  zonedTimeToUtc,
} from './zoned-time.js';

const SAO_PAULO = 'America/Sao_Paulo';

describe('zoned time helpers', () => {
  it('converts local wall-clock time in São Paulo (UTC-3) to UTC and back', () => {
    const instant = zonedTimeToUtc('2026-12-14', 9 * 60, SAO_PAULO);
    expect(instant.toISOString()).toBe('2026-12-14T12:00:00.000Z');
    expect(zonedParts(instant, SAO_PAULO)).toEqual({
      localDate: '2026-12-14',
      weekday: 1,
      minuteOfDay: 540,
    });
    expect(toZonedIso(instant, SAO_PAULO)).toBe('2026-12-14T09:00:00-03:00');
  });

  it('handles zones with daylight saving time', () => {
    expect(zonedTimeToUtc('2026-07-01', 9 * 60, 'Europe/Lisbon').toISOString()).toBe(
      '2026-07-01T08:00:00.000Z',
    );
    expect(zonedTimeToUtc('2026-12-01', 9 * 60, 'Europe/Lisbon').toISOString()).toBe(
      '2026-12-01T09:00:00.000Z',
    );
  });

  it('keeps the local date when UTC is already on the next day', () => {
    const lateEvening = new Date('2026-12-15T01:30:00.000Z');
    expect(zonedParts(lateEvening, SAO_PAULO)).toMatchObject({
      localDate: '2026-12-14',
      minuteOfDay: 22 * 60 + 30,
    });
  });

  it('does calendar arithmetic on local dates', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
    expect(daysBetween('2026-12-14', '2026-12-20')).toBe(6);
    expect(weekdayOf('2026-12-13')).toBe(0);
  });

  it('validates dates and times of day', () => {
    expect(isValidLocalDate('2026-02-29')).toBe(false);
    expect(isValidLocalDate('2028-02-29')).toBe(true);
    expect(isValidLocalDate('2026-1-01')).toBe(false);
    expect(parseTimeOfDay('09:30')).toBe(570);
    expect(parseTimeOfDay('24:00')).toBe(1440);
    expect(parseTimeOfDay('24:30')).toBeNull();
    expect(parseTimeOfDay('9:30')).toBeNull();
  });

  it('describes instants in Portuguese', () => {
    expect(describeLocalDateTime(new Date('2026-12-14T12:00:00.000Z'), SAO_PAULO)).toBe(
      'segunda-feira, 14/12/2026 às 09:00',
    );
  });
});
