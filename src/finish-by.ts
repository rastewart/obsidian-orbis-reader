// A book's finish-by goal, without Obsidian: its fields in the book's `.orbis`, the minutes a day it needs, whether
// the reader is on track, the sessions removed from its history and the dates it was finished.
//
// Pure, so the numbers can be tested with made-up dates. `history-hub.ts` keeps each book's fields as read, and the
// progress indicator, the `.orbis` view and the finish-by dialog use what this works out. See
// docs/design/reading-history.md, Finish by and Removing a session.

import { t } from './i18n';
import { formatWordCount } from './reader/stats-math';
import { shiftDate } from './reading-history';

/** The contents entry a goal runs to the end of, by its `href`, with its label for showing. */
export interface FinishAt {
  href: string;
  label: string;
}

/** Reading history's fields in a book's `.orbis`. Each is missing until it is set. */
export interface HistoryOrbis {
  /** The date to finish by, `YYYY-MM-DD`. */
  finishBy?: string;
  /** The contents entry the goal runs to the end of. Missing means the end of the book. */
  finishAt?: FinishAt;
  /** The date the end point was reached, while this goal stands. */
  finishReached?: string;
  /** Sessions the reader removed, as `deviceId@start`. */
  historyRemoved?: string[];
  /** The dates the book was finished, one for each time through, oldest first. */
  finished?: string[];
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** Reading history's fields from a parsed `.orbis`. Anything of the wrong shape is left out. */
export function historyOrbisOf(raw: Record<string, unknown>): HistoryOrbis {
  const out: HistoryOrbis = {};
  if (typeof raw.finishBy === 'string' && DATE_KEY.test(raw.finishBy)) out.finishBy = raw.finishBy;
  const at = raw.finishAt;
  if (isObject(at) && typeof at.href === 'string' && at.href) {
    out.finishAt = { href: at.href, label: typeof at.label === 'string' ? at.label : '' };
  }
  if (typeof raw.finishReached === 'string' && DATE_KEY.test(raw.finishReached)) out.finishReached = raw.finishReached;
  if (Array.isArray(raw.historyRemoved)) {
    const keys = raw.historyRemoved.filter((k): k is string => typeof k === 'string' && k.includes('@'));
    if (keys.length) out.historyRemoved = [...new Set(keys)];
  }
  if (Array.isArray(raw.finished)) {
    const dates = raw.finished.filter((d): d is string => typeof d === 'string' && DATE_KEY.test(d));
    if (dates.length) out.finished = [...new Set(dates)].sort();
  }
  return out;
}

/** Whether two sets of fields say the same thing. */
export function sameHistoryOrbis(a: HistoryOrbis, b: HistoryOrbis): boolean {
  const norm = (o: HistoryOrbis) =>
    JSON.stringify([
      o.finishBy ?? '',
      o.finishAt?.href ?? '',
      o.finishReached ?? '',
      [...(o.historyRemoved ?? [])].sort(),
      o.finished ?? [],
    ]);
  return norm(a) === norm(b);
}

/**
 * The patch that sets a goal, or clears it with a null date. A new date or end point starts the goal again, so a
 * goal reached before no longer counts as reached.
 */
export function finishGoalPatch(finishBy: string | null, finishAt: FinishAt | null): Record<string, unknown> {
  return {
    finishBy: finishBy ?? undefined,
    finishAt: finishBy ? (finishAt ?? undefined) : undefined,
    finishReached: undefined,
  };
}

/** Days from one date to another, by the calendar: 0 for the same day. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = to.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Where a finish-by goal stands. */
export type FinishState =
  /** The end point was reached. */
  | { kind: 'reached'; finishBy: string; on: string }
  /** The date has passed with words left. */
  | { kind: 'past'; finishBy: string; wordsLeft: number }
  /** No pace yet, so no minutes a day. */
  | { kind: 'gathering'; finishBy: string; wordsLeft: number }
  /** The minutes a day it needs, and the average of the last 7 days to compare, when known. */
  | {
      kind: 'pace';
      finishBy: string;
      wordsLeft: number;
      minPerDay: number;
      daysLeft: number;
      recentMin: number | null;
    };

/** What `finishState` works from. */
interface FinishInput {
  goal: HistoryOrbis;
  today: string;
  /** Words from the current position to the end point. */
  wordsLeft: number;
  /** The effective words a minute on this book, 0 until the pace is known. */
  wpm: number;
  /** The average minutes a day on this book over the last 7 days, or null where it isn't known. */
  recentMin?: number | null;
}

/**
 * Where the goal stands, or null when there is none. **Days left count today and the finish-by day.** The minutes a
 * day are rounded up, so following them finishes on time, and are at least 1 while words are left.
 */
export function finishState(i: FinishInput): FinishState | null {
  const finishBy = i.goal.finishBy;
  if (!finishBy) return null;
  if (i.goal.finishReached) return { kind: 'reached', finishBy, on: i.goal.finishReached };
  const wordsLeft = Math.max(0, Math.round(i.wordsLeft));
  const daysLeft = daysBetween(i.today, finishBy) + 1;
  if (daysLeft < 1) return { kind: 'past', finishBy, wordsLeft };
  if (!i.wpm) return { kind: 'gathering', finishBy, wordsLeft };
  const minPerDay = wordsLeft > 0 ? Math.max(1, Math.ceil(wordsLeft / i.wpm / daysLeft)) : 0;
  return { kind: 'pace', finishBy, wordsLeft, minPerDay, daysLeft, recentMin: i.recentMin ?? null };
}

/** On track: the last 7 days' average is at or above what the goal needs. Null while either isn't known. */
export function onTrack(state: FinishState | null): boolean | null {
  if (state?.kind !== 'pace' || state.recentMin === null) return null;
  return state.recentMin >= state.minPerDay;
}

/** How many days the recent average covers. */
const RECENT_DAYS = 7;

/**
 * The average minutes a day on a book over the last 7 days, today included, days without reading included. `secOn`
 * gives the book's seconds on a date, reading and listening together.
 */
export function recentMinPerDay(secOn: (date: string) => number, today: string): number {
  let sec = 0;
  for (let i = 0; i < RECENT_DAYS; i++) sec += secOn(shiftDate(today, -i));
  return sec / 60 / RECENT_DAYS;
}

/** A date as the goal shows it: `Jan 31`, with the year when it isn't this year. */
export function finishDateLabel(date: string, today: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  if (String(y) !== today.slice(0, 4)) opts.year = 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
}

/** What the reading data's **Finish by** row shows for a goal: a line for where it stands and a note under it. */
interface FinishSummary {
  value: string;
  /** The end point when it isn't the end of the book, the words left and the last 7 days' average. Empty for none. */
  note: string;
}

/** The details of a goal that its state doesn't hold, for `finishSummary`. */
interface FinishDetail {
  /** The end point's label, or null for the end of the book. */
  endLabel: string | null;
  /** The words to the end point, or null where it isn't known. */
  wordsLeft: number | null;
  /** The pace samples so far, for **Gathering data…**. */
  samples: { n: number; min: number };
}

/** Where a goal stands after its date: reached, passed, gathering data, or the minutes a day and on track or behind. */
function standing(state: FinishState, samples: FinishDetail['samples'], dateLabel: (date: string) => string): string[] {
  if (state.kind === 'reached') return [t('history_section.reached', { date: dateLabel(state.on) })];
  if (state.kind === 'past') return [t('history_section.past')];
  if (state.kind === 'gathering') {
    const soFar = t('history_section.samples', { n: String(samples.n), min: String(samples.min) });
    return [samples.n < samples.min ? `${t('stats_tab.gathering_data')} ${soFar}` : t('stats_tab.gathering_data')];
  }
  const track = onTrack(state);
  const parts = [t('history_section.min_a_day', { n: String(state.minPerDay) })];
  if (track !== null) parts.push(t(track ? 'history_section.on_track' : 'history_section.behind'));
  return parts;
}

/**
 * The **Finish by** row at the top of a book's reading data, for a goal that is set: `Jan 31 · 18 min a day · On
 * track`, with `To Chapter 12 · 12k words left · 22 min a day over the last 7 days` under it. A goal reached has no
 * words left. `dateLabel` shows a date as the view does.
 */
export function finishSummary(
  state: FinishState,
  detail: FinishDetail,
  dateLabel: (date: string) => string
): FinishSummary {
  const value = [dateLabel(state.finishBy), ...standing(state, detail.samples, dateLabel)].join(' · ');
  const notes: string[] = [];
  if (detail.endLabel) notes.push(t('history_section.to_end', { chapter: detail.endLabel }));
  if (state.kind !== 'reached' && detail.wordsLeft !== null) {
    notes.push(t('history_section.n_words_left', { n: formatWordCount(detail.wordsLeft) }));
  }
  if (state.kind === 'pace' && onTrack(state) !== null) {
    notes.push(t('history_section.recent_avg', { n: String(Math.round(state.recentMin ?? 0)) }));
  }
  return { value, note: notes.join(' · ') };
}
