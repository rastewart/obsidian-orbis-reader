// Reading history's bests and years, without Obsidian: personal bests, the milestones reached, a year in review and
// how dark a day's square is in the year calendar.
//
// Pure, so every rule can be tested with a made-up year of days. Worked out from the days the hub adds up from every
// device's rollup, so none of it needs a field of its own. See docs/design/reading-streaks-and-goals.md, Bests and
// milestones.

import { dailyStreak, goalDays, longestDailyRun, periodStart, weeklyStreak } from './history-periods';
import { type DaySum, type GoalEntry, type Rollup, shiftDate } from './reading-history';

/** A day read: at least a minute counted, reading and listening together. */
const DAY_READ_SEC = 60;

const secOf = (day: DaySum | undefined): number => (day ? day.readSec + day.listenSec : 0);

/** A best, with the date it starts on: a day, the first day of a week or month, or a year's first day. */
interface Best {
  start: string;
  amount: number;
}

/** The reader's bests across every year. A best is null until there is one. */
interface PersonalBests {
  /** The longest daily streak, with its rest days and rules, whatever the goals. */
  longestRun: number;
  /** The longest weekly streak, with its rules, or null while there is no weekly streak. */
  longestWeeks: number | null;
  /** The most minutes in a day, a week and a month, as seconds. */
  day: Best | null;
  week: Best | null;
  month: Best | null;
  /** The most chapters read in a day, and books finished in a year. */
  chapters: Best | null;
  books: Best | null;
}

/** Add `amount` to the total kept for `key`. */
function addTo(map: Map<string, number>, key: string, amount: number): void {
  if (amount > 0) map.set(key, (map.get(key) ?? 0) + amount);
}

/** The highest total in a map, the earliest on a tie, or null when there is none above 0. */
function highest(map: ReadonlyMap<string, number>): Best | null {
  let best: Best | null = null;
  for (const [start, amount] of [...map].sort(([a], [b]) => a.localeCompare(b))) {
    if (amount > (best?.amount ?? 0)) best = { start, amount };
  }
  return best;
}

/**
 * The reader's personal bests, from every day to `today`. **A tie keeps the earlier best**, so a best moves only when
 * it's beaten. The minutes count reading and listening together, as statistics do. The longest streaks follow the
 * streak rules, with `goals` and the rest days `marked`.
 */
export function personalBests(
  days: ReadonlyMap<string, DaySum>,
  firstDay: number,
  today: string,
  goals: readonly GoalEntry[] = [],
  marked: ReadonlySet<string> = new Set()
): PersonalBests {
  const byDay = new Map<string, number>();
  const byWeek = new Map<string, number>();
  const byMonth = new Map<string, number>();
  const chapters = new Map<string, number>();
  const books = new Map<string, number>();
  for (const [date, day] of days) {
    if (date > today) continue;
    const sec = secOf(day);
    addTo(byDay, date, sec);
    addTo(byWeek, periodStart(date, 'week', firstDay), sec);
    addTo(byMonth, periodStart(date, 'month', firstDay), sec);
    addTo(chapters, date, day.chapters ?? 0);
    addTo(books, periodStart(date, 'year', firstDay), day.books ?? 0);
  }
  const counted = goalDays(days, goals);
  return {
    longestRun: dailyStreak(counted, goals, marked, today).longest,
    longestWeeks: weeklyStreak(counted, goals, marked, today, firstDay)?.longest ?? null,
    day: highest(byDay),
    week: highest(byWeek),
    month: highest(byMonth),
    chapters: highest(chapters),
    books: highest(books),
  };
}

// ── Milestones ───────────────────────────────────────────────────────────────

/** What a milestone counts. */
export type MilestoneKind = 'hours' | 'words' | 'books';
export const MILESTONE_KINDS: readonly MilestoneKind[] = ['hours', 'words', 'books'];

const HOUR_MILESTONES = [10, 50, 100, 250, 500, 1000];
const BOOK_MILESTONES = [10, 25, 50, 100];
const MILLION = 1_000_000;

/** Everything counted across every day: time in seconds, words read and books finished. */
export function historyTotals(days: ReadonlyMap<string, DaySum>): { sec: number; words: number; books: number } {
  const out = { sec: 0, words: 0, books: 0 };
  for (const day of days.values()) {
    out.sec += secOf(day);
    out.words += day.words ?? 0;
    out.books += day.books ?? 0;
  }
  return out;
}

/**
 * The highest milestone of a kind that the totals have reached, or 0 for none: hours (10, 50, 100, 250, 500, 1,000),
 * words (100,000, 1 million, then each million) and books finished (10, 25, 50, 100).
 */
export function milestoneReached(kind: MilestoneKind, totals: ReturnType<typeof historyTotals>): number {
  if (kind === 'words') {
    if (totals.words >= MILLION) return Math.floor(totals.words / MILLION) * MILLION;
    return totals.words >= 100_000 ? 100_000 : 0;
  }
  const [steps, total] = kind === 'hours' ? [HOUR_MILESTONES, totals.sec / 3600] : [BOOK_MILESTONES, totals.books];
  return steps.filter((step) => total >= step).pop() ?? 0;
}

// ── The year ─────────────────────────────────────────────────────────────────

/** What a year came to, for the year in review. */
interface YearReview {
  sec: number;
  listenSec: number;
  daysRead: number;
  books: number;
  chapters: number;
  words: number;
  /** The longest daily streak within the year, with its rest days and rules. */
  longestRun: number;
  /** The week with the most time, counting only its days in the year. */
  bestWeek: Best | null;
}

/** A year's days, `YYYY`, from its first to its last. */
function datesIn(year: string): string[] {
  const out: string[] = [];
  for (let d = `${year}-01-01`; d.startsWith(year); d = shiftDate(d, 1)) out.push(d);
  return out;
}

/** What a year came to, from its days. The longest streak follows the streak rules, with `goals` and `marked`. */
export function yearReview(
  days: ReadonlyMap<string, DaySum>,
  year: string,
  firstDay: number,
  goals: readonly GoalEntry[] = [],
  marked: ReadonlySet<string> = new Set()
): YearReview {
  const out: YearReview = {
    sec: 0,
    listenSec: 0,
    daysRead: 0,
    books: 0,
    chapters: 0,
    words: 0,
    longestRun: 0,
    bestWeek: null,
  };
  const weeks = new Map<string, number>();
  for (const date of datesIn(year)) {
    const day = days.get(date);
    const sec = secOf(day);
    out.sec += sec;
    out.listenSec += day?.listenSec ?? 0;
    out.books += day?.books ?? 0;
    out.chapters += day?.chapters ?? 0;
    out.words += day?.words ?? 0;
    if (sec >= DAY_READ_SEC) out.daysRead++;
    addTo(weeks, periodStart(date, 'week', firstDay), sec);
  }
  out.longestRun = longestDailyRun(goalDays(days, goals), goals, marked, `${year}-01-01`, `${year}-12-31`);
  out.bestWeek = highest(weeks);
  return out;
}

/** The years a year can be chosen from: from the first with any reading to this one, the latest first. */
export function yearsRead(days: ReadonlyMap<string, DaySum>, today: string): string[] {
  const read = [...days].filter(([date, day]) => date <= today && secOf(day) > 0).map(([date]) => date);
  const first = Number((read.sort()[0] ?? today).slice(0, 4));
  const now = Number(today.slice(0, 4));
  return Array.from({ length: now - first + 1 }, (_, i) => String(now - i));
}

/** Each book's seconds in a year across every device, from the rollups, the most first. */
export function bookTimesIn(rollups: readonly Rollup[], year: string): { path: string; sec: number }[] {
  const secs = new Map<string, number>();
  for (const rollup of rollups) {
    for (const [date, day] of Object.entries(rollup.days)) {
      if (!date.startsWith(`${year}-`)) continue;
      for (const [path, t] of Object.entries(day.books)) addTo(secs, path, t.readSec + t.listenSec);
    }
  }
  return [...secs].map(([path, sec]) => ({ path, sec })).sort((a, b) => b.sec - a.sec || a.path.localeCompare(b.path));
}

/**
 * How dark a day's square is in the year calendar, 0 to 4: no reading, under 15 minutes, under 30, under an hour, an
 * hour or more. Fixed steps, so one year's squares compare with another's.
 */
export function calendarLevel(sec: number): number {
  if (sec < DAY_READ_SEC) return 0;
  if (sec < 15 * 60) return 1;
  if (sec < 30 * 60) return 2;
  return sec < 60 * 60 ? 3 : 4;
}
