// Chapters read, without Obsidian: which contents entries are chapters, the locations each one spans, and when one
// counts as read for the chapters-a-day goal.
//
// Pure, so the rule can be tested with a made-up book. `reader/ReadingHistory.ts` reads every device's history of the
// book when it opens and asks this when the end of a chapter is read. See
// docs/design/reading-streaks-and-goals.md, Chapters read.

import { type HistoryFile, type HistorySession, sessionKey, shiftDate } from './reading-history';

/** The fewest words a chapter has. A copyright page or a dedication has fewer. */
const CHAPTER_MIN_WORDS = 500;
/** The share of a chapter's words that must be counted in the days before its last location is. */
const CHAPTER_SHARE = 0.8;
/** The days, today among them, that a chapter's words may be counted over, and that it doesn't count again for. */
const CHAPTER_DAYS = 7;

/** A contents entry, as much as this needs of it. */
export interface ChapterTocItem {
  href?: string;
  subitems?: readonly ChapterTocItem[] | null;
}

/** A chapter: its contents entry's `href`, its first and last locations, its words, and where its text ends. */
export interface ChapterSpan {
  href: string;
  first: number;
  last: number;
  words: number;
  /** The entry that starts after it, whose start is where its text ends, or null for the end of the book. */
  next: string | null;
}

/**
 * The book's chapters, in reading order. **A chapter is a contents entry with no entries under it**, of at least 500
 * words. It runs from the location it starts in to the one before the next entry starts, or to the end of the book. An
 * entry that can't be placed is passed over, and so is one that starts where the next does. An entry that points back
 * to an earlier place, such as the contents listed again at the end, ends nothing.
 */
export function chapterSpans(
  toc: readonly ChapterTocItem[],
  startLoc: (href: string) => number | null,
  total: number,
  locWords: (loc: number) => number
): ChapterSpan[] {
  if (total <= 0) return [];
  const flat: { href: string; leaf: boolean; start: number | null }[] = [];
  const walk = (items: readonly ChapterTocItem[]): void => {
    for (const item of items) {
      const href = item.href ?? '';
      flat.push({ href, leaf: !item.subitems?.length, start: href ? startLoc(href) : null });
      if (item.subitems?.length) walk(item.subitems);
    }
  };
  walk(toc);
  const out: ChapterSpan[] = [];
  const seen = new Set<string>();
  flat.forEach((entry, i) => {
    if (!entry.leaf || entry.start === null || seen.has(entry.href)) return;
    seen.add(entry.href);
    const from = entry.start;
    const next = flat.slice(i + 1).find((e) => e.start !== null && e.start >= from);
    const last = Math.min(total, (next?.start ?? total + 1) - 1);
    if (last < entry.start) return;
    let words = 0;
    for (let loc = entry.start; loc <= last; loc++) words += locWords(loc);
    if (words >= CHAPTER_MIN_WORDS)
      out.push({ href: entry.href, first: entry.start, last, words, next: next?.href ?? null });
  });
  return out;
}

/** What the chapter rule needs from a book's history: locations counted by date, and when each chapter last counted. */
export interface ChapterLog {
  locs: Map<string, Set<number>>;
  counted: Map<string, string>;
}

/**
 * The chapter rule's view of every device's history of a book, from `since` on. Sessions the reader removed are left
 * out, so a removed session's chapters can count again.
 */
export function chapterLog(files: readonly HistoryFile[], removed: Iterable<string>, since: string): ChapterLog {
  const gone = new Set(removed);
  const log: ChapterLog = { locs: new Map(), counted: new Map() };
  for (const file of files) {
    const days = Object.entries(file.days).filter(([date]) => date >= since);
    for (const [date, day] of days) {
      const kept = day.sessions.filter((s) => !gone.has(sessionKey(file.deviceId, s.start)));
      for (const s of kept) addSession(log, date, s);
    }
  }
  return log;
}

/** One session's locations and chapters, added to the log. */
function addSession(log: ChapterLog, date: string, session: HistorySession): void {
  addLocs(log, date, session.locs);
  for (const href of session.chapters) {
    if ((log.counted.get(href) ?? '') < date) log.counted.set(href, date);
  }
}

/** Locations counted on a date, added to the log. */
export function addLocs(log: ChapterLog, date: string, locs: Iterable<number>): void {
  let set = log.locs.get(date);
  if (!set) {
    set = new Set();
    log.locs.set(date, set);
  }
  for (const l of locs) set.add(l);
}

/** The first day of the days the chapter rule looks back over, for a log read on `today`. */
export const chapterLogSince = (today: string): string => shiftDate(today, -(CHAPTER_DAYS - 1));

/**
 * Whether a chapter counts today, now that the page its text ends on has been read (`shareToEnd` in
 * `reader/text-end.ts`). **At least 80% of its words must have been counted
 * in the last 7 days**, today among them, so a chapter read over two days counts on the second and jumping to its
 * last page counts nothing. **A chapter counted doesn't count again for 7 days.**
 */
export function chapterDone(
  span: ChapterSpan,
  log: ChapterLog,
  today: string,
  locWords: (loc: number) => number
): boolean {
  const since = chapterLogSince(today);
  const lastCounted = log.counted.get(span.href);
  if (lastCounted && lastCounted >= since) return false;
  const read = new Set<number>();
  for (const [date, locs] of log.locs) {
    if (date < since || date > today) continue;
    for (const l of locs) if (l >= span.first && l <= span.last) read.add(l);
  }
  let words = 0;
  for (const l of read) words += locWords(l);
  return words >= span.words * CHAPTER_SHARE;
}
