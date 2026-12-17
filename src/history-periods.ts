// Reading history's goals over periods, without Obsidian: days, weeks, months and years, their totals, whether a goal
// was met, the streak of each goal with rest days and one missed day a week, and when a goal's notice is due.
//
// Pure, so every rule can be tested with made-up days. The daily goal's own rules began in `reading-history.ts`; this
// carries them to every goal. See docs/design/reading-history.md, Weeks, months and years, and Streaks.

import {
  type DaySum,
  entryOn,
  type GoalEntry,
  type GoalPath,
  goalOn,
  localDate,
  shiftDate,
  WEEKDAYS,
} from './reading-history';

/** The periods a goal can be over. */
export type Period = 'day' | 'week' | 'month' | 'year';

/**
 * What a goal counts: reading and listening together in minutes, listening alone in minutes, days read, chapters read
 * or books finished.
 */
type Measure = 'minutes' | 'listening' | 'days' | 'chapters' | 'books';

/** Which day starts the week: the language's, or one the reader chose. */
export type WeekStart = 'locale' | 'sunday' | 'monday' | 'saturday';

/** The week's first day as 0 for Sunday to 6 for Saturday. `localeFirst` is the language's, in the same numbering. */
export function firstDayOf(weekStart: unknown, localeFirst: number): number {
  if (weekStart === 'sunday') return 0;
  if (weekStart === 'monday') return 1;
  if (weekStart === 'saturday') return 6;
  return localeFirst >= 0 && localeFirst <= 6 ? Math.floor(localeFirst) : 0;
}

/** A date's day of the week, 0 for Sunday. By the calendar, so a clock change is no matter. */
function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).getDay();
}

/** The first day of the period a date is in. */
export function periodStart(date: string, period: Period, firstDay: number): string {
  if (period === 'day') return date;
  if (period === 'month') return `${date.slice(0, 7)}-01`;
  if (period === 'year') return `${date.slice(0, 4)}-01-01`;
  return shiftDate(date, -((weekdayOf(date) - firstDay + 7) % 7));
}

/** The last day of the period a date is in. */
export function periodEnd(date: string, period: Period, firstDay: number): string {
  if (period === 'day') return date;
  if (period === 'week') return shiftDate(periodStart(date, 'week', firstDay), 6);
  const [y, m] = date.split('-').map(Number);
  // The day before the next month or year starts.
  return period === 'month' ? localDate(new Date(y, m, 0).getTime()) : `${y}-12-31`;
}

/** The first day of the period before the one a date is in. */
function previousPeriod(date: string, period: Period, firstDay: number): string {
  return periodStart(shiftDate(periodStart(date, period, firstDay), -1), period, firstDay);
}

/** A day read: at least a minute counted, reading and listening together. */
const DAY_READ_SEC = 60;

/** One day's amount of what a goal counts: seconds, 1 for a day read, or the chapters read or books finished. */
function amountOn(day: DaySum | undefined, measure: Measure): number {
  if (!day) return 0;
  if (measure === 'listening') return day.listenSec;
  if (measure === 'chapters') return day.chapters ?? 0;
  if (measure === 'books') return day.books ?? 0;
  const sec = day.readSec + day.listenSec;
  return measure === 'days' ? (sec >= DAY_READ_SEC ? 1 : 0) : sec;
}

/** What a goal's path says it counts and over what period. */
export function goalShape(path: GoalPath): { measure: Measure; period: Period } {
  const [group, key] = path.split('.') as [string, Period];
  const counts: Record<string, Measure> = {
    listening: 'listening',
    days: 'days',
    chapters: 'chapters',
    books: 'books',
  };
  return { measure: counts[group] ?? 'minutes', period: key };
}

/** A goal's total over the period that `date` is in: seconds, or days read, chapters read or books finished. */
export function periodTotal(days: ReadonlyMap<string, DaySum>, path: GoalPath, date: string, firstDay: number): number {
  const { measure, period } = goalShape(path);
  const end = periodEnd(date, period, firstDay);
  let total = 0;
  for (let d = periodStart(date, period, firstDay); d <= end; d = shiftDate(d, 1))
    total += amountOn(days.get(d), measure);
  return total;
}

/** Whether a goal counts whole things, days, chapters or books, and not time. */
const countsThings = (path: GoalPath): boolean => {
  const { measure } = goalShape(path);
  return measure !== 'minutes' && measure !== 'listening';
};

/** The value a goal must reach, in the total's own units: seconds for time, otherwise the things it counts. */
export const goalTarget = (path: GoalPath, goal: number): number => (countsThings(path) ? goal : goal * 60);

/**
 * The goal a period is judged by: the one in force on its last day, or today for the period still going. So lowering a
 * goal today judges today's week by the new goal, and last week keeps the old one.
 */
export function goalForPeriod(
  goals: readonly GoalEntry[],
  path: GoalPath,
  date: string,
  today: string,
  firstDay: number
): number {
  const end = periodEnd(date, goalShape(path).period, firstDay);
  return goalOn(goals, end < today ? end : today, path);
}

/**
 * Whether a period met its goal. **A period with no goal in force meets it by having a day read**, as the daily
 * streak always has, so a goal set this week does not undo the weeks read before it.
 */
export function periodMet(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  path: GoalPath,
  date: string,
  today: string,
  firstDay: number
): boolean {
  const goal = goalForPeriod(goals, path, date, today, firstDay);
  if (goal > 0) return periodTotal(days, path, date, firstDay) >= goalTarget(path, goal);
  return dayReadIn(days, path, date, firstDay);
}

/** Whether the period `date` is in has a day read, whatever its period. */
function dayReadIn(days: ReadonlyMap<string, DaySum>, path: GoalPath, date: string, firstDay: number): boolean {
  const { period } = goalShape(path);
  const end = periodEnd(date, period, firstDay);
  for (let d = periodStart(date, period, firstDay); d <= end; d = shiftDate(d, 1)) {
    if (amountOn(days.get(d), 'days') > 0) return true;
  }
  return false;
}

/** A goal's streak: periods in a row that met it, to the current one, and the most there have ever been. */
interface GoalStreak {
  current: number;
  longest: number;
}

/**
 * What a day that missed a daily goal does to the streak: breaks it, or is passed over because it is a rest day or
 * the week's one allowed miss. `missed` holds the weeks whose miss is used.
 */
function dayMissed(goals: readonly GoalEntry[], date: string, firstDay: number, missed: Set<string>): 'skip' | 'break' {
  const entry = entryOn(goals, date);
  if (entry.restDays.includes(WEEKDAYS[weekdayOf(date)])) return 'skip';
  const week = periodStart(date, 'week', firstDay);
  if (entry.missesPerWeek === 1 && !missed.has(week)) {
    missed.add(week);
    return 'skip';
  }
  return 'break';
}

/**
 * A goal's streak. **The period still going does not break it**: until it is met, the streak is counted to the period
 * before. For a daily goal, a rest day that misses the goal is passed over, and so is one missed day a week when
 * `missesPerWeek` is 1. Either adds nothing. The longest is worked out from the days, so it needs no field of its own.
 */
export function goalStreak(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  path: GoalPath,
  today: string,
  firstDay: number
): GoalStreak {
  const { period } = goalShape(path);
  const met = (date: string) => periodMet(days, goals, path, date, today, firstDay);
  const read = [...days.keys()].filter((d) => d <= today && amountOn(days.get(d), 'days') > 0).sort();
  if (!read.length) return { current: 0, longest: 0 };
  const first = periodStart(read[0], period, firstDay);

  // Current: back from the period now, or the one before while it isn't met yet.
  let current = 0;
  const missedBack = new Set<string>();
  let d = met(today) ? periodStart(today, period, firstDay) : previousPeriod(today, period, firstDay);
  for (; d >= first; d = previousPeriod(d, period, firstDay)) {
    if (met(d)) current++;
    else if (period !== 'day' || dayMissed(goals, d, firstDay, missedBack) === 'break') break;
  }

  // Longest: forward from the first period read, with the same rules.
  let longest = 0;
  let run = 0;
  const missedForward = new Set<string>();
  const now = periodStart(today, period, firstDay);
  for (let p = first; p <= now; p = periodStart(shiftDate(periodEnd(p, period, firstDay), 1), period, firstDay)) {
    if (met(p)) run++;
    else if (p === now) break;
    else if (period !== 'day' || dayMissed(goals, p, firstDay, missedForward) === 'break') run = 0;
    longest = Math.max(longest, run);
  }
  return { current, longest: Math.max(longest, current) };
}

/** Every goal a reader can set, in the order they are shown. */
export const GOAL_PATHS: readonly GoalPath[] = [
  'minutes.day',
  'minutes.week',
  'minutes.month',
  'minutes.year',
  'days.week',
  'chapters.day',
  'listening.day',
  'listening.week',
  'listening.month',
  'listening.year',
  'books.week',
  'books.month',
  'books.year',
];

/** The goals in force today, each with its value, in the order they are shown. */
export function goalsSetOn(goals: readonly GoalEntry[], today: string): { path: GoalPath; goal: number }[] {
  return GOAL_PATHS.map((path) => ({ path, goal: goalOn(goals, today, path) })).filter((g) => g.goal > 0);
}

/**
 * Whether a goal's notice is due: met this period, and not yet shown for it on this device. `noticedFor` is the first
 * day of the period the last notice was shown for.
 */
export function goalNoticeDue(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  path: GoalPath,
  today: string,
  firstDay: number,
  noticedFor: string | null
): boolean {
  const goal = goalForPeriod(goals, path, today, today, firstDay);
  if (goal <= 0) return false;
  if (noticedFor === periodStart(today, goalShape(path).period, firstDay)) return false;
  return periodTotal(days, path, today, firstDay) >= goalTarget(path, goal);
}
