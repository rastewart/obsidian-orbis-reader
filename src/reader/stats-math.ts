import type { FinishState } from '../finish-by';
import type { TodayTotal } from '../history-hub';
import { t } from '../i18n';
import type { PageDisplay, ProgressMode, ProgressStop } from '../settings';
import type { StatsTocItem } from './StatsHost';

/**
 * Pure reading-progress / pace math, extracted from `ReadingStats` so it can be unit
 * tested without DOM or ctx/host mocks. `ReadingStats` keeps the state (fraction,
 * samples, chapter-boundary cache, chip element) and forwards it into these functions.
 * All layout-independent: results depend only on content fractions + book structure,
 * never on font/screen. See docs/design/integration-test-strategy.md.
 */

export type Progress = { loc: number; total: number; pct: number };

// Maps locMode to the stop stored in the device settings. Only a lookup table: the cycle's order is `cycleStops`.
// 'blank' is always the last cycle stop; it isn't a toggleable mode. The two page stops come after it here so the
// older indexes keep their places; they are stops only when the setting is Both — see `cycleStops`. Reading history's
// Today and Finish by come after them, for the same reason.
export const LOC_MODE_MAP: ProgressStop[] = [
  'book-percent',
  'book-locs',
  'chapter-percent',
  'chapter-locs',
  'book-time',
  'chapter-time',
  'blank',
  'book-page-numbers',
  'chapter-page-numbers',
  'today',
  'finish',
];

/** The position mode a page stop belongs to: what it shows, and is reached by, when the book has no page numbers. */
export function positionModeOf(stop: ProgressStop): ProgressStop {
  if (stop === 'book-page-numbers') return 'book-locs';
  if (stop === 'chapter-page-numbers') return 'chapter-locs';
  return stop;
}

/** Whether the cycle has page stops: all, none, or each by whether it has a page at the current position. */
export type PageStops = boolean | { book: boolean; chapter: boolean };

/**
 * The stops the indicator cycles through: the enabled modes, then 'blank'.
 *
 * **With `pageStops`** — the setting is Both and the book has page numbers — a page stop follows the position modes
 * for each one enabled, so the order stays metric-major: the book's location, the chapter's location, the book's page,
 * the chapter's page. They have no toggles of their own: a page stop is on when its position mode is.
 *
 * **A page stop with no page here is left out**, given as `{ book, chapter }`: on a cover before page i, or in a
 * chapter with no pages, it would show its position mode's location, the same value as the stop before it.
 */
export function cycleStops(enabledRealIds: readonly ProgressMode[], pageStops: PageStops): ProgressStop[] {
  const stops: ProgressStop[] = [...enabledRealIds];
  if (pageStops) {
    const has = pageStops === true ? { book: true, chapter: true } : pageStops;
    const pages: ProgressStop[] = [];
    if (stops.includes('book-locs') && has.book) pages.push('book-page-numbers');
    if (stops.includes('chapter-locs') && has.chapter) pages.push('chapter-page-numbers');
    if (pages.length)
      stops.splice(Math.max(stops.indexOf('book-locs'), stops.indexOf('chapter-locs')) + 1, 0, ...pages);
  }
  return [...stops, 'blank'];
}

// ── Formatting ────────────────────────────────────────────────────────────────

export function formatWordCount(n: number): string {
  if (n < 1000) return String(Math.round(n));
  if (n < 10000) return `${(n / 1000).toFixed(1)}k`;
  return `${Math.round(n / 1000)}k`;
}

export function formatReadingTime(mins: number): string {
  if (mins < 1) return '<1m';
  if (mins < 60) return `${Math.round(mins)}m`;
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

// ── WPM sampling ────────────────────────────────────────────────────────────

/**
 * How many samples a pace has to rest on before it is shown anywhere.
 *
 * **Exported because two surfaces report the same figure**: the Stats tab's *Estimated pace*, and the reading-data
 * page's *Average reading speed*. Both rest on this threshold, so a book cannot read one pace on one screen and another
 * on the other with nothing to explain the gap.
 */
export const WPM_MIN_SAMPLES = 8;

/** Trimmed mean of the WPM buffer; 0 until at least `minSamples` are collected. */
export function trimmedMeanWpm(samples: readonly number[], minSamples: number): number {
  if (samples.length < minSamples) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const trim = Math.floor(sorted.length * 0.1);
  const trimmed = sorted.slice(trim, sorted.length - trim);
  return trimmed.reduce((s, v) => s + v, 0) / trimmed.length;
}

/**
 * Turn one (words, elapsed) reading interval into a WPM sample, or null when the
 * interval is outside the plausible range (too fast/slow to be genuine reading).
 */
export function computeWpmSample(words: number, elapsedSec: number): number | null {
  if (elapsedSec < 5 || elapsedSec > 180) return null;
  if (words < 20) return null;
  const wpm = (words / elapsedSec) * 60;
  return wpm > 50 && wpm < 1000 ? wpm : null;
}

/** Append a sample to the rolling buffer, dropping the oldest past 15. Returns a new array. */
export function pushWpmSample(buffer: readonly number[], wpm: number): number[] {
  const next = [...buffer, wpm];
  if (next.length > 15) next.shift();
  return next;
}

// ── Progress-mode cycling ────────────────────────────────────────────────────

/**
 * Advance to the next stop; 'blank' is always the final one. A page stop in a cycle without them (a book with no page
 * numbers) moves on from its position mode, which is what it was showing.
 */
export function cycleLocMode(
  currentMode: number,
  enabledRealIds: readonly ProgressMode[],
  pageStops: PageStops = false
): number {
  const stops = cycleStops(enabledRealIds, pageStops);
  let currentId = LOC_MODE_MAP[currentMode];
  if (!stops.includes(currentId)) currentId = positionModeOf(currentId);
  const nextId = stops[(stops.indexOf(currentId) + 1) % stops.length];
  return LOC_MODE_MAP.indexOf(nextId);
}

/**
 * Reconcile locMode against settings: adopt the persisted mode, and if the active
 * mode was just disabled, jump to the first enabled one (and report it for persisting).
 * 'blank' is exempt (it's a user-cycled hidden state, not a toggleable mode).
 */
export function resolveLocMode(
  currentMode: number,
  progressModeSetting: ProgressStop,
  enabledRealIds: readonly ProgressMode[]
): { mode: number; persist: ProgressMode | null } {
  const savedMode = LOC_MODE_MAP.indexOf(progressModeSetting);
  const mode = savedMode >= 0 ? savedMode : currentMode;
  // A page stop is on while its position mode is.
  const currentModeId = positionModeOf(LOC_MODE_MAP[mode]);
  if (
    currentModeId !== 'blank' &&
    enabledRealIds.length > 0 &&
    !enabledRealIds.includes(currentModeId as ProgressMode)
  ) {
    const first = enabledRealIds[0];
    return { mode: LOC_MODE_MAP.indexOf(first), persist: first };
  }
  return { mode, persist: null };
}

// ── Section / chapter progress ───────────────────────────────────────────────

export interface SectionProgressInput {
  fraction: number | null;
  totalBookSize: number;
  sectionSizes: readonly number[];
  currentSection: number;
  totalLocs: number | null;
}

/** Within-section progress from the book-level fraction + section byte-size offsets. */
export function sectionProgress(i: SectionProgressInput): Progress | null {
  if (i.fraction == null || i.totalBookSize <= 0) return null;
  let priorSize = 0;
  for (let k = 0; k < i.currentSection; k++) priorSize += i.sectionSizes[k] ?? 0;
  const currentSize = i.sectionSizes[i.currentSection] ?? 0;
  if (currentSize <= 0) return null;
  const sectionWidth = currentSize / i.totalBookSize;
  const sectionStart = priorSize / i.totalBookSize;
  const prog = Math.max(0, Math.min(1, (i.fraction - sectionStart) / sectionWidth));
  const pct = Math.round(prog * 100);
  if (i.totalLocs) {
    const total = Math.max(1, Math.round(i.totalLocs * sectionWidth));
    const loc = Math.max(1, Math.round(prog * total));
    return { loc, total, pct };
  }
  return { loc: 0, total: 0, pct };
}

export interface ChapterBoundariesInput {
  tocItems: ReadonlyArray<StatsTocItem>;
  sectionLocInfo: ReadonlyArray<{ startLoc: number }>;
  tocStartFractions: ReadonlyMap<string, number>;
  totalLocs: number;
  sectionSizes: readonly number[];
  totalBookSize: number;
  hrefToSectionIndex: (href: string | undefined) => number;
}

export interface ChapterBoundariesResult {
  boundaries: Array<{ startFraction: number; endFraction: number }>;
  flatHrefs: string[];
}

/**
 * Build [{startFraction, endFraction}] for every flat TOC entry, keyed by content
 * position (0–1). Assigns each chapter's start from `tocStartFractions` when known,
 * else falls back (byte offset → section-loc → even distribution for unvisited
 * chapters, so adjacent unvisited chapters never share a fraction → no false 100%).
 */
export function chapterBoundaries(i: ChapterBoundariesInput): ChapterBoundariesResult {
  if (!i.tocItems.length || (i.sectionLocInfo.length === 0 && i.tocStartFractions.size === 0)) {
    return { boundaries: [], flatHrefs: [] };
  }

  const flat: Array<{ href: string | undefined }> = [];
  const flatten = (items: ReadonlyArray<StatsTocItem>): void => {
    for (const item of items) {
      flat.push({ href: item.href || undefined });
      if (item.subitems?.length) flatten(item.subitems);
    }
  };
  flatten(i.tocItems);
  if (flat.length === 0) return { boundaries: [], flatHrefs: [] };

  const sectionIndices = flat.map((e) => i.hrefToSectionIndex(e.href));
  const startFractions: number[] = new Array(flat.length).fill(0) as number[];
  for (let idx = 0; idx < flat.length; idx++) {
    const { href } = flat[idx];
    if (href && i.tocStartFractions.has(href)) {
      startFractions[idx] = i.tocStartFractions.get(href)!;
    } else {
      const sIdx = sectionIndices[idx];
      if (sIdx >= 0 && i.totalBookSize > 0) {
        let cumBytes = 0;
        for (let j = 0; j < sIdx; j++) cumBytes += i.sectionSizes[j] ?? 0;
        startFractions[idx] = cumBytes / i.totalBookSize;
      } else if (sIdx >= 0 && i.sectionLocInfo[sIdx] && i.totalLocs > 0) {
        startFractions[idx] = i.sectionLocInfo[sIdx].startLoc / i.totalLocs;
      } else {
        // Distribute remaining space evenly so adjacent unvisited chapters don't share
        // the same fraction (which would cause zero span → 100% display).
        const remaining = flat.length - idx;
        startFractions[idx] = idx > 0 ? startFractions[idx - 1] + (1.0 - startFractions[idx - 1]) / remaining : 0;
      }
    }
  }

  const flatHrefs = flat.map((e) => e.href ?? '');
  const boundaries = startFractions.map((sf, idx) => ({
    startFraction: sf,
    endFraction: idx + 1 < startFractions.length ? startFractions[idx + 1] : 1.0,
  }));
  return { boundaries, flatHrefs };
}

export interface ChapterProgressInput {
  fraction: number;
  boundaries: ReadonlyArray<{ startFraction: number; endFraction: number }>;
  flatHrefs: readonly string[];
  tocItemHref: string;
  totalLocs: number;
}

/**
 * Progress within the current chapter. Caller guarantees `fraction != null` and
 * `boundaries` non-empty (otherwise it falls back to `sectionProgress` upstream).
 */
export function chapterProgressFromBoundaries(i: ChapterProgressInput): Progress {
  const idx = currentChapterIndex(i);
  const { startFraction, endFraction } = i.boundaries[idx];
  const span = Math.max(0.0001, endFraction - startFraction);
  const ratio = Math.max(0, Math.min(1, (i.fraction - startFraction) / span));
  const pct = Math.round(ratio * 100);
  const total = Math.max(1, Math.round(span * i.totalLocs));
  const loc = Math.max(1, Math.min(total, Math.round(ratio * total)));
  return { loc, total, pct };
}

/** Which contents entry the reader is in: the one foliate names, else the last to start at or before `fraction`. */
export function currentChapterIndex(i: Omit<ChapterProgressInput, 'totalLocs'>): number {
  const named = i.tocItemHref ? i.flatHrefs.indexOf(i.tocItemHref) : -1;
  if (named >= 0) return named;
  let idx = 0;
  for (let k = 1; k < i.boundaries.length; k++) {
    if (i.boundaries[k].startFraction <= i.fraction) idx = k;
    else break;
  }
  return idx;
}

/**
 * Where in a chapter the page is, counted in the book's own locations: the chapter starts in location `startLoc`, the
 * next one in `nextStartLoc`, and the page is in `currentLoc`. So a chapter's location and its start add up to the
 * book's location the indicator shows. Counts from 1; a page before the start (a title page the contents skips) is 1.
 */
export function chapterLocs(
  currentLoc: number,
  startLoc: number,
  nextStartLoc: number
): { loc: number; total: number } {
  const total = Math.max(1, nextStartLoc - startLoc);
  return { loc: Math.max(1, Math.min(total, currentLoc - startLoc + 1)), total };
}

// ── Word-count density ───────────────────────────────────────────────────────

export interface WordsInFractionInput {
  sectionSizes: readonly number[];
  totalBookSize: number;
  sectionWordCounts: readonly number[];
  sectionCharCounts: readonly number[];
  totalBookChars: number;
}

/**
 * Estimate word count between two content fractions using per-section word density.
 * Byte-based when section sizes are available; text-char-based fallback otherwise.
 */
export function wordsInFractionRange(from: number, to: number, i: WordsInFractionInput): number {
  if (from >= to || !i.sectionWordCounts.length) return 0;
  if (i.totalBookSize > 0) {
    let words = 0;
    let cumBytes = 0;
    for (let k = 0; k < i.sectionSizes.length; k++) {
      const sBytes = i.sectionSizes[k] ?? 0;
      if (sBytes <= 0) {
        cumBytes += sBytes;
        continue;
      }
      const sStart = cumBytes / i.totalBookSize;
      const sEnd = (cumBytes + sBytes) / i.totalBookSize;
      const overlap = Math.min(to, sEnd) - Math.max(from, sStart);
      if (overlap > 0) words += (overlap / (sEnd - sStart)) * (i.sectionWordCounts[k] ?? 0);
      cumBytes += sBytes;
    }
    return words;
  }
  // Fallback: text-char-based (used when section byte sizes are unavailable)
  if (!i.totalBookChars || !i.sectionCharCounts.length) return 0;
  let words = 0;
  let cumChars = 0;
  for (let k = 0; k < i.sectionCharCounts.length; k++) {
    const sChars = i.sectionCharCounts[k];
    if (sChars <= 0) {
      cumChars += sChars;
      continue;
    }
    const sStart = cumChars / i.totalBookChars;
    const sEnd = (cumChars + sChars) / i.totalBookChars;
    const overlap = Math.min(to, sEnd) - Math.max(from, sStart);
    if (overlap > 0) words += (overlap / (sEnd - sStart)) * (i.sectionWordCounts[k] ?? 0);
    cumChars += sChars;
  }
  return words;
}

// ── Chip label ────────────────────────────────────────────────────────────────

export interface LocLabelState {
  fraction: number | null;
  location: { current: number; total: number } | null;
  chapterProgress: Progress | null;
  wpm: number;
  wordsRemainingBook: number;
  wordsRemainingChapter: number;
  /**
   * What the two position modes show: page numbers when the setting is Page numbers and the book has them, locations
   * otherwise. The page stops show page numbers whatever this says. Locations when absent.
   */
  positions?: 'pages' | 'locations';
  /** The page at the top of the view and "of N", for a book with page numbers. */
  page?: { label: string; total: number } | null;
  /** The page's place in its chapter. */
  chapterPage?: { n: number; total: number } | null;
  /** Today's time against the daily goal, for the Today mode; null while it has nothing to show. */
  today?: TodayTotal | null;
  /** Where the book's finish-by goal stands, with its date as shown, for the Finish by mode. */
  finish?: { state: FinishState; date: string } | null;
}

/** A page number or a location, as one of the position stops shows it. */
interface Position {
  kind: 'page' | 'loc';
  current: string;
  total: string;
}

const count = (n: number): string => n.toLocaleString();

/** What a position stop shows, or null when it has nothing to show yet. */
function positionAt(mode: number, s: LocLabelState): Position | null {
  const stop = LOC_MODE_MAP[mode];
  const chapter = stop === 'chapter-locs' || stop === 'chapter-page-numbers';
  const wantsPage = stop === 'book-page-numbers' || stop === 'chapter-page-numbers' || s.positions === 'pages';
  if (wantsPage) {
    if (!chapter && s.page) return { kind: 'page', current: s.page.label, total: count(s.page.total) };
    if (chapter && s.chapterPage)
      return { kind: 'page', current: count(s.chapterPage.n), total: count(s.chapterPage.total) };
  }
  if (!chapter && s.location?.total)
    return { kind: 'loc', current: count(s.location.current), total: count(s.location.total) };
  if (chapter && s.chapterProgress?.total)
    return { kind: 'loc', current: count(s.chapterProgress.loc), total: count(s.chapterProgress.total) };
  return null;
}

const isPositionStop = (mode: number): boolean =>
  ['book-locs', 'chapter-locs', 'book-page-numbers', 'chapter-page-numbers'].includes(LOC_MODE_MAP[mode] ?? '');

/**
 * The words a screen reader says for a position stop: "page 12 of 340 in the book", "location 3 of 12 in the
 * chapter". `p.` and `loc.` are read out as letters, or as a word, so the chip's accessible name spells them out.
 * Null for the other modes, whose text reads aloud as it is.
 */
export function spokenLocLabel(mode: number, s: LocLabelState): string | null {
  if (LOC_MODE_MAP[mode] === 'today') return s.today ? todayLabel(s, true) : null;
  if (LOC_MODE_MAP[mode] === 'finish') return s.finish ? finishLabel(s, true) : null;
  if (!isPositionStop(mode)) return null;
  const at = positionAt(mode, s);
  if (!at) return null;
  const chapter = LOC_MODE_MAP[mode] === 'chapter-locs' || LOC_MODE_MAP[mode] === 'chapter-page-numbers';
  const vars = { current: at.current, total: at.total };
  if (at.kind === 'page') return t(chapter ? 'progress.spoken_chapter_page' : 'progress.spoken_book_page', vars);
  return t(chapter ? 'progress.spoken_chapter_loc' : 'progress.spoken_book_loc', vars);
}

const positionText = (at: Position): string =>
  t(at.kind === 'page' ? 'progress.page_of' : 'progress.loc_of', { current: at.current, total: at.total });

/**
 * What the chip shows when the value it wants does not exist yet.
 *
 * **An em dash, and the same one the Stats tab uses.** Three ASCII periods would read as a string that ran out of room.
 * Nothing is missing for lack of space: two of the six modes are time-remaining, and a time needs a reading pace, which
 * needs eight sessions.
 *
 * The Stats tab renders `—` for the same fact (see `renderStatsPane`, where time remaining is `'—'` without a pace), so
 * this is one state with one symbol rather than two. A word — "pending", say — would promise that something is coming,
 * but spend most of a two-character monospace chip failing to say when; the reader who wants that opens Stats, which
 * says *Gathering data…* and counts the samples.
 */
const NO_VALUE_YET = '—';

/** How near the daily goal the Today mode starts to add the time to the end of the chapter. */
const TODAY_NEAR_SEC = 15 * 60;
/** A chapter end further than this is no near place to stop, so the Today mode leaves it out. */
const TODAY_CHAPTER_MAX_MIN = 60;

/**
 * The Today mode: `⏱ 12 of 30 min today`, with ✓ once the goal is met, or `⏱ 12 min today` with no goal. Within 15
 * minutes of the goal, with the pace known, the time to the end of the chapter takes the place of "today", as the
 * chapter-time mode shows it: `⏱ 22 of 30 min · 📑 ~6m`. A goal met near a chapter's end gives a natural place to
 * stop. Short, since the toolbar keeps room for the widest label in the cycle. `spoken` gives the words a screen
 * reader says. The em dash while there is nothing to show.
 */
function todayLabel(s: LocLabelState, spoken = false): string {
  const today = s.today;
  if (!today) return NO_VALUE_YET;
  if (today.period === 'week' || today.period === 'month') return periodLabel(today, today.period, spoken);
  if (today.goalMin <= 0) return aloneLabel(today.sec, spoken);
  const vars = { read: count(Math.floor(today.sec / 60)), goal: count(today.goalMin) };
  const left = today.goalMin * 60 - today.sec;
  if (left <= 0) return t(spoken ? 'progress.spoken_today_met' : 'progress.today_met', vars);
  const chapterMins = s.wpm ? s.wordsRemainingChapter / s.wpm : null;
  if (left <= TODAY_NEAR_SEC && chapterMins !== null && chapterMins < TODAY_CHAPTER_MAX_MIN) {
    const time = formatReadingTime(chapterMins);
    return t(spoken ? 'progress.spoken_today_chapter' : 'progress.today_chapter', { ...vars, time });
  }
  return t(spoken ? 'progress.spoken_today' : 'progress.today', vars);
}

/** The Today mode with no goal: `⏱ 12 min today`. */
function aloneLabel(sec: number, spoken: boolean): string {
  const read = Math.floor(sec / 60);
  if (!spoken) return t('progress.today_alone', { read: count(read) });
  return read === 1 ? t('progress.spoken_today_alone_one') : t('progress.spoken_today_alone', { read: count(read) });
}

/**
 * The Finish by mode: `🏁 18 min a day to Jan 31`. Before the pace is known, the date and **Gathering data…**, as the
 * Stats tab says. ✓ once the end point is reached, and the date alone once it has passed. `spoken` gives the words a
 * screen reader says.
 */
function finishLabel(s: LocLabelState, spoken = false): string {
  const finish = s.finish;
  if (!finish) return NO_VALUE_YET;
  const date = finish.date;
  const state = finish.state;
  if (state.kind === 'reached')
    return t(spoken ? 'progress.spoken_finish_reached' : 'progress.finish_reached', { date });
  if (state.kind === 'past') return t(spoken ? 'progress.spoken_finish_past' : 'progress.finish_past', { date });
  if (state.kind === 'gathering')
    return t(spoken ? 'progress.spoken_finish_gathering' : 'progress.finish_gathering', { date });
  if (!state.minPerDay) return t(spoken ? 'progress.spoken_finish_plain' : 'progress.finish_plain', { date });
  return t(spoken ? 'progress.spoken_finish_pace' : 'progress.finish_pace', { date, n: count(state.minPerDay) });
}

/** Minutes as the Today mode's week and month forms write them: `40 min`, `1 h 40` or `3 h`. */
function shortTime(min: number): string {
  const m = Math.floor(min);
  if (m < 60) return t('progress.short_minutes', { m: count(m) });
  const rest = m % 60;
  const h = count(Math.floor(m / 60));
  return rest ? t('progress.short_hours_minutes', { h, m: String(rest) }) : t('progress.short_hours', { h });
}

/**
 * The Today mode with no daily goal: `⏱ 1 h 40 of 3 h this week` against a weekly goal, or `⏱ 6 h 20 of 20 h this
 * month` against a monthly one with no weekly goal either. ✓ once met.
 */
function periodLabel(today: TodayTotal, period: 'week' | 'month', spoken: boolean): string {
  const vars = { read: shortTime(today.sec / 60), goal: shortTime(today.goalMin) };
  const met = today.sec >= today.goalMin * 60;
  if (period === 'month') {
    if (met) return t(spoken ? 'progress.spoken_month_met' : 'progress.month_met', vars);
    return t(spoken ? 'progress.spoken_month' : 'progress.month', vars);
  }
  if (met) return t(spoken ? 'progress.spoken_week_met' : 'progress.week_met', vars);
  return t(spoken ? 'progress.spoken_week' : 'progress.week', vars);
}

/** Format the progress chip text for the given stop, an index into `LOC_MODE_MAP`. */
export function formatLocLabel(mode: number, s: LocLabelState): string {
  switch (mode) {
    case 0: // 📖 xx% — book percentage
      return s.fraction != null ? `📖 ${Math.round(s.fraction * 100)}%` : NO_VALUE_YET;
    case 1: // 📖 p. 12 of 340, or 📖 loc. 3 of 99 — the book position
    case 7: {
      // 📖 p. 12 of 340 — the book's page, in Both
      const at = positionAt(mode, s);
      if (at) return `📖 ${positionText(at)}`;
      return s.fraction != null ? `📖 ${Math.round(s.fraction * 100)}%` : NO_VALUE_YET;
    }
    case 2: // 📑 xx% — chapter percentage
      return s.chapterProgress ? `📑 ${s.chapterProgress.pct}%` : NO_VALUE_YET;
    case 3: // 📑 p. 3 of 12, or 📑 loc. 3 of 12 — the chapter position
    case 8: {
      // 📑 p. 3 of 12 — the chapter's page, in Both
      const at = positionAt(mode, s);
      return at ? `📑 ${positionText(at)}` : '';
    }
    case 4: // 📖 ~Xm — time remaining in book
      if (!s.wpm) return `📖 ${NO_VALUE_YET}`;
      return `📖 ~${formatReadingTime(s.wordsRemainingBook / s.wpm)}`;
    case 5: // 📑 ~Xm — time remaining in chapter
      if (!s.wpm) return `📑 ${NO_VALUE_YET}`;
      return `📑 ~${formatReadingTime(s.wordsRemainingChapter / s.wpm)}`;
    case 6: // blank — user-cycled hidden state
      return '';
    case 9: // ⏱ 12 of 30 min today — reading history's daily goal
      return todayLabel(s);
    case 10: // 🏁 18 min a day to Jan 31 — the book's finish-by goal
      return finishLabel(s);
    default:
      return NO_VALUE_YET;
  }
}

/** What the widest labels are worked out from: the book's totals, as far as they are known. */
export interface WidestLabelBook {
  /** Locations in the book; unknown before foliate or the index has counted them. */
  locTotal: number | null;
  /** "Of N" for the book's pages, and its longest page label; null for a book without page numbers. */
  pageTotal: number | null;
  longestPageLabel: string | null;
  pageDisplay: PageDisplay;
  /** The finish-by date as the Finish by mode shows it, while the book has one. */
  finishDate?: string | null;
  /** The period the Today mode shows when it isn't today: this week or this month, with no daily goal set. */
  todayPeriod?: 'week' | 'month' | null;
}

/**
 * The longest label each stop in the cycle can show in this book, so the toolbar can keep room for the widest
 * (`ToolbarOverflow`) and leave its buttons where they are as the numbers change: `loc. 99` turning into `loc. 100`
 * must not push a button off the toolbar partway through a chapter.
 *
 * Every number is the largest it can be: the current position at the total, a chapter as long as the book, 100%,
 * and 99 hours to go. Until the locations are counted, four digits stand in for them.
 */
export function widestLocLabels(enabledRealIds: readonly ProgressMode[], book: WidestLabelBook): string[] {
  const loc = book.locTotal && book.locTotal > 0 ? book.locTotal : 9999;
  const pages = book.pageTotal != null && book.pageTotal > 0 && !!book.longestPageLabel;
  const total = book.pageTotal ?? 0;
  const state: LocLabelState = {
    fraction: 1,
    location: { current: loc, total: loc },
    chapterProgress: { loc, total: loc, pct: 100 },
    wpm: 1,
    wordsRemainingBook: 99 * 60 + 59,
    wordsRemainingChapter: 99 * 60 + 59,
    positions: pages && book.pageDisplay === 'pages' ? 'pages' : 'locations',
    page: pages ? { label: book.longestPageLabel as string, total } : null,
    chapterPage: pages ? { n: total, total } : null,
    today: { sec: 999 * 60, goalMin: 999 },
  };
  const labels = cycleStops(enabledRealIds, pages && book.pageDisplay === 'both').map((stop) =>
    formatLocLabel(LOC_MODE_MAP.indexOf(stop), state)
  );
  labels.push(...historyWidest(enabledRealIds, book, state));
  return labels.filter((label) => label.length > 0);
}

/**
 * The reading history modes' longer forms, beyond what the cycle's own labels show: Today near the goal with the
 * chapter's end, Today's week or month, and Finish by's minutes a day and Gathering data….
 */
function historyWidest(enabledRealIds: readonly ProgressMode[], book: WidestLabelBook, state: LocLabelState): string[] {
  const out: string[] = [];
  const today = LOC_MODE_MAP.indexOf('today');
  if (enabledRealIds.includes('today')) {
    // As wide as it gets, a minute short with 59 to go.
    out.push(formatLocLabel(today, { ...state, today: { sec: 998 * 60, goalMin: 999 }, wordsRemainingChapter: 59 }));
    // 99 hours and 59 minutes read of 99 hours while the week is what it shows, and 999 hours for a month.
    const hours = book.todayPeriod === 'month' ? 999 : 99;
    const period = book.todayPeriod;
    if (period)
      out.push(formatLocLabel(today, { ...state, today: { sec: hours * 3600 + 59 * 60, goalMin: 99 * 60, period } }));
  }
  if (enabledRealIds.includes('finish') && book.finishDate) {
    const date = book.finishDate;
    const pace = {
      kind: 'pace',
      finishBy: '',
      wordsLeft: 1,
      minPerDay: 999,
      daysLeft: 1,
      recentMin: null,
      recentDays: 7,
    } as const;
    const gathering = { kind: 'gathering', finishBy: '', wordsLeft: 1 } as const;
    for (const finish of [pace, gathering])
      out.push(formatLocLabel(LOC_MODE_MAP.indexOf('finish'), { ...state, finish: { state: finish, date } }));
  }
  return out;
}
