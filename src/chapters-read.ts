// Chapters read, without Obsidian: which contents entries are chapters, the locations each one spans, and when one
// counts as read for the chapters-a-day goal.
//
// Pure, so the rule can be tested with a made-up book. `reader/ReadingHistory.ts` reads every device's history of the
// book when it opens and asks this when the end of a chapter is read. See
// docs/design/reading-streaks-and-goals.md, Chapters read.

import { locAtChar, type SectionTexts, wordsInChars } from './reader/location-math';
import { type HistoryFile, type HistorySession, sessionKey, shiftDate } from './reading-history';

/** The choices for **Minimum chapter length**, in words. 0 is any length. */
export const CHAPTER_MIN_CHOICES: readonly number[] = [0, 100, 250, 500, 1000, 2000, 3000];
/** Leaves out most dedications and copyright pages, and keeps a short chapter. */
export const CHAPTER_MIN_DEFAULT = 100;
/** The share of a chapter's words that must be counted for it to count. */
export const CHAPTER_SHARE = 0.8;
/** The days, today among them, that a chapter's words and its end may be read over. */
const CHAPTER_DAYS = 30;
/** The days, the one it counted on among them, that a chapter doesn't count again for. */
const CHAPTER_AGAIN_DAYS = 7;

/** The minimum a stored value means: one of the choices, or the default for anything else. */
export function settleChapterMin(value: unknown): number {
  const n = typeof value === 'string' && value ? Number(value) : value;
  return typeof n === 'number' && CHAPTER_MIN_CHOICES.includes(n) ? n : CHAPTER_MIN_DEFAULT;
}

/** A contents entry, as much as this needs of it. */
export interface ChapterTocItem {
  href?: string;
  subitems?: readonly ChapterTocItem[] | null;
}

/** A chapter: its contents entry's `href`, its first and last locations, its words, and where its text ends. */
export interface ChapterSpan {
  href: string;
  first: number;
  /** The one before the location the next entry starts in, or `first` where they start in the same one. */
  last: number;
  /** Its text, as characters from the start of the book: its first, and the one after its last. */
  from: number;
  to: number;
  words: number;
  /**
   * No whole location is inside it, so every location it's in holds other text too. Locations counted can't show that
   * it was read. See `ShortChapters`.
   */
  short: boolean;
  /** The entry that starts after it, whose start is where its text ends, or null for the end of the book. */
  next: string | null;
}

/** A book's text, as much as placing its chapters needs. */
interface BookText extends SectionTexts {
  /** The character a contents entry starts at, from the start of the book, or null where it can't be placed. */
  startChar(href: string): number | null;
  totalLocs: number;
}

/**
 * The book's chapters, in reading order. **A chapter is a contents entry with no entries under it**, of at least
 * `minWords` words, and never with none. It runs from where it starts to where the next entry does, or to the end of
 * the book, by characters: a location is about 250 words, too coarse to measure a short one. An entry that can't be
 * placed is passed over, and so is one that starts where the next does. An entry that points back to an earlier place,
 * such as the contents listed again at the end, ends nothing.
 */
export function chapterSpans(toc: readonly ChapterTocItem[], text: BookText, minWords: number): ChapterSpan[] {
  const chars = text.sectionCharCounts.reduce((n, c) => n + c, 0);
  if (text.totalLocs <= 0 || chars <= 0) return [];
  const perLoc = chars / text.totalLocs;
  const flat: { href: string; leaf: boolean; start: number | null }[] = [];
  const walk = (items: readonly ChapterTocItem[]): void => {
    for (const item of items) {
      const href = item.href ?? '';
      flat.push({ href, leaf: !item.subitems?.length, start: href ? text.startChar(href) : null });
      if (item.subitems?.length) walk(item.subitems);
    }
  };
  walk(toc);
  const out: ChapterSpan[] = [];
  const seen = new Set<string>();
  flat.forEach(({ href, leaf, start: from }, i) => {
    if (!leaf || from === null || seen.has(href)) return;
    seen.add(href);
    const next = flat.slice(i + 1).find((e) => e.start !== null && e.start >= from);
    const to = next?.start ?? chars;
    const words = wordsInChars(from, to, text);
    if (Math.round(words) < Math.max(1, minWords)) return;
    const first = locAtChar(from, perLoc, text.totalLocs);
    const end = next ? locAtChar(to, perLoc, text.totalLocs) - 1 : text.totalLocs;
    // The slack is for division: the book's end is a location's end too.
    const short = Math.floor(to / perLoc + 1e-6) <= Math.ceil(from / perLoc - 1e-6);
    out.push({ href, first, last: Math.max(first, end), from, to, words, short, next: next?.href ?? null });
  });
  return out;
}

/** What the chapter rule needs from a book's history. Each chapter's date is the latest, by its `href`. */
export interface ChapterLog {
  /** Locations counted, by date. */
  locs: Map<string, Set<number>>;
  /** When each chapter last counted by itself. */
  counted: Map<string, string>;
  /** When each chapter's end was last reached. */
  ended: Map<string, string>;
  /** The chapters marked as read by hand, each with its entry's key, which removes it. */
  marks: Map<string, { date: string; key: string }>;
}

/** A log with nothing in it. */
export const emptyChapterLog = (): ChapterLog => ({
  locs: new Map(),
  counted: new Map(),
  ended: new Map(),
  marks: new Map(),
});

/** Every session in the files, less the ones the reader removed, with its date and its key. */
function* sessionsIn(
  files: readonly HistoryFile[],
  removed: ReadonlySet<string>
): Generator<{ date: string; key: string; session: HistorySession }> {
  for (const file of files) {
    for (const [date, day] of Object.entries(file.days)) {
      for (const session of day.sessions) {
        const key = sessionKey(file.deviceId, session.start);
        if (!removed.has(key)) yield { date, key, session };
      }
    }
  }
}

/**
 * The chapter rule's view of every device's history of a book, from `since` on. Sessions the reader removed are left
 * out, so a removed session's chapters can count again.
 */
export function chapterLog(files: readonly HistoryFile[], removed: Iterable<string>, since: string): ChapterLog {
  const log = emptyChapterLog();
  for (const { date, key, session } of sessionsIn(files, new Set(removed))) {
    if (date >= since) addSession(log, date, session, key);
  }
  return log;
}

/** One session's locations, chapters and ends, added to the log. */
function addSession(log: ChapterLog, date: string, session: HistorySession, key: string): void {
  addLocs(log, date, session.locs);
  for (const href of session.ends ?? []) keepLatest(log.ended, href, date);
  for (const href of session.chapters) {
    if (!session.marked) keepLatest(log.counted, href, date);
    else if ((log.marks.get(href)?.date ?? '') < date) log.marks.set(href, { date, key });
  }
}

function keepLatest(dates: Map<string, string>, href: string, date: string): void {
  if ((dates.get(href) ?? '') < date) dates.set(href, date);
}

/** What the files held, added to what has counted since the book opened. */
export function mergeLog(log: ChapterLog, read: ChapterLog): void {
  for (const [date, locs] of read.locs) addLocs(log, date, locs);
  for (const [href, date] of read.counted) keepLatest(log.counted, href, date);
  for (const [href, date] of read.ended) keepLatest(log.ended, href, date);
  for (const [href, mark] of read.marks) {
    if ((log.marks.get(href)?.date ?? '') < mark.date) log.marks.set(href, mark);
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

/** The day a chapter last counted, by itself or marked by hand, or null for never. */
function lastCounted(log: ChapterLog, href: string): string | null {
  const dates = [log.counted.get(href) ?? '', log.marks.get(href)?.date ?? ''];
  return dates.sort()[1] || null;
}

/** Whether a chapter that last counted on `date` can't count again yet on `today`. */
const tooSoon = (date: string, today: string): boolean => date >= shiftDate(today, -(CHAPTER_AGAIN_DAYS - 1));

/** Whether a chapter counted, by itself or by hand, too recently to count again. */
export function countedLately(log: ChapterLog, href: string, today: string): boolean {
  const date = lastCounted(log, href);
  return date !== null && tooSoon(date, today);
}

/** One time a chapter counted: the date, the session's key and whether it was marked by hand. */
export interface ChapterCount {
  date: string;
  key: string;
  marked: boolean;
}

/** Every time each chapter counted on any device, by its `href`, the latest first, less the sessions removed. */
export function chapterCounts(
  files: readonly HistoryFile[],
  removed: ReadonlySet<string>
): Map<string, ChapterCount[]> {
  const out = new Map<string, ChapterCount[]>();
  for (const { date, key, session } of sessionsIn(files, removed)) {
    const count = { date, key, marked: session.marked === true };
    for (const href of session.chapters) out.set(href, [...(out.get(href) ?? []), count]);
  }
  for (const counts of out.values()) counts.sort((a, b) => b.date.localeCompare(a.date));
  return out;
}

/**
 * The time a chapter counted that is too close to `date` for it to count then too: within 7 days, **before or after**,
 * since a date can be chosen that is before a time it counted already. Null when it can count.
 */
export function countedNear(counts: readonly ChapterCount[] | undefined, date: string): ChapterCount | null {
  return counts?.find((c) => tooSoon(c.date, date) && tooSoon(date, c.date)) ?? null;
}

/** The chapter's locations counted on the dates `inTime` allows, and the latest of those dates, empty for none. */
function readOf(
  span: ChapterSpan,
  log: ChapterLog,
  inTime: (date: string) => boolean
): { read: Set<number>; latest: string } {
  const read = new Set<number>();
  let latest = '';
  for (const [date, locs] of log.locs) {
    if (!inTime(date)) continue;
    const own = [...locs].filter((l) => l >= span.first && l <= span.last);
    for (const l of own) read.add(l);
    if (own.length && date > latest) latest = date;
  }
  return { read, latest };
}

/**
 * Whether a chapter counts today. **Its end must have been reached and at least 80% of its words counted in the last
 * 30 days**, today among them, in either order and on any device. So a chapter read over two days counts on the
 * second, one whose end was read first counts once the rest is, and jumping to its last page counts nothing.
 *
 * **A chapter counted doesn't count again for 7 days**, and then only from what was read after it counted, some of it
 * once the 7 days were over. Without that, a chapter read last week would count again when the book is next opened.
 *
 * **A short chapter's end is reached only once 80% of its words were read** (`ShortChapters`), so its end is enough.
 */
export function chapterDone(
  span: ChapterSpan,
  log: ChapterLog,
  today: string,
  locWords: (loc: number) => number
): boolean {
  const before = lastCounted(log, span.href);
  if (before !== null && tooSoon(before, today)) return false;
  const lookBack = chapterLogSince(today);
  const inTime = (date: string) => date >= lookBack && date <= today && (before === null || date > before);
  const ended = log.ended.get(span.href);
  if (ended === undefined || !inTime(ended)) return false;
  if (span.short) return before === null || !tooSoon(before, ended);
  const { read, latest } = readOf(span, log, inTime);
  if (before !== null && tooSoon(before, latest > ended ? latest : ended)) return false;
  let all = 0;
  let counted = 0;
  for (let l = span.first; l <= span.last; l++) {
    all += locWords(l);
    if (read.has(l)) counted += locWords(l);
  }
  return counted >= all * CHAPTER_SHARE;
}
