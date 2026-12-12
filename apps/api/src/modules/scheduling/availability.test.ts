import { describe, expect, it } from 'vitest';
import { computeAvailableSlots, fitsBusinessHours, type WeeklyInterval } from './availability.js';

const TZ = 'America/Sao_Paulo';
/** Monday 09:00–12:00 and 13:00–18:00 local time. */
const HOURS: WeeklyInterval[] = [
  { weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 },
  { weekday: 1, startMinute: 13 * 60, endMinute: 18 * 60 },
];
const MONDAY = '2026-12-14';
const SUNDAY_BEFORE = new Date('2026-12-13T12:00:00.000Z');

function times(slots: { startsAt: Date }[]): string[] {
  return slots.map((slot) => slot.startsAt.toISOString().slice(11, 16));
}

describe('fitsBusinessHours', () => {
  it('accepts appointments fully inside one interval', () => {
    expect(fitsBusinessHours(new Date('2026-12-14T12:00:00Z'), 60, TZ, HOURS)).toBe(true);
    expect(fitsBusinessHours(new Date('2026-12-14T14:00:00Z'), 60, TZ, HOURS)).toBe(true);
  });

  it('rejects appointments crossing the lunch break, closing time or a closed day', () => {
    expect(fitsBusinessHours(new Date('2026-12-14T14:30:00Z'), 60, TZ, HOURS)).toBe(false);
    expect(fitsBusinessHours(new Date('2026-12-14T20:30:00Z'), 60, TZ, HOURS)).toBe(false);
    expect(fitsBusinessHours(new Date('2026-12-15T12:00:00Z'), 60, TZ, HOURS)).toBe(false);
    expect(fitsBusinessHours(new Date('2026-12-14T11:30:00Z'), 60, TZ, HOURS)).toBe(false);
  });

  it('accepts an interval that closes at midnight', () => {
    const lateHours = [{ weekday: 1, startMinute: 22 * 60, endMinute: 24 * 60 }];
    expect(fitsBusinessHours(new Date('2026-12-15T02:00:00Z'), 60, TZ, lateHours)).toBe(true);
    expect(fitsBusinessHours(new Date('2026-12-15T02:30:00Z'), 60, TZ, lateHours)).toBe(false);
  });
});

describe('computeAvailableSlots', () => {
  it('steps through each interval where the whole service fits', () => {
    const slots = computeAvailableSlots({
      fromDate: MONDAY,
      toDate: MONDAY,
      timeZone: TZ,
      hours: HOURS,
      durationMinutes: 60,
      busy: [],
      earliestStart: SUNDAY_BEFORE,
    });
    expect(times(slots)).toEqual([
      '12:00',
      '12:30',
      '13:00',
      '13:30',
      '14:00',
      '16:00',
      '16:30',
      '17:00',
      '17:30',
      '18:00',
      '18:30',
      '19:00',
      '19:30',
      '20:00',
    ]);
    expect(slots[0]?.endsAt.toISOString()).toBe('2026-12-14T13:00:00.000Z');
  });

  it('skips slots overlapping existing appointments but allows back-to-back ones', () => {
    const slots = computeAvailableSlots({
      fromDate: MONDAY,
      toDate: MONDAY,
      timeZone: TZ,
      hours: [{ weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 }],
      durationMinutes: 60,
      busy: [{ start: new Date('2026-12-14T13:00:00Z'), end: new Date('2026-12-14T14:00:00Z') }],
      earliestStart: SUNDAY_BEFORE,
    });
    expect(times(slots)).toEqual(['12:00', '14:00']);
  });

  it('does not offer slots before the earliest allowed start', () => {
    const slots = computeAvailableSlots({
      fromDate: MONDAY,
      toDate: MONDAY,
      timeZone: TZ,
      hours: [{ weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 }],
      durationMinutes: 30,
      busy: [],
      earliestStart: new Date('2026-12-14T13:15:00Z'),
    });
    expect(times(slots)).toEqual(['13:30', '14:00', '14:30']);
  });

  it('returns nothing on closed days', () => {
    const slots = computeAvailableSlots({
      fromDate: '2026-12-15',
      toDate: '2026-12-20',
      timeZone: TZ,
      hours: HOURS,
      durationMinutes: 30,
      busy: [],
      earliestStart: SUNDAY_BEFORE,
    });
    expect(slots).toEqual([]);
  });
});
