import { describe, expect, it } from 'vitest';
import {
  dailyStreak,
  firstDayOf,
  goalDays,
  goalForPeriod,
  goalNoticeDue,
  goalStreak,
  goalsSetOn,
  hitRate,
  isRestDay,
  longestDailyRun,
  periodEnd,
  periodStart,
  periodTotal,
  weeklyStreak,
} from '../history-periods';
import {
  type DaySum,
  type GoalEntry,
  type GoalPath,
  settleGoals,
  shiftDate,
  withEntry,
  withGoal,
} from '../reading-history';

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
const NONE: ReadonlySet<string> = new Set();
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

  it('adds a week’s minutes and chapters', () => {
    const d = days({ '2026-12-13': 999, '2026-12-14': [600, 300], '2026-12-15': 30, '2026-12-16': 120 });
    d.set('2026-12-15', { readSec: 30, listenSec: 0, chapters: 2 });
    expect(periodTotal(d, 'minutes.week', '2026-12-16', MONDAY)).toBe(1050);
    expect(periodTotal(d, 'chapters.week', '2026-12-16', MONDAY)).toBe(2);
  });

  it('counts listening toward goals only on the days the reader counts it', () => {
    const d = days({ '2026-12-14': [600, 300], '2026-12-16': [0, 600] });
    d.set('2026-12-15', { readSec: 0, listenSec: 900, chapters: 1 });
    expect(periodTotal(goalDays(d, []), 'minutes.week', '2026-12-16', MONDAY)).toBe(600);
    // Chapters count listening always.
    expect(periodTotal(goalDays(d, []), 'chapters.week', '2026-12-16', MONDAY)).toBe(1);
    // Turned on from the 16th: the 16th counts its listening, the days before don't.
    const on = withEntry([], '2026-12-16', (e) => (e.countListening = true));
    expect(periodTotal(goalDays(d, on), 'minutes.week', '2026-12-16', MONDAY)).toBe(1200);
  });

  it('judges a period by the goal on its last day, or today for the one going on', () => {
    const goals = goalsFrom('2026-12-16', { 'minutes.week': 120 }, goalsFrom('2026-12-01', { 'minutes.week': 60 }));
    expect(goalForPeriod(goals, 'minutes.week', '2026-12-08', '2026-12-16', MONDAY)).toBe(60);
    // Raised on a Wednesday, so the whole week is judged by it.
    expect(goalForPeriod(goals, 'minutes.week', '2026-12-14', '2026-12-16', MONDAY)).toBe(120);
  });

  it('lists the goals set today, in their order', () => {
    const goals = goalsFrom('2026-12-01', { 'books.year': 12, 'minutes.week': 120, 'chapters.week': 5 });
    expect(goalsSetOn(goals, '2026-12-16').map((g) => g.path)).toEqual(['minutes.week', 'chapters.week', 'books.year']);
  });

  it('finds a rest day by its weekday, or by a mark', () => {
    // 2026-12-12 is a Saturday.
    const rest = withEntry([], '2026-12-01', (e) => (e.restDays = ['saturday']));
    expect(isRestDay(rest, NONE, '2026-12-12')).toBe(true);
    expect(isRestDay(rest, NONE, '2026-12-11')).toBe(false);
    expect(isRestDay(rest, new Set(['2026-12-11']), '2026-12-11')).toBe(true);
    // Before the rest days were set, a Saturday was a day like any other.
    expect(isRestDay(rest, NONE, '2026-11-28')).toBe(false);
  });
});

describe('reading history goal streaks', () => {
  const daily = goalsFrom('2026-12-01', { 'minutes.day': 10 });

  it('counts the days in a row to today, and today not yet met does not break it', () => {
    const d = days({ '2026-12-10': 600, '2026-12-11': 900, '2026-12-12': 700, '2026-12-13': 120 });
    expect(goalStreak(d, daily, NONE, 'minutes.day', '2026-12-13', 0)).toEqual({ current: 3, longest: 3 });
    d.set('2026-12-13', { readSec: 600, listenSec: 0 });
    expect(goalStreak(d, daily, NONE, 'minutes.day', '2026-12-13', 0)).toEqual({ current: 4, longest: 4 });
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
    expect(goalStreak(d, daily, NONE, 'minutes.day', '2026-12-13', 0)).toEqual({ current: 2, longest: 3 });
    expect(goalStreak(d, daily, NONE, 'minutes.day', '2026-12-15', 0)).toEqual({ current: 0, longest: 3 });
  });

  it('judges a day by the goal it had, so a goal raised today leaves yesterday met', () => {
    const goals = withGoal(daily, '2026-12-13', 'minutes.day', 60);
    const d = days({ '2026-12-12': 600, '2026-12-13': 1200 });
    expect(goalStreak(d, goals, NONE, 'minutes.day', '2026-12-13', 0)).toEqual({ current: 1, longest: 1 });
  });

  it('counts only the days with the goal in force, so a goal set today starts at 0', () => {
    const d = days({ '2026-12-08': 600, '2026-12-09': 600, '2026-12-10': 600, '2026-12-11': 600 });
    const goals = goalsFrom('2026-12-10', { 'minutes.day': 10 });
    expect(goalStreak(d, goals, NONE, 'minutes.day', '2026-12-11', 0)).toEqual({ current: 2, longest: 2 });
    expect(goalStreak(d, [], NONE, 'minutes.day', '2026-12-11', 0)).toEqual({ current: 0, longest: 0 });
  });

  it('starts over when a goal is stopped and set again', () => {
    const goals = goalsFrom('2026-12-08', { 'minutes.day': 10 }, goalsFrom('2026-12-05', { 'minutes.day': 0 }, daily));
    const read: Record<string, number> = {};
    for (let n = 1; n <= 10; n++) read[`2026-12-${String(n).padStart(2, '0')}`] = 600;
    expect(goalStreak(days(read), goals, NONE, 'minutes.day', '2026-12-10', 0)).toEqual({ current: 3, longest: 4 });
  });

  it('passes over a rest day that misses a daily goal, weekday or marked, and counts one that meets it', () => {
    // 2026-12-12 and 13 are Saturday and Sunday.
    const rest = withEntry(daily, '2026-12-01', (e) => (e.restDays = ['saturday', 'sunday']));
    const d = days({ '2026-12-10': 600, '2026-12-11': 600, '2026-12-13': 600, '2026-12-14': 600 });
    expect(goalStreak(d, rest, NONE, 'minutes.day', '2026-12-14', 0)).toEqual({ current: 4, longest: 4 });
    expect(goalStreak(d, daily, NONE, 'minutes.day', '2026-12-14', 0)).toEqual({ current: 2, longest: 2 });
    expect(goalStreak(d, daily, new Set(['2026-12-12']), 'minutes.day', '2026-12-14', 0)).toEqual({
      current: 4,
      longest: 4,
    });
  });

  it('counts weeks in a row, and the week going on does not break it', () => {
    const goals = goalsFrom('2026-11-01', { 'minutes.week': 60 });
    const d = days({ '2026-11-30': 3600, '2026-12-07': 1800, '2026-12-09': 1800, '2026-12-14': 600 });
    expect(goalStreak(d, goals, NONE, 'minutes.week', '2026-12-16', MONDAY)).toEqual({ current: 2, longest: 2 });
  });

  it('leaves a weekly goal as it is in a week with rest days', () => {
    const goals = goalsFrom('2026-11-30', { 'minutes.week': 60 });
    const d = days({ '2026-11-30': 3600, '2026-12-07': 1800 });
    const sick = new Set(['2026-12-08', '2026-12-09', '2026-12-10']);
    expect(goalStreak(d, goals, sick, 'minutes.week', '2026-12-16', MONDAY)).toEqual({ current: 0, longest: 1 });
  });
});

describe('reading history hit rates', () => {
  it('counts the weeks ended with the goal in force, without the week going on', () => {
    // From a Monday, so the week of 9 November had no goal.
    const goals = goalsFrom('2026-11-16', { 'minutes.week': 60 });
    const d = days({ '2026-11-16': 3600, '2026-11-30': 3600, '2026-12-07': 3600, '2026-12-14': 3600 });
    expect(hitRate(d, goals, NONE, 'minutes.week', '2026-12-16', MONDAY)).toEqual({ met: 3, of: 4 });
    expect(
      hitRate(d, goalsFrom('2026-12-16', { 'minutes.week': 60 }), NONE, 'minutes.week', '2026-12-16', MONDAY)
    ).toBe(null);
  });

  it('gives none until two periods have counted', () => {
    const d = days({ '2026-12-14': 600, '2026-12-15': 600 });
    const from = (date: string) =>
      hitRate(d, goalsFrom(date, { 'minutes.day': 10 }), NONE, 'minutes.day', '2026-12-16', 0);
    expect(from('2026-12-15')).toBe(null);
    expect(from('2026-12-14')).toEqual({ met: 2, of: 2 });
  });

  it('looks back 30 days for a daily goal, and leaves out a rest day that missed', () => {
    const goals = goalsFrom('2026-10-01', { 'minutes.day': 10 });
    const read: Record<string, number> = {};
    for (let n = 1; n <= 15; n++) read[`2026-12-${String(n).padStart(2, '0')}`] = 600;
    expect(hitRate(days(read), goals, NONE, 'minutes.day', '2026-12-16', 0)).toEqual({ met: 15, of: 30 });
    expect(hitRate(days(read), goals, new Set(['2026-11-20']), 'minutes.day', '2026-12-16', 0)).toEqual({
      met: 15,
      of: 29,
    });
  });
});

describe('reading history daily and weekly streaks', () => {
  it('counts the days read in a row, passing over a rest day, and today not read does not break it', () => {
    // 2026-12-12 is a Saturday, and 2026-12-14 a Monday.
    const rest = withEntry([], '2026-12-01', (e) => (e.restDays = ['saturday']));
    const d = days({ '2026-12-09': 30, '2026-12-10': 600, '2026-12-11': 60, '2026-12-13': 300 });
    expect(dailyStreak(d, rest, NONE, '2026-12-14')).toEqual({ current: 3, longest: 3 });
    expect(dailyStreak(d, [], NONE, '2026-12-14')).toEqual({ current: 1, longest: 2 });
    expect(dailyStreak(d, [], new Set(['2026-12-12']), '2026-12-14')).toEqual({ current: 3, longest: 3 });
    expect(dailyStreak(new Map(), [], NONE, '2026-12-14')).toEqual({ current: 0, longest: 0 });
  });

  it('counts listening as a day read only while the reader counts it', () => {
    const d = days({ '2026-12-12': 600, '2026-12-13': [0, 600] });
    expect(dailyStreak(goalDays(d, []), [], NONE, '2026-12-13')).toEqual({ current: 1, longest: 1 });
    const on = withEntry([], '2026-12-01', (e) => (e.countListening = true));
    expect(dailyStreak(goalDays(d, on), on, NONE, '2026-12-13')).toEqual({ current: 2, longest: 2 });
  });

  it('finds the longest run of days read between two dates', () => {
    const d = days({ '2026-12-30': 600, '2026-12-31': 600, '2027-01-01': 600, '2027-01-03': 600 });
    expect(longestDailyRun(d, [], NONE, '2027-01-01', '2027-12-31')).toBe(1);
    expect(longestDailyRun(d, [], NONE, '2026-01-01', '2026-12-31')).toBe(2);
  });

  it('counts the weeks with enough days read, and passes over one that marked rest days make up for', () => {
    // Weeks from Monday: 30 November, 7 December and 14 December, today a Wednesday.
    const read: Record<string, number> = {};
    for (const d of ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04']) read[d] = 600;
    for (const d of ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-14', '2026-12-15']) read[d] = 600;
    const sick = new Set(['2026-12-11']);
    expect(weeklyStreak(days(read), [], sick, '2026-12-16', MONDAY)).toEqual({
      current: 1,
      longest: 1,
      thisWeek: { days: 2, need: 5 },
    });
    // A marked day that was read is a day read, and makes up for no other.
    const readToo = new Set(['2026-12-10']);
    expect(weeklyStreak(days(read), [], readToo, '2026-12-16', MONDAY)?.current).toBe(0);
    // A rest weekday doesn't count toward the days.
    const friday = withEntry([], '2026-11-01', (e) => (e.restDays = ['friday']));
    expect(weeklyStreak(days(read), friday, NONE, '2026-12-16', MONDAY)).toEqual({
      current: 0,
      longest: 1,
      thisWeek: { days: 2, need: 5 },
    });
  });

  it('never adds a week for its rest days, this week or one with no reading, and goes on after it', () => {
    const week = (from: string, n: number) => Array.from({ length: n }, (_, i) => shiftDate(from, i));
    // Four days read this week after two marked, today a Saturday.
    const four = Object.fromEntries(week('2026-12-16', 4).map((d) => [d, 600]));
    expect(weeklyStreak(days(four), [], new Set(['2026-12-14', '2026-12-15']), '2026-12-19', MONDAY)).toEqual({
      current: 0,
      longest: 0,
      thisWeek: { days: 4, need: 5 },
    });
    // Read, then a week away, then read again.
    const read = Object.fromEntries([...week('2026-11-30', 5), ...week('2026-12-14', 5)].map((d) => [d, 600]));
    const away = new Set(week('2026-12-07', 7));
    expect(weeklyStreak(days(read), [], away, '2026-12-19', MONDAY)).toMatchObject({ current: 2, longest: 2 });
    expect(weeklyStreak(days(read), [], NONE, '2026-12-19', MONDAY)).toMatchObject({ current: 1, longest: 1 });
  });

  it('has no weekly streak while none is set', () => {
    const off = withEntry([], '2026-12-01', (e) => (e.weekStreakDays = 0));
    expect(weeklyStreak(days({ '2026-12-14': 600 }), off, NONE, '2026-12-16', MONDAY)).toBe(null);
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
