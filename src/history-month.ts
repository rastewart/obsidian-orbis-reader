// A month of reading history, for the month dialog and the year calendar's rows: its days, what they came to, and
// which months there are to show.
//
// Pure, so it can be tested with made-up days. `HistoryMonthModal.ts` draws it. See
// docs/design/reading-streaks-and-goals.md, Bests and milestones.

import { calendarLevel } from './history-bests';
import { isRestDay, periodStart, weekdayOf } from './history-periods';
import { type DaySum, entryOn, type GoalEntry, shiftDate, WEEKDAYS } from './reading-history';

/** Why a day is a rest day: the reader marked it, or it's a rest day every week. */
type RestKind = 'marked' | 'weekly';

/** What each kind is called, in a day's name and in the key. */
export const REST_NAMES = { marked: 'history.marked_rest_day', weekly: 'history.weekly_rest_day' } as const;

/** What the calendars need to know of a day: the reading, today, and which days are rest days. */
export interface DayLook {
  days: ReadonlyMap<string, DaySum>;
  today: string;
  restOn: (date: string) => RestKind | null;
  /** Whether the date's day of the week is a weekly rest day in Settings now. */
  chosenNow: (date: string) => boolean;
}

/**
 * How the calendars see each day. A day both marked and weekly is a marked one, since the mark can be taken off.
 *
 * A weekly one is judged by the setting in force on that day, as the streaks judge it, so a day that kept a streak
 * going shows why, even once its day of the week is no longer chosen.
 */
export function lookOf(
  days: ReadonlyMap<string, DaySum>,
  today: string,
  goals: readonly GoalEntry[],
  marked: ReadonlySet<string>
): DayLook {
  const restOn = (d: string) => (marked.has(d) ? 'marked' : isRestDay(goals, marked, d) ? 'weekly' : null);
  const chosen = entryOn(goals, today).restDays;
  return { days, today, restOn, chosenNow: (d) => chosen.includes(WEEKDAYS[weekdayOf(d)]) };
}

/** The seconds read and listened on a date. */
export const secOn = (look: DayLook, date: string): number => {
  const day = look.days.get(date);
  return day ? day.readSec + day.listenSec : 0;
};

/** A square's shade: its reading up to today, and `later` for the days after it. */
export const shadeOf = (look: DayLook, date: string): string =>
  date > look.today ? 'later' : String(calendarLevel(secOn(look, date)));

/** The month `by` months away, or null when it's outside `first` to `last`. */
export function monthAway(month: string, by: number, first: string, last: string): string | null {
  const [y, m] = month.split('-').map(Number);
  const at = new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7);
  return at >= first && at <= last ? at : null;
}

/** A month's dates, in order. */
export function monthDates(month: string): string[] {
  const out: string[] = [];
  for (let d = `${month}-01`; d.startsWith(month); d = shiftDate(d, 1)) out.push(d);
  return out;
}

/**
 * A month's dates in whole weeks, with a null for each day of another month. Only the weeks it has, from four to six,
 * so there's no empty row under it.
 */
export function monthCells(month: string, firstDay: number): (string | null)[] {
  const start = periodStart(`${month}-01`, 'week', firstDay);
  const last = monthDates(month).at(-1) ?? start;
  const cells: (string | null)[] = [];
  for (let d = start; d <= last || cells.length % 7; d = shiftDate(d, 1)) cells.push(d.startsWith(month) ? d : null);
  return cells;
}

/** What a month came to: its seconds, and its days with at least a minute. */
export function monthTotal(look: DayLook, month: string): { sec: number; daysRead: number } {
  const secs = monthDates(month).map((d) => secOn(look, d));
  return { sec: secs.reduce((n, s) => n + s, 0), daysRead: secs.filter((s) => calendarLevel(s) > 0).length };
}
