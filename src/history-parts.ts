// The parts of the reading history panel, and which of them a Library widget shows. Pure. The reading history view
// always shows them all. See docs/design/reading-streaks-and-goals.md, Where it shows.

import type { TranslationKey } from './i18n/en';

/** Each part with its heading, in the order the panel draws them. */
export const HISTORY_PARTS = [
  { id: 'today', label: 'history.today' },
  { id: 'streaks', label: 'history.streaks' },
  { id: 'goals', label: 'history.goals' },
  { id: 'finish-by', label: 'history_section.finish_by' },
  { id: 'last-30-days', label: 'history.last_30_days' },
  { id: 'recent-books', label: 'history.recently_read' },
  { id: 'finished-books', label: 'history.finished_this_year' },
  { id: 'reading-lists', label: 'history.reading_lists' },
  { id: 'bests', label: 'history.bests' },
  { id: 'year', label: 'history.year_in_review' },
] as const satisfies ReadonlyArray<{ id: string; label: TranslationKey }>;

export type HistoryPart = (typeof HISTORY_PARTS)[number]['id'];

const ALL: readonly HistoryPart[] = HISTORY_PARTS.map((part) => part.id);

/** The parts that can have something to show before any reading has counted. */
export const PARTS_BEFORE_READING: readonly HistoryPart[] = ['goals', 'finish-by', 'reading-lists'];

/**
 * The parts a widget shows, in the panel's order. With nothing stored, all of them. A part stored by a newer version
 * is left out, since this one can't draw it.
 */
export function partsShown(stored: readonly string[] | undefined): HistoryPart[] {
  return stored ? ALL.filter((id) => stored.includes(id)) : [...ALL];
}

/**
 * What to store for the parts chosen. Nothing for all of them, so a part added later shows too. A part stored by a
 * newer version is kept, so saving the widget here doesn't switch it off there.
 */
export function partsToStore(
  shown: ReadonlySet<HistoryPart>,
  was: readonly string[] | undefined
): string[] | undefined {
  if (shown.size === ALL.length) return undefined;
  const newer = (was ?? []).filter((id) => !(ALL as readonly string[]).includes(id));
  const parts = [...ALL.filter((id) => shown.has(id)), ...newer];
  return parts.length ? parts : undefined;
}
