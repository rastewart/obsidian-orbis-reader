import { describe, expect, it } from 'vitest';
import {
  firstDayOf,
  goalForPeriod,
  goalNoticeDue,
  goalStreak,
  goalsSetOn,
  periodEnd,
  periodMet,
  periodStart,
  periodTotal,
} from '../history-periods';
import { type DaySum, type GoalEntry, type GoalPath, settleGoals, withGoal } from '../reading-history';

/** Days of reading, by date, in seconds; listening as a second number. */
const days = (entries: Record<string, number | [number, number]>) =>
  new Map<string, DaySum>(
    Object.entries(entries).map(([d, v]) => [
      d,
      Array.isArray(v) ? { readSec: v[0], listenSec: v[1] } : { readSec: v, listenSec: 0 },
    ])
  );
/** Goals from a date, each path to a value. */
const goalsFrom = (from: string, set: Partial<Record<GoalPath, number>>, held: GoalEntry[] = []) =>
  Object.entries(set).reduce((g, [path, v]) => withGoal(g, from, path as GoalPath, v), settleGoals(held));
const MONDAY = 1;
const SUNDAY = 0;

describe('reading history periods', () => {
  it('takes the week’s first day from the setting, or the language', () => {
    expect(firstDayOf('monday', 0)).toBe(1);
    expect(firstDayOf('saturday', 1)).toBe(6);
    expect(firstDayOf('locale', 1)).toBe(1);
    expect(firstDayOf('nonsense', 0)).toBe(0);
  });

  it('finds the start and end of a week, a month and a year', () => {
    // 2026-12-16 is a Wednesday.
    expect(periodStart('2026-12-16', 'week', MONDAY)).toBe('2026-12-14');
    expect(periodStart('2026-12-16', 'week', SUNDAY)).toBe('2026-12-13');
    expect(periodEnd('2026-12-16', 'week', MONDAY)).toBe('2026-12-20');
    expect(periodStart('2026-12-14', 'week', MONDAY)).toBe('2026-12-14');
    expect(periodEnd('2027-02-10', 'month', MONDAY)).toBe('2027-02-28');
    expect(periodStart('2027-02-10', 'year', MONDAY)).toBe('2027-01-01');
    expect(periodEnd('2026-12-31', 'week', MONDAY)).toBe('2027-01-03');
  });

  it('adds a week’s minutes, listening and days read', () => {
    const d = days({ '2026-12-13': 999, '2026-12-14': [600, 300], '2026-12-15': 30, '2026-12-16': 120 });
    expect(periodTotal(d, 'minutes.week', '2026-12-16', MONDAY)).toBe(1050);
    expect(periodTotal(d, 'listening.week', '2026-12-16', MONDAY)).toBe(300);
    // A day read needs a minute: the 30 seconds on the 15th is not one.
    expect(periodTotal(d, 'days.week', '2026-12-16', MONDAY)).toBe(2);
  });

  it('judges a period by the goal on its last day, or today for the one going on', () => {
    const goals = goalsFrom('2026-12-16', { 'minutes.week': 120 }, goalsFrom('2026-12-01', { 'minutes.week': 60 }));
    expect(goalForPeriod(goals, 'minutes.week', '2026-12-08', '2026-12-16', MONDAY)).toBe(60);
    // Raised on a Wednesday, so the whole week is judged by it.
    expect(goalForPeriod(goals, 'minutes.week', '2026-12-14', '2026-12-16', MONDAY)).toBe(120);
  });

  it('meets a day by its goal, or by a minute read with no goal', () => {
    const goals = goalsFrom('2026-12-10', { 'minutes.day': 30 });
    expect(periodMet(days({ '2026-12-13': 29 * 60 }), goals, 'minutes.day', '2026-12-13', '2026-12-13', 0)).toBe(false);
    expect(periodMet(days({ '2026-12-13': 30 * 60 }), goals, 'minutes.day', '2026-12-13', '2026-12-13', 0)).toBe(true);
    expect(periodMet(days({ '2026-12-01': 59 }), goals, 'minutes.day', '2026-12-01', '2026-12-13', 0)).toBe(false);
    expect(periodMet(days({ '2026-12-01': 60 }), goals, 'minutes.day', '2026-12-01', '2026-12-13', 0)).toBe(true);
  });

  it('lists the goals set today, in their order', () => {
    const goals = goalsFrom('2026-12-01', { 'listening.day': 10, 'minutes.week': 120, 'days.week': 5 });
    expect(goalsSetOn(goals, '2026-12-16').map((g) => g.path)).toEqual(['minutes.week', 'days.week', 'listening.day']);
  });
});

describe('reading history streaks', () => {
  const daily = goalsFrom('2026-12-01', { 'minutes.day': 10 });

  it('counts the days in a row to today, and today not yet met does not break it', () => {
    const d = days({ '2026-12-10': 600, '2026-12-11': 900, '2026-12-12': 700, '2026-12-13': 120 });
    expect(goalStreak(d, daily, 'minutes.day', '2026-12-13', 0)).toEqual({ current: 3, longest: 3 });
    d.set('2026-12-13', { readSec: 600, listenSec: 0 });
    expect(goalStreak(d, daily, 'minutes.day', '2026-12-13', 0)).toEqual({ current: 4, longest: 4 });
  });

  it('breaks at a day missed and keeps the longest', () => {
    const d = days({
      '2026-12-01': 600,
      '2026-12-02': 600,
      '2026-12-03': 600,
      '2026-12-04': 100,
      '2026-12-12': 600,
      '2026-12-13': 600,
    });
    expect(goalStreak(d, daily, 'minutes.day', '2026-12-13', 0)).toEqual({ current: 2, longest: 3 });
    expect(goalStreak(d, daily, 'minutes.day', '2026-12-15', 0)).toEqual({ current: 0, longest: 3 });
  });

  it('judges a day by the goal it had, so a goal raised today leaves yesterday met', () => {
    const goals = withGoal(daily, '2026-12-13', 'minutes.day', 60);
    expect(goalStreak(days({ '2026-12-12': 600, '2026-12-13': 1200 }), goals, 'minutes.day', '2026-12-13', 0)).toEqual({
      current: 1,
      longest: 1,
    });
  });

  it('counts days read in a row with no goal', () => {
    const d = days({ '2026-12-11': 60, '2026-12-12': 3000, '2026-12-13': 30 });
    expect(goalStreak(d, [], 'minutes.day', '2026-12-13', 0)).toEqual({ current: 2, longest: 2 });
  });

  it('passes over a rest day that misses the goal, and counts one that meets it', () => {
    // 2026-12-12 and 13 are Saturday and Sunday.
    const rest = settleGoals([{ ...daily[0], restDays: ['saturday', 'sunday'] }]);
    const d = days({ '2026-12-10': 600, '2026-12-11': 600, '2026-12-13': 600, '2026-12-14': 600 });
    expect(goalStreak(d, rest, 'minutes.day', '2026-12-14', 0)).toEqual({ current: 4, longest: 4 });
    expect(goalStreak(d, daily, 'minutes.day', '2026-12-14', 0)).toEqual({ current: 2, longest: 2 });
  });

  it('lets one missed day a week pass, and breaks at the second', () => {
    const misses = settleGoals([{ ...daily[0], missesPerWeek: 1 }]);
    const d = days({ '2026-12-14': 600, '2026-12-16': 600, '2026-12-18': 600 });
    // Back from the 18th, the 17th is the week's one miss and the 15th a second: the streak is the 16th and the 18th.
    expect(goalStreak(d, misses, 'minutes.day', '2026-12-18', MONDAY)).toEqual({ current: 2, longest: 2 });
    d.set('2026-12-17', { readSec: 600, listenSec: 0 });
    expect(goalStreak(d, misses, 'minutes.day', '2026-12-18', MONDAY)).toEqual({ current: 4, longest: 4 });
  });

  it('counts weeks in a row, and the week going on does not break it', () => {
    const goals = goalsFrom('2026-11-01', { 'minutes.week': 60 });
    const d = days({ '2026-11-30': 3600, '2026-12-07': 1800, '2026-12-09': 1800, '2026-12-14': 600 });
    expect(goalStreak(d, goals, 'minutes.week', '2026-12-16', MONDAY)).toEqual({ current: 2, longest: 2 });
  });

  it('counts days-a-week goals by days read', () => {
    const goals = goalsFrom('2026-11-01', { 'days.week': 2 });
    const d = days({ '2026-12-07': 60, '2026-12-08': 60, '2026-12-14': 60, '2026-12-16': 60 });
    expect(goalStreak(d, goals, 'days.week', '2026-12-16', MONDAY)).toEqual({ current: 2, longest: 2 });
  });

  it('counts a listening goal by listening alone', () => {
    const goals = goalsFrom('2026-11-01', { 'listening.day': 10 });
    const d = days({ '2026-12-15': [3600, 0], '2026-12-16': [0, 600] });
    expect(goalStreak(d, goals, 'listening.day', '2026-12-16', MONDAY)).toEqual({ current: 1, longest: 1 });
  });
});

describe('reading history goal notices', () => {
  it('is due once a period, when the goal is met', () => {
    const goals = goalsFrom('2026-12-01', { 'minutes.day': 30, 'minutes.week': 60 });
    const d = days({ '2026-12-14': 1800, '2026-12-16': 1800 });
    expect(goalNoticeDue(d, goals, 'minutes.day', '2026-12-16', MONDAY, null)).toBe(true);
    expect(goalNoticeDue(d, goals, 'minutes.day', '2026-12-16', MONDAY, '2026-12-16')).toBe(false);
    expect(goalNoticeDue(d, goals, 'minutes.week', '2026-12-16', MONDAY, '2026-12-07')).toBe(true);
    expect(goalNoticeDue(d, goals, 'minutes.week', '2026-12-16', MONDAY, '2026-12-14')).toBe(false);
    expect(goalNoticeDue(d, goals, 'minutes.month', '2026-12-16', MONDAY, null)).toBe(false);
  });
});
