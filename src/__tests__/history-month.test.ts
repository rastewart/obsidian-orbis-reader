import { describe, expect, it } from 'vitest';
import { lookOf, monthAway, monthCells, monthDates, monthTotal, shadeOf } from '../history-month';
import type { DaySum } from '../reading-history';

const TODAY = '2026-12-24';
const day = (readSec: number, listenSec = 0): DaySum => ({ readSec, listenSec });

describe('a month of reading history', () => {
  it('steps across a year, and stops at the first and last months there are', () => {
    const step = (month: string, by: number) => monthAway(month, by, '2025-01', '2027-12');
    expect(step('2026-03', 1)).toBe('2026-04');
    expect(step('2026-01', -1)).toBe('2025-12');
    expect(step('2025-12', 1)).toBe('2026-01');
    expect(step('2025-01', -1)).toBeNull();
    expect(step('2027-12', 1)).toBeNull();
  });

  it('puts the 1st under its weekday, from the week’s first day, in only the weeks it has', () => {
    // December 1, 2026 is a Tuesday.
    const sunday = monthCells('2026-12', 0);
    expect(sunday.slice(0, 3)).toEqual([null, null, '2026-12-01']);
    expect(sunday.filter(Boolean)).toHaveLength(31);
    expect(monthCells('2026-12', 1).slice(0, 2)).toEqual([null, '2026-12-01']);
    // February 2026 starts on a Sunday and fills four weeks. August 2026 starts on a Saturday and needs six.
    const weeks = ['2026-02', '2026-12', '2026-08'].map((m) => monthCells(m, 0).length / 7);
    expect(weeks).toEqual([4, 5, 6]);
    expect(monthDates('2028-02').at(-1)).toBe('2028-02-29');
  });

  it('adds up its own days, and counts a day read from a minute', () => {
    const days = new Map([
      ['2026-11-30', day(900)],
      ['2026-12-01', day(30)],
      ['2026-12-23', day(600, 300)],
      ['2026-12-24', day(120)],
    ]);
    const look = lookOf(days, TODAY, [], new Set());
    expect(monthTotal(look, '2026-12')).toEqual({ sec: 1050, daysRead: 2 });
    expect(monthTotal(look, '2026-10')).toEqual({ sec: 0, daysRead: 0 });
  });

  it('tells a weekly rest day from a day marked, before today and after it', () => {
    const goals = [{ from: '2026-01-01', minutes: {}, restDays: ['friday'] }] as unknown as Parameters<
      typeof lookOf
    >[2];
    const look = lookOf(new Map(), TODAY, goals, new Set(['2026-12-11', '2026-12-30']));
    // December 11, 18 and 25, 2026 are Fridays. One that is also marked is a marked one.
    const kinds = ['2026-12-11', '2026-12-17', '2026-12-18', '2026-12-25', '2026-12-30'].map((d) => look.restOn(d));
    expect(kinds).toEqual(['marked', null, 'weekly', 'weekly', 'marked']);
    expect([shadeOf(look, TODAY), shadeOf(look, '2026-12-25')]).toEqual(['0', 'later']);
  });

  it('judges a weekly rest day by the setting on that day, and says whether it is still chosen', () => {
    const goals = [
      { from: '2026-12-01', restDays: ['saturday'] },
      { from: '2026-12-21', restDays: ['sunday'] },
    ] as unknown as Parameters<typeof lookOf>[2];
    const look = lookOf(new Map(), TODAY, goals, new Set());
    // December 19 and 26, 2026 are Saturdays, and the 20th and 27th Sundays.
    const kinds = ['2026-12-19', '2026-12-20', '2026-12-26', '2026-12-27'].map((d) => look.restOn(d));
    expect(kinds).toEqual(['weekly', null, null, 'weekly']);
    expect([look.chosenNow('2026-12-19'), look.chosenNow('2026-12-27')]).toEqual([false, true]);
  });
});
