// The chapters of a book that isn't open, for its reading data: its chapters by the open book's own rule, from the
// location cache, and which of them were read and when. No Obsidian, so it can be tested with a made-up book. See
// docs/design/reading-streaks-and-goals.md, Chapters read.

import { type ChapterCount, type ChapterSpan, chapterSpans } from './chapters-read';
import { flatToc } from './finish-by-book';
import type { LocationsCache, TocEntry } from './progress';

/** A chapter that can be marked: a contents entry with no entries under it, however short. */
export interface ChapterChoice {
  href: string;
  label: string;
}

/** A chapter read, with its name, or null when it's no longer in the contents. */
interface ChapterRead {
  href: string;
  label: string | null;
  /** The date it last counted. */
  date: string;
  /** The key that takes it off when it last counted by hand, or null. */
  mark: string | null;
}

/** Each contents entry's name by its `href`, in the book's order, told apart where two are the same. */
export function chapterNames(toc: readonly TocEntry[]): Map<string, string> {
  const names = new Map<string, string>();
  for (const e of flatToc(toc)) if (e.href && !names.has(e.href)) names.set(e.href, e.displayLabel.trim() || e.href);
  return names;
}

/** The chapters to choose from, in the book's order, each once. */
export function chapterChoices(toc: readonly TocEntry[]): ChapterChoice[] {
  const names = chapterNames(toc);
  const out = new Map<string, ChapterChoice>();
  const walk = (entries: readonly TocEntry[]): void => {
    for (const e of entries) {
      if (e.subitems?.length) walk(e.subitems);
      else if (e.href && !out.has(e.href)) out.set(e.href, { href: e.href, label: names.get(e.href) ?? e.label });
    }
  };
  walk(toc);
  return [...out.values()];
}

/** The section a kept entry starts in, by its position (`tocEntriesOf`), or null for one of a MOBI's or an AZW3's. */
function sectionOf(cfi: string): number | null {
  const step = /^epubcfi\(\/6\/(\d+)!/.exec(cfi)?.[1];
  return step ? Number(step) / 2 - 1 : null;
}

/** The chapters the open book would count, from its location cache. Empty when the cache can't say. */
export function closedSpans(toc: readonly TocEntry[], cache: LocationsCache | null, minWords: number): ChapterSpan[] {
  if (!cache?.sectionCharCounts?.length) return [];
  const { totalLocs, sectionCharCounts, sectionWordCounts = [], tocStartFractions, anchorCharOffsets } = cache;
  const starts: number[] = [];
  let chars = 0;
  for (const n of sectionCharCounts) {
    starts.push(chars);
    chars += n;
  }
  const sections = new Map<string, number | null>();
  const walk = (entries: readonly TocEntry[]): void => {
    for (const e of entries) {
      if (e.href && !sections.has(e.href)) sections.set(e.href, sectionOf(e.cfi));
      walk(e.subitems ?? []);
    }
  };
  walk(toc);
  const startChar = (href: string): number | null => {
    const start = starts[sections.get(href) ?? -1];
    if (start !== undefined) return start + (anchorCharOffsets?.[href] ?? 0);
    // Close, not exact: these are shares of the book's bytes.
    const at = tocStartFractions?.[href];
    return at === undefined ? null : Math.round(at * chars);
  };
  return chapterSpans(toc, { startChar, totalLocs, sectionCharCounts, sectionWordCounts }, minWords);
}

/**
 * The chapters read, in the book's order, those no longer in the contents last, and how many there are to read. **Each
 * counts once**, however often it was read. The total is the chapters that can count by themselves and any other that
 * was read, such as a short one marked by hand, or null where the location cache can't say.
 */
export function chaptersRead(
  toc: readonly TocEntry[],
  cache: LocationsCache | null,
  counts: ReadonlyMap<string, readonly ChapterCount[]>,
  minWords: number
): { read: ChapterRead[]; total: number | null } {
  const names = chapterNames(toc);
  const order = [...names.keys()];
  const at = (href: string): number => (names.has(href) ? order.indexOf(href) : order.length);
  const read: ChapterRead[] = [];
  for (const [href, [last]] of counts) {
    if (last) read.push({ href, label: names.get(href) ?? null, date: last.date, mark: last.marked ? last.key : null });
  }
  read.sort((a, b) => at(a.href) - at(b.href));
  const spans = closedSpans(toc, cache, minWords);
  const known = names.size > 0 && !!cache?.totalLocs && !!cache.sectionCharCounts?.length;
  const total = known ? new Set([...spans.map((s) => s.href), ...read.map((r) => r.href)]).size : null;
  return { read, total };
}
