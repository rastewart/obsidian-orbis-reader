// Finished books, without Obsidian: marking a book finished and taking a date out, the books finished on each day
// across every book, and the ones finished in a year.
//
// Pure, so the rules can be tested with made-up dates. The dates live in the book's `.orbis` as `finished`, and the
// rollup keeps a copy, so a view across books reads no `.orbis`. See docs/design/reading-streaks-and-goals.md, Finished
// books.

import type { HistoryOrbis } from './finish-by';
import type { BookSum, DaySum } from './reading-history';

/**
 * The patch that marks a book finished on a date, or null when it already has that date. A finish-by goal not yet
 * reached is reached by it, unless the date is before the goal was set: an earlier time through the book isn't this one.
 */
export function finishedPatch(held: HistoryOrbis, date: string): Record<string, unknown> | null {
  const dates = held.finished ?? [];
  if (dates.includes(date)) return null;
  const patch: Record<string, unknown> = { finished: [...dates, date].sort() };
  if (held.finishBy && !held.finishReached && date >= (held.finishSet ?? '')) patch.finishReached = date;
  return patch;
}

/** The patch that takes a date out of the dates finished, or null when it isn't there. */
export function unfinishedPatch(held: HistoryOrbis, date: string): Record<string, unknown> | null {
  const dates = held.finished ?? [];
  if (!dates.includes(date)) return null;
  const left = dates.filter((d) => d !== date);
  return { finished: left.length ? left : undefined };
}

/** The days with each one's books finished added. A book finished twice counts twice. The map given isn't changed. */
export function withFinished(days: ReadonlyMap<string, DaySum>, books: readonly BookSum[]): Map<string, DaySum> {
  const out = new Map(days);
  for (const book of books) {
    for (const date of book.finished ?? []) {
      const held = out.get(date) ?? { readSec: 0, listenSec: 0 };
      out.set(date, { ...held, books: (held.books ?? 0) + 1 });
    }
  }
  return out;
}

/** A book finished on a date. */
interface FinishedBook {
  path: string;
  title: string;
  date: string;
}

/** The books finished in a year, the latest first. A book finished twice that year is listed twice. */
export function finishedInYear(books: readonly BookSum[], year: string): FinishedBook[] {
  const out: FinishedBook[] = [];
  for (const book of books) {
    for (const date of book.finished ?? []) {
      if (date.startsWith(`${year}-`)) out.push({ path: book.path, title: book.title, date });
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
}
