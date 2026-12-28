// A book's finish-by goal worked out from its files while the book is closed: the words left from its location cache
// and the latest position on any device, the pace from its `.orbis` samples and the last 7 days from every device's
// history of it. The `.orbis` view's **Finish by** row and the reading history view's **Finish by** section both use
// it, so they agree with each other and with the progress indicator. See docs/design/reading-streaks-and-goals.md,
// Finish by.

import { type App, TFile } from 'obsidian';
import { keptToc } from './built-toc';
import {
  type FinishState,
  finishState,
  type HistoryOrbis,
  historyOrbisOf,
  recentDays,
  recentMinPerDay,
} from './finish-by';
import { readBookHistories } from './history-store';
import { readProgressJson } from './orbis-io';
import {
  type LocationsCache,
  progressFilePath,
  readAllDeviceLocations,
  readLocsCache,
  type TocEntry,
} from './progress';
import { locAtCfi, locStartsOf } from './reader/loc-lookup';
import { trimmedMeanWpm, WPM_MIN_SAMPLES, wordsInFractionRange } from './reader/stats-math';
import { type BookSum, type HistoryFile, sessionKey } from './reading-history';
import { flattenTocWithDisambiguation, type TocItemLike } from './toc-utils';

/** What a goal's words left and pace are worked out from. */
export interface FinishSource {
  toc: readonly TocEntry[];
  /** The book's pace samples, from its `.orbis`. */
  wpmSamples: readonly number[];
  /** The book's location cache, for the words left. */
  locsCache: LocationsCache | null;
  /** The latest position on any device, as a CFI. */
  latestCfi: string | null;
  /** The book's seconds on a date, reading and listening together, on every device. */
  secOn: (date: string) => number;
  /** The first day the book was read on any device, for a goal with no date saved. Null with none. */
  firstRead: string | null;
}

/** The contents as the flattening reads them: an entry with no href matches nothing. */
function tocItems(toc: readonly TocEntry[]): TocItemLike[] {
  return toc.map((e) => ({ label: e.label, href: e.href ?? '', subitems: e.subitems ? tocItems(e.subitems) : null }));
}

/** The contents in reading order, for the end point and its end. */
export const flatToc = (toc: readonly TocEntry[]) => flattenTocWithDisambiguation(tocItems(toc));

/**
 * Words from the latest position to the end point, from the location cache: the position as a share of the
 * locations, the end where the next contents entry starts. Null without a cache or a position.
 */
function wordsLeft(src: FinishSource, goal: HistoryOrbis): number | null {
  const cache = src.locsCache;
  if (!cache?.sectionWordCounts?.length || !cache.totalLocs || !src.latestCfi) return null;
  const loc = locAtCfi(locStartsOf(cache.locNavCache), src.latestCfi);
  if (loc === null) return null;
  const from = Math.max(0, (loc - 1) / cache.totalLocs);
  let to = 1;
  const flat = flatToc(src.toc);
  const at = goal.finishAt ? flat.findIndex((e) => e.href === goal.finishAt?.href) : -1;
  const next = at >= 0 ? flat[at + 1]?.href : undefined;
  if (next && cache.tocStartFractions?.[next] !== undefined) to = cache.tocStartFractions[next];
  const chars = cache.sectionCharCounts ?? [];
  return wordsInFractionRange(from, to, {
    sectionSizes: [],
    totalBookSize: 0,
    sectionWordCounts: cache.sectionWordCounts,
    sectionCharCounts: chars,
    totalBookChars: chars.reduce((n, c) => n + c, 0),
  });
}

/**
 * Where a goal stands today, with the words left, or null for the words where they aren't known. On track is judged
 * over the days since the goal was saved, up to 7, or since the book's first session for a goal saved before that
 * date was kept.
 */
export function finishFrom(
  goal: HistoryOrbis,
  today: string,
  src: FinishSource
): { state: FinishState | null; wordsLeft: number | null } {
  const left = goal.finishBy ? wordsLeft(src, goal) : null;
  const since = goal.finishSet ?? src.firstRead;
  const state = finishState({
    goal,
    today,
    wordsLeft: left ?? 0,
    wpm: left === null ? 0 : trimmedMeanWpm(src.wpmSamples, WPM_MIN_SAMPLES),
    recentMin: recentMinPerDay(src.secOn, today, since),
    recentDays: recentDays(today, since),
  });
  return { state, wordsLeft: left };
}

/** The book's seconds by date from every device's history of it, less the sessions removed. */
export function bookSecByDate(files: readonly HistoryFile[], removed: ReadonlySet<string>): Map<string, number> {
  const secOn = new Map<string, number>();
  for (const file of files) {
    for (const [date, day] of Object.entries(file.days)) {
      for (const s of day.sessions) {
        if (s.marked || removed.has(sessionKey(file.deviceId, s.start))) continue;
        secOn.set(date, (secOn.get(date) ?? 0) + s.readSec + s.listenSec);
      }
    }
  }
  return secOn;
}

/** The book's seconds on a date, as `bookSecByDate` adds them up, and the first date with any. */
export function bookDaysFrom(
  files: readonly HistoryFile[],
  removed: ReadonlySet<string>
): Pick<FinishSource, 'secOn' | 'firstRead'> {
  const secOn = bookSecByDate(files, removed);
  return { secOn: (date) => secOn.get(date) ?? 0, firstRead: [...secOn.keys()].sort()[0] ?? null };
}

const listOf = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Where a closed book's goal stands today, read from its files. Null with no goal. */
async function readFinishState(app: App, bookFile: TFile, today: string): Promise<FinishState | null> {
  const raw = await readProgressJson(app, progressFilePath(bookFile));
  const goal = historyOrbisOf(raw);
  if (!goal.finishBy) return null;
  const [locsCache, devices, files] = await Promise.all([
    readLocsCache(app, bookFile),
    readAllDeviceLocations(app, bookFile),
    readBookHistories(app, bookFile.path),
  ]);
  const stats = raw.readingStats as { wpmSamples?: unknown } | undefined;
  return finishFrom(goal, today, {
    toc: keptToc(raw),
    wpmSamples: listOf(stats?.wpmSamples).filter((n): n is number => typeof n === 'number'),
    locsCache,
    latestCfi: devices[0]?.location ?? null,
    ...bookDaysFrom(files, new Set(goal.historyRemoved ?? [])),
  }).state;
}

/**
 * Each book's goal for the reading history view, which draws at once from what it holds: the state as last worked
 * out, while it's worked out again in the background once the day, the book's goal or its time changes, or its
 * `.orbis` does. `changed` is called when a state comes out different.
 */
export class FinishStates {
  private held = new Map<string, { key: string; state: FinishState | null }>();
  /** The key each book's state is being worked out for, so only the latest is kept. */
  private pending = new Map<string, string>();

  constructor(
    private readonly app: App,
    private readonly changed: () => void
  ) {}

  /** The book's state as last worked out, or undefined before the first. Starts working it out again when stale. */
  of(book: BookSum, today: string): FinishState | null | undefined {
    const minutes = Math.floor((book.readSec + book.listenSec) / 60);
    const key = [today, book.finishBy, book.finishReached, minutes].join('|');
    const held = this.held.get(book.path);
    if (held?.key !== key && this.pending.get(book.path) !== key) void this.load(book.path, key, today);
    return held?.state;
  }

  /** The book's `.orbis` changed: work its state out again, keeping the old one until then. */
  forget(bookPath: string): void {
    const held = this.held.get(bookPath);
    if (!held) return;
    held.key = '';
    this.changed();
  }

  private async load(bookPath: string, key: string, today: string): Promise<void> {
    this.pending.set(bookPath, key);
    const file = this.app.vault.getAbstractFileByPath(bookPath);
    const state = file instanceof TFile ? await readFinishState(this.app, file, today).catch(() => null) : null;
    if (this.pending.get(bookPath) !== key) return;
    this.pending.delete(bookPath);
    const before = this.held.get(bookPath)?.state;
    this.held.set(bookPath, { key, state });
    if (JSON.stringify(before) !== JSON.stringify(state)) this.changed();
  }
}
