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

/** A month and its year, as `December 2026`, from any date in it. */
export function monthName(date: string): string {
  const [y, m] = date.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}
