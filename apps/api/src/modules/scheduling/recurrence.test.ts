import { describe, expect, it } from 'vitest';
import { weekdayOf } from '../../shared/time/zoned-time.js';
import { addMonths, expandRecurrence, MAX_SERIES_OCCURRENCES } from './recurrence.js';

/** Monday. */
const START = '2026-12-14';
const TUESDAY = 2;
const THURSDAY = 4;

describe('addMonths', () => {
  it('keeps the day of the month, clamping at the end of shorter months', () => {
    expect(addMonths('2026-12-14', 1)).toBe('2027-01-14');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-01-31', 2)).toBe('2027-03-31');
  });
});

describe('expandRecurrence', () => {
  it('books every chosen weekday when no monthly count is given', () => {
    const dates = expandRecurrence({
      startDate: START,
      weekdays: [TUESDAY, THURSDAY],
      sessionsPerMonth: null,
      months: 1,
      sessions: null,
    });
    expect(dates).toEqual([
      '2026-12-15',
      '2026-12-17',
      '2026-12-22',
      '2026-12-24',
      '2026-12-29',
      '2026-12-31',
      '2027-01-05',
      '2027-01-07',
      '2027-01-12',
    ]);
  });

  it('spreads a monthly count across the month, alternating the chosen weekdays', () => {
    const dates = expandRecurrence({
      startDate: START,
      weekdays: [TUESDAY, THURSDAY],
      sessionsPerMonth: 2,
      months: 2,
      sessions: null,
    });
    expect(dates).toEqual(['2026-12-15', '2026-12-31', '2027-01-14', '2027-02-02']);
    expect(dates.map(weekdayOf)).toEqual([TUESDAY, THURSDAY, THURSDAY, TUESDAY]);
  });

  it('stops at the session limit, whichever limit comes first', () => {
    expect(
      expandRecurrence({
        startDate: START,
        weekdays: [TUESDAY],
        sessionsPerMonth: null,
        months: null,
        sessions: 3,
      }),
    ).toEqual(['2026-12-15', '2026-12-22', '2026-12-29']);

    expect(
      expandRecurrence({
        startDate: START,
        weekdays: [TUESDAY],
        sessionsPerMonth: 1,
        months: 2,
        sessions: 10,
      }),
    ).toHaveLength(2);
  });

  it('never exceeds the series cap', () => {
    const dates = expandRecurrence({
      startDate: START,
      weekdays: [0, 1, 2, 3, 4, 5, 6],
      sessionsPerMonth: null,
      months: 12,
      sessions: null,
    });
    expect(dates).toHaveLength(MAX_SERIES_OCCURRENCES);
  });
});
