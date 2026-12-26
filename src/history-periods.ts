// Reading history's goals and streaks over periods, without Obsidian: days, weeks, months and years, their totals,
// whether a goal was met, each goal's streak and hit rate, the daily and weekly streaks apart from any goal, rest days,
// and when a goal's notice is due.
//
// Pure, so every rule can be tested with made-up days. Goals and streaks count the days `goalDays` gives, with
// listening only where the reader counts it. See docs/design/reading-streaks-and-goals.md, Weeks, months and years, and
// Streaks.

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

/** What a goal counts: time in minutes, chapters read or books finished. */
type Measure = 'minutes' | 'chapters' | 'books';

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
export function weekdayOf(date: string): number {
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

/** The first day of the period after the one a date is in. */
function nextPeriod(date: string, period: Period, firstDay: number): string {
  return shiftDate(periodEnd(date, period, firstDay), 1);
}

/** A day read: at least a minute counted. */
export const DAY_READ_SEC = 60;

/**
 * The days as goals and streaks count them: listening only on the days `countListening` is on, by the entry in force
 * that day. Chapters and books are left as they are, since they count listening always. Statistics use the days as
 * they are.
 */
export function goalDays(days: ReadonlyMap<string, DaySum>, goals: readonly GoalEntry[]): Map<string, DaySum> {
  const out = new Map<string, DaySum>();
  for (const [date, day] of days) {
    out.set(date, !day.listenSec || entryOn(goals, date).countListening ? day : { ...day, listenSec: 0 });
  }
  return out;
}

/** Whether a day is a day read: at least a minute counted. Give it a day from `goalDays`. */
const isDayRead = (day: DaySum | undefined): boolean => !!day && day.readSec + day.listenSec >= DAY_READ_SEC;

/** One day's amount of what a goal counts: seconds, or the chapters read or books finished. */
function amountOn(day: DaySum | undefined, measure: Measure): number {
  if (!day) return 0;
  if (measure === 'chapters') return day.chapters ?? 0;
  if (measure === 'books') return day.books ?? 0;
  return day.readSec + day.listenSec;
}

/** What a goal's path says it counts and over what period. */
export function goalShape(path: GoalPath): { measure: Measure; period: Period } {
  const [group, key] = path.split('.') as [Measure, Period];
  return { measure: group, period: key };
}

/** A goal's total over the period that `date` is in: seconds, or chapters read or books finished. */
export function periodTotal(days: ReadonlyMap<string, DaySum>, path: GoalPath, date: string, firstDay: number): number {
  const { measure, period } = goalShape(path);
  const end = periodEnd(date, period, firstDay);
  let total = 0;
  for (let d = periodStart(date, period, firstDay); d <= end; d = shiftDate(d, 1))
    total += amountOn(days.get(d), measure);
  return total;
}

/** The value a goal must reach, in the total's own units: seconds for time, otherwise the things it counts. */
const goalTarget = (path: GoalPath, goal: number): number => (goalShape(path).measure === 'minutes' ? goal * 60 : goal);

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

/** Whether a date is a rest day: a rest weekday of the entry in force that day, or a day the reader marked. */
export function isRestDay(goals: readonly GoalEntry[], marked: ReadonlySet<string>, date: string): boolean {
  return marked.has(date) || entryOn(goals, date).restDays.includes(WEEKDAYS[weekdayOf(date)]);
}

/** A streak: periods in a row to the current one, and the most there have ever been. */
export interface Streak {
  current: number;
  longest: number;
}

/** What a period does to a streak: adds to it, is passed over, or breaks it. */
type Step = 'add' | 'skip' | 'break';

/**
 * A streak over the periods from `first` to `now`, by what each does. **The period still going doesn't break it**:
 * until it adds, the streak is counted to the period before. A period passed over neither adds nor breaks.
 */
function streakOver(
  first: string,
  now: string,
  step: (period: string) => Step,
  next: (period: string) => string,
  prev: (period: string) => string
): Streak {
  const seen = new Map<string, Step>();
  const stepOf = (p: string): Step => {
    let held = seen.get(p);
    if (!held) {
      held = step(p);
      seen.set(p, held);
    }
    return held;
  };
  let current = 0;
  for (let p = stepOf(now) === 'add' ? now : prev(now); p >= first; p = prev(p)) {
    const s = stepOf(p);
    if (s === 'add') current++;
    else if (s === 'break') break;
  }
  let longest = 0;
  let run = 0;
  for (let p = first; p <= now; p = next(p)) {
    const s = stepOf(p);
    if (s === 'add') run++;
    else if (s === 'break' && p !== now) run = 0;
    longest = Math.max(longest, run);
  }
  return { current, longest: Math.max(longest, current) };
}

/** What a period was for a goal: met, missed, passed over as a daily goal's rest day that missed, or without the goal. */
function goalState(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  marked: ReadonlySet<string>,
  path: GoalPath,
  date: string,
  today: string,
  firstDay: number
): 'met' | 'missed' | 'skip' | 'none' {
  const goal = goalForPeriod(goals, path, date, today, firstDay);
  if (goal <= 0) return 'none';
  if (periodTotal(days, path, date, firstDay) >= goalTarget(path, goal)) return 'met';
  return goalShape(path).period === 'day' && isRestDay(goals, marked, date) ? 'skip' : 'missed';
}

/** The first date a goal was in force, or null if it never was. */
function goalSince(goals: readonly GoalEntry[], path: GoalPath): string | null {
  return goals.find((g) => goalOn([g], g.from, path) > 0)?.from ?? null;
}

/**
 * A goal's streak: the periods in a row that met it. **Only periods with the goal in force count**, so a period without
 * it ends the streak, and a goal stopped and set again starts over. For a daily goal, a rest day that misses is passed
 * over. For a longer goal, rest days change nothing. Give it the days from `goalDays`.
 */
export function goalStreak(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  marked: ReadonlySet<string>,
  path: GoalPath,
  today: string,
  firstDay: number
): Streak {
  const since = goalSince(goals, path);
  if (!since || since > today) return { current: 0, longest: 0 };
  const { period } = goalShape(path);
  const state = (p: string) => goalState(days, goals, marked, path, p, today, firstDay);
  return streakOver(
    periodStart(since, period, firstDay),
    periodStart(today, period, firstDay),
    (p) => {
      const s = state(p);
      return s === 'met' ? 'add' : s === 'skip' ? 'skip' : 'break';
    },
    (p) => nextPeriod(p, period, firstDay),
    (p) => previousPeriod(p, period, firstDay)
  );
}

/** How many periods back a goal's hit rate looks, by its period. */
const HIT_RATE_WINDOW: Record<Period, number> = { day: 30, week: 12, month: 12, year: 5 };
/** The fewest periods a hit rate is given for. "1 of the last 1 day" says no more than the streak. */
const HIT_RATE_LEAST = 2;

/**
 * A goal's hit rate: of the periods ended in its window with the goal in force, how many met it, e.g. 9 of the last
 * 12 weeks. The period still going isn't counted, and for a daily goal neither is a rest day that missed. Null until two
 * periods count. Give it the days from `goalDays`.
 */
export function hitRate(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  marked: ReadonlySet<string>,
  path: GoalPath,
  today: string,
  firstDay: number
): { met: number; of: number } | null {
  const { period } = goalShape(path);
  let met = 0;
  let of = 0;
  let p = previousPeriod(today, period, firstDay);
  for (let i = 0; i < HIT_RATE_WINDOW[period]; i++, p = previousPeriod(p, period, firstDay)) {
    const s = goalState(days, goals, marked, path, p, today, firstDay);
    if (s === 'met') met++;
    if (s === 'met' || s === 'missed') of++;
  }
  return of >= HIT_RATE_LEAST ? { met, of } : null;
}

/** The first day read, or null with none. */
function firstDayRead(days: ReadonlyMap<string, DaySum>, today: string): string | null {
  const read = [...days].filter(([d, day]) => d <= today && isDayRead(day)).map(([d]) => d);
  return read.length ? read.sort()[0] : null;
}

/** What a day does to the daily streak: a day read adds, a rest day not read is passed over, any other day breaks. */
function dayStep(days: ReadonlyMap<string, DaySum>, goals: readonly GoalEntry[], marked: ReadonlySet<string>) {
  return (date: string): Step =>
    isDayRead(days.get(date)) ? 'add' : isRestDay(goals, marked, date) ? 'skip' : 'break';
}

/**
 * The daily streak: the days in a row with a day read, apart from any goal. A rest day not read is passed over, and
 * today doesn't break it until today ends. Give it the days from `goalDays`.
 */
export function dailyStreak(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  marked: ReadonlySet<string>,
  today: string
): Streak {
  const first = firstDayRead(days, today);
  if (!first) return { current: 0, longest: 0 };
  return streakOver(
    first,
    today,
    dayStep(days, goals, marked),
    (d) => shiftDate(d, 1),
    (d) => shiftDate(d, -1)
  );
}

/** The longest daily streak between two dates, both included, for a year in review. Give it the days from `goalDays`. */
export function longestDailyRun(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  marked: ReadonlySet<string>,
  from: string,
  to: string
): number {
  const step = dayStep(days, goals, marked);
  let longest = 0;
  let run = 0;
  for (let d = from; d <= to; d = shiftDate(d, 1)) {
    const s = step(d);
    if (s === 'add') run++;
    else if (s === 'break') run = 0;
    longest = Math.max(longest, run);
  }
  return longest;
}

/** The weekly streak, with the week still going: its days read so far and the days it needs. */
interface WeeklyStreak extends Streak {
  thisWeek: { days: number; need: number };
}

/**
 * The weekly streak: the weeks in a row with at least `weekStreakDays` days read, by the entry in force on the week's
 * last day, or today for this week. **A week short of it that its marked rest days make up for is passed over**, so
 * rest days keep the streak and never add to it. Rest weekdays change nothing here. A week with no number set breaks
 * it. Null while today's entry sets none. Give it the days from `goalDays`.
 */
export function weeklyStreak(
  days: ReadonlyMap<string, DaySum>,
  goals: readonly GoalEntry[],
  marked: ReadonlySet<string>,
  today: string,
  firstDay: number
): WeeklyStreak | null {
  const needOn = (week: string): number => {
    const end = periodEnd(week, 'week', firstDay);
    return entryOn(goals, end < today ? end : today).weekStreakDays;
  };
  const daysIn = (week: string): { read: number; rest: number } => {
    const n = { read: 0, rest: 0 };
    for (let i = 0, d = week; i < 7 && d <= today; i++, d = shiftDate(d, 1)) {
      if (isDayRead(days.get(d))) n.read++;
      else if (marked.has(d)) n.rest++;
    }
    return n;
  };
  const now = periodStart(today, 'week', firstDay);
  const need = needOn(now);
  if (need <= 0) return null;
  const thisWeek = { days: daysIn(now).read, need };
  const first = firstDayRead(days, today);
  if (!first) return { current: 0, longest: 0, thisWeek };
  const streak = streakOver(
    periodStart(first, 'week', firstDay),
    now,
    (week) => {
      const n = needOn(week);
      const { read, rest } = daysIn(week);
      if (n <= 0 || read + rest < n) return 'break';
      return read >= n ? 'add' : 'skip';
    },
    (week) => nextPeriod(week, 'week', firstDay),
    (week) => previousPeriod(week, 'week', firstDay)
  );
  return { ...streak, thisWeek };
}

/** Every goal a reader can set, in the order they are shown. */
export const GOAL_PATHS: readonly GoalPath[] = [
  'minutes.day',
  'minutes.week',
  'minutes.month',
  'chapters.day',
  'chapters.week',
  'chapters.month',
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
 * day of the period the last notice was shown for. Give it the days from `goalDays`.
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
