// How reading history writes a time and a date, for the panel, the reading data and the goal notices.

import { t } from './i18n';

/** How long a goal's or a milestone's notice stays: Obsidian's 4 seconds are easily missed while reading. */
export const GOAL_NOTICE_MS = 10_000;

/** A time as the panel shows it: `12 min`, `1 h 5 min` or `2 h`. Under a minute is `0 min`. */
export function formatDuration(sec: number): string {
  const mins = Math.floor(Math.max(0, sec) / 60);
  if (mins < 60) return t('history.n_min', { n: String(mins) });
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? t('history.n_h_n_min', { h: String(h), m: String(m) }) : t('history.n_h', { h: String(h) });
}

/**
 * The rows under **Today**: the reading, then any listening. With both, either their total or, while **Count listening
 * time** is off, a note that the listening doesn't count, which is why a goal can show less than the two together.
 */
export function todayRows(
  { readSec, listenSec }: { readSec: number; listenSec: number },
  listeningCounts: boolean
): { label: string; value: string; note?: string }[] {
  const reading = { label: t('history.reading'), value: formatDuration(readSec) };
  if (listenSec <= 0) return [reading];
  const listening = { label: t('history.listening'), value: formatDuration(listenSec) };
  if (!listeningCounts) return [reading, { ...listening, note: t('history.not_counted') }];
  return [reading, listening, { label: t('history.total_time'), value: formatDuration(readSec + listenSec) }];
}

/** A date as `Dec 14`, in Obsidian's language. */
export function shortDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** A date with its year, as `Dec 14, 2026`, in Obsidian's language. */
export function dateWithYear(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

/** A date with its weekday, as `Wed, Dec 24`, with the year when it isn't this year's, in Obsidian's language. */
export function dayName(date: string, today: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const year = date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year,
  });
}

/** A month and its year, as `December 2026`, from any date in it. */
export function monthName(date: string): string {
  const [y, m] = date.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

/**
 * A goal's period total against it, and the note after it: `2 h 10 min of 3 h`, or `1 of 1 chapter` with `✓ met`.
 * **A goal passed gives the total alone**, `2 chapters`, with the goal in the note, since "2 of 1" reads as a mistake.
 * `total` is in seconds for a time goal, whose `goal` is in minutes.
 */
export function goalProgress(
  measure: 'minutes' | 'chapters' | 'books',
  total: number,
  goal: number
): { value: string; note?: string } {
  const time = measure === 'minutes';
  // By the whole minutes shown, so a goal just met reads as met and not as passed.
  const reached = time ? Math.floor(total / 60) : total;
  const goalText = time ? formatDuration(goal * 60) : String(goal);
  const n = time ? formatDuration(total) : String(total);
  if (reached > goal) {
    const value = time ? n : t(measure === 'books' ? 'history.n_books' : 'history.n_chapters', { n });
    return { value, note: t('history.goal_passed', { goal: goalText }) };
  }
  const note = reached >= goal ? t('history.goal_met') : undefined;
  if (time) return { value: t('history.time_of_goal', { n, goal: goalText }), note };
  if (goal === 1)
    return { value: t(measure === 'books' ? 'history.of_one_book' : 'history.of_one_chapter', { n }), note };
  const key = measure === 'books' ? 'history.books_of_goal' : 'history.chapters_of_goal';
  return { value: t(key, { n, goal: goalText }), note };
}
