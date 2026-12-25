// Reading history, without Obsidian: the clock's rule, the midnight split, when a page's locations count, the shapes
// of the per-book history file and the rollup, and goals with their history.
//
// Pure, so every rule can be tested with a made-up clock. `history-store.ts` reads and writes the files, and
// `reader/ReadingHistory.ts` feeds the recorder from a book that is open. See docs/design/reading-streaks-and-goals.md.

// ── Constants ────────────────────────────────────────────────────────────────

/** The version of the per-book history file and of the rollup. A file with a higher one is read, never written. */
export const HISTORY_FILE_VERSION = 1;
export const ROLLUP_FILE_VERSION = 1;

/** How often the clock adds time. */
export const TICK_MS = 15_000;
/** A session ends after this long with nothing counted. */
export const SESSION_GAP_MS = 5 * 60_000;
/** The most one listening gap between ticks counts, for a player that went on with the screen locked. */
const LISTEN_GAP_MAX_MS = 5 * 60_000;
/** Counted time between writes of the history file. */
export const WRITE_EVERY_MS = 60_000;
/** The shortest time a page must stay on screen for its locations to count. */
const PAGE_MIN_MS = 2_000;
/**
 * The shortest time a chapter's end must be on screen to be reached. Its last page can hold a few words, read in less
 * than `PAGE_MIN_MS`. Long enough to leave out the moment a section takes to load.
 */
export const END_MIN_MS = 500;
/**
 * The fastest reading that still counts as reading. It only has to tell reading from flicking through pages, so it is
 * twice what pace sampling allows (`computeWpmSample`), which has to leave skimming out of the reading speed.
 */
const PAGE_MAX_WPM = 2_000;

/** The idle cut-off, in seconds: its range, its step and its default. A setting on each device. */
const CUTOFF_MIN_SEC = 30;
const CUTOFF_MAX_SEC = 180;
const CUTOFF_STEP_SEC = 15;
export const CUTOFF_DEFAULT_SEC = 120;

// ── The idle cut-off ─────────────────────────────────────────────────────────

/** Every value the cut-off can take, in order: 30 to 180 seconds in 15-second steps. */
export function cutoffChoices(): number[] {
  const out: number[] = [];
  for (let sec = CUTOFF_MIN_SEC; sec <= CUTOFF_MAX_SEC; sec += CUTOFF_STEP_SEC) out.push(sec);
  return out;
}

/**
 * The cut-off a stored value means: in range and on a step. A hand-edited value is moved to the nearest one allowed,
 * and anything that is not a number is the default.
 */
export function settleCutoff(value: unknown): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(n)) return CUTOFF_DEFAULT_SEC;
  const stepped = CUTOFF_MIN_SEC + Math.round((n - CUTOFF_MIN_SEC) / CUTOFF_STEP_SEC) * CUTOFF_STEP_SEC;
  return Math.min(CUTOFF_MAX_SEC, Math.max(CUTOFF_MIN_SEC, stepped));
}

// ── The clock ────────────────────────────────────────────────────────────────

/**
 * The reading time to add at a tick: the time since the last tick, but none after the cut-off has passed since the
 * last input. A phone that suspended the plugin brings one long gap, and this caps it the same way.
 */
export function countedReadingMs(now: number, lastInput: number, lastTick: number, cutoffMs: number): number {
  return Math.max(0, Math.min(now, lastInput + cutoffMs) - lastTick);
}

/**
 * The listening time to add at a tick: the whole gap, up to 5 minutes, while the player was playing at both ends of
 * it. Listening goes on with the screen locked, when ticks can be slowed or held back, so input has no part in it.
 */
export function countedListeningMs(now: number, lastTick: number, playingThen: boolean, playingNow: boolean): number {
  if (!playingThen || !playingNow) return 0;
  return Math.min(Math.max(0, now - lastTick), LISTEN_GAP_MAX_MS);
}

// ── Days ─────────────────────────────────────────────────────────────────────

/** The device's local date for a moment, as `YYYY-MM-DD`. */
export function localDate(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** The next local midnight after a moment. */
function nextMidnight(ms: number): number {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
}

/** A stretch of time cut at each local midnight it crosses, each piece with its date. */
export function splitAtMidnight(start: number, end: number): { date: string; start: number; end: number }[] {
  const out: { date: string; start: number; end: number }[] = [];
  let from = start;
  while (from < end) {
    const to = Math.min(end, nextMidnight(from));
    out.push({ date: localDate(from), start: from, end: to });
    from = to;
  }
  return out;
}

// ── Locations read ───────────────────────────────────────────────────────────

/** How long a page with this many words must stay on screen for its locations to count. */
export function pageReadMs(words: number): number {
  return Math.max(PAGE_MIN_MS, (Math.max(0, words) * 60_000) / PAGE_MAX_WPM);
}

/** One location on a page, and its words from the location index. */
export interface PageLoc {
  loc: number;
  words: number;
}

// ── The per-book history file ────────────────────────────────────────────────

/** One stretch of reading, as the history file keeps it. Times in milliseconds, durations in whole seconds. */
export interface HistorySession {
  start: number;
  end: number;
  lastInput: number;
  cutoffSec: number;
  readSec: number;
  listenSec: number;
  words: number;
  locs: number[];
  chapters: string[];
  /** The chapters whose end was reached, whether or not enough of them was read for them to count. */
  ends?: string[];
  /** A chapter the reader marked as read: the entry has that chapter, and no time or words. */
  marked?: true;
}

interface HistoryDay {
  sessions: HistorySession[];
}

/** `<book>.history.<deviceId>.json`: one device's reading of one book. */
export interface HistoryFile {
  version: number;
  deviceId: string;
  deviceName: string;
  days: Record<string, HistoryDay>;
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** A session as read from a file, or null when it has no start to be known by. Missing numbers read as 0. */
function parseSession(raw: unknown): HistorySession | null {
  if (!isObject(raw) || typeof raw.start !== 'number') return null;
  const ends = strings(raw.ends);
  return {
    start: raw.start,
    end: num(raw.end) || raw.start,
    lastInput: num(raw.lastInput),
    cutoffSec: num(raw.cutoffSec),
    readSec: num(raw.readSec),
    listenSec: num(raw.listenSec),
    words: num(raw.words),
    locs: Array.isArray(raw.locs) ? raw.locs.filter((l): l is number => typeof l === 'number') : [],
    chapters: strings(raw.chapters),
    ...(ends.length ? { ends } : {}),
    ...(raw.marked === true ? { marked: true as const } : {}),
  };
}

/**
 * A history file as read, or null when it is not one. Days and sessions of the wrong shape are left out, so a
 * half-synced file still gives what it can.
 */
export function parseHistoryFile(raw: unknown): HistoryFile | null {
  if (!isObject(raw) || typeof raw.deviceId !== 'string') return null;
  const days: Record<string, HistoryDay> = {};
  if (isObject(raw.days)) {
    for (const [date, day] of Object.entries(raw.days)) {
      if (!DATE_KEY.test(date) || !isObject(day) || !Array.isArray(day.sessions)) continue;
      const sessions = day.sessions.map(parseSession).filter((s): s is HistorySession => s !== null);
      if (sessions.length) days[date] = { sessions };
    }
  }
  return {
    version: num(raw.version) || 1,
    deviceId: raw.deviceId,
    deviceName: typeof raw.deviceName === 'string' ? raw.deviceName : '',
    days,
  };
}

/** A new, empty history file for this device. */
export function emptyHistoryFile(deviceId: string, deviceName: string): HistoryFile {
  return { version: HISTORY_FILE_VERSION, deviceId, deviceName, days: {} };
}

/**
 * The file with each session put in its day: one with the same start replaces the one there, so writing a session
 * that is still going again and again keeps one copy. Sessions stay in start order.
 */
export function withSessions(
  file: HistoryFile,
  added: readonly { date: string; session: HistorySession }[]
): HistoryFile {
  const days: Record<string, HistoryDay> = { ...file.days };
  for (const { date, session } of added) {
    const kept = (days[date]?.sessions ?? []).filter((s) => s.start !== session.start);
    days[date] = { sessions: [...kept, session].sort((a, b) => a.start - b.start) };
  }
  return { ...file, days };
}

/** Every location counted on a date in this file, across its sessions. */
export function locsOn(file: HistoryFile | null, date: string): Set<number> {
  const out = new Set<number>();
  for (const s of file?.days[date]?.sessions ?? []) for (const l of s.locs) out.add(l);
  return out;
}

/** The key a removed session is known by in a book's `.orbis`: `deviceId@start`. */
export function sessionKey(deviceId: string, start: number): string {
  return `${deviceId}@${start}`;
}

/**
 * The entry a chapter marked as read is kept as, with no time or words. `made` is when it was marked, which is part of
 * its key, whatever date it's for.
 */
export const markSession = (made: number, href: string, cutoffSec: number): HistorySession => ({
  start: made,
  end: made,
  lastInput: made,
  cutoffSec,
  readSec: 0,
  listenSec: 0,
  words: 0,
  locs: [],
  chapters: [href],
  marked: true,
});

/** What one day comes to: the sums of its sessions, less any the reader removed. */
interface DayTotals {
  readSec: number;
  listenSec: number;
  words: number;
  chapters: number;
}

function dayTotals(file: HistoryFile, date: string, removed: ReadonlySet<string> = new Set()): DayTotals {
  const out: DayTotals = { readSec: 0, listenSec: 0, words: 0, chapters: 0 };
  for (const s of file.days[date]?.sessions ?? []) {
    if (removed.has(sessionKey(file.deviceId, s.start))) continue;
    out.readSec += s.readSec;
    out.listenSec += s.listenSec;
    out.words += s.words;
    out.chapters += s.chapters.length;
  }
  return out;
}

// ── The rollup ───────────────────────────────────────────────────────────────

interface RollupDay extends DayTotals {
  books: Record<string, DayTotals>;
}

/**
 * A copy of the book's reading history fields from its `.orbis`, with that file's mtime when copied, so a view across
 * books needs no `.orbis` read. `removed` holds this device's removed sessions only, the ones its rollup leaves out.
 */
export interface RollupOrbis {
  mtime: number;
  finishBy?: string;
  finishReached?: string;
  finished?: string[];
  removed?: string[];
}

interface RollupBook {
  title: string;
  readSec: number;
  listenSec: number;
  words: number;
  lastRead: string;
  orbis?: RollupOrbis;
}

/** `orbis-history.<deviceId>.json`: every book this device has read, by day. Derived from the history files. */
export interface Rollup {
  version: number;
  deviceId: string;
  deviceName: string;
  built: number;
  days: Record<string, RollupDay>;
  books: Record<string, RollupBook>;
}

export function emptyRollup(deviceId: string, deviceName: string): Rollup {
  return { version: ROLLUP_FILE_VERSION, deviceId, deviceName, built: 0, days: {}, books: {} };
}

const totalsOf = (raw: unknown): DayTotals => {
  const o = isObject(raw) ? raw : {};
  return { readSec: num(o.readSec), listenSec: num(o.listenSec), words: num(o.words), chapters: num(o.chapters) };
};

/** A book's copy of its `.orbis` fields as read, or null when there is none. */
function parseRollupOrbis(raw: unknown): RollupOrbis | null {
  if (!isObject(raw)) return null;
  const out: RollupOrbis = { mtime: num(raw.mtime) };
  if (typeof raw.finishBy === 'string' && DATE_KEY.test(raw.finishBy)) out.finishBy = raw.finishBy;
  if (typeof raw.finishReached === 'string' && DATE_KEY.test(raw.finishReached)) out.finishReached = raw.finishReached;
  if (Array.isArray(raw.finished)) {
    const dates = raw.finished.filter((d): d is string => typeof d === 'string' && DATE_KEY.test(d));
    if (dates.length) out.finished = dates;
  }
  if (Array.isArray(raw.removed)) out.removed = raw.removed.filter((k): k is string => typeof k === 'string');
  return out;
}

/** A rollup's books, each with the fields it lacks filled in. */
function parseRollupBooks(raw: unknown): Record<string, RollupBook> {
  const books: Record<string, RollupBook> = {};
  if (!isObject(raw)) return books;
  for (const [path, b] of Object.entries(raw)) {
    if (!isObject(b)) continue;
    const title = typeof b.title === 'string' ? b.title : '';
    const lastRead = typeof b.lastRead === 'string' ? b.lastRead : '';
    books[path] = { title, ...pickTime(totalsOf(b)), lastRead };
    const orbis = parseRollupOrbis(b.orbis);
    if (orbis) books[path].orbis = orbis;
  }
  return books;
}

/** A rollup's days, each one's totals worked out again from its books. */
function parseRollupDays(raw: unknown): Record<string, RollupDay> {
  const days: Record<string, RollupDay> = {};
  if (!isObject(raw)) return days;
  for (const [date, d] of Object.entries(raw)) {
    if (!DATE_KEY.test(date) || !isObject(d) || !isObject(d.books)) continue;
    const dayBooks: Record<string, DayTotals> = {};
    for (const [path, t] of Object.entries(d.books)) dayBooks[path] = totalsOf(t);
    days[date] = summed(dayBooks);
  }
  return days;
}

/** A rollup as read, or null when it is not one. Each day's totals are worked out again from its books. */
export function parseRollup(raw: unknown): Rollup | null {
  if (!isObject(raw) || typeof raw.deviceId !== 'string') return null;
  return {
    version: num(raw.version) || 1,
    deviceId: raw.deviceId,
    deviceName: typeof raw.deviceName === 'string' ? raw.deviceName : '',
    built: num(raw.built),
    days: parseRollupDays(raw.days),
    books: parseRollupBooks(raw.books),
  };
}

const pickTime = (t: DayTotals) => ({ readSec: t.readSec, listenSec: t.listenSec, words: t.words });
const isEmpty = (t: DayTotals) => t.readSec + t.listenSec + t.words + t.chapters === 0;

/** A day from its books: the totals are always their sums, so nothing is kept twice. */
function summed(books: Record<string, DayTotals>): RollupDay {
  const day: RollupDay = { readSec: 0, listenSec: 0, words: 0, chapters: 0, books };
  for (const t of Object.values(books)) {
    day.readSec += t.readSec;
    day.listenSec += t.listenSec;
    day.words += t.words;
    day.chapters += t.chapters;
  }
  return day;
}

/** The rollup with nothing from one book. */
export function withoutBook(rollup: Rollup, path: string): Rollup {
  const days: Record<string, RollupDay> = {};
  for (const [date, day] of Object.entries(rollup.days)) {
    if (!(path in day.books)) {
      days[date] = day;
      continue;
    }
    const { [path]: _gone, ...rest } = day.books;
    if (Object.keys(rest).length) days[date] = summed(rest);
  }
  const { [path]: _book, ...books } = rollup.books;
  return { ...rollup, days, books };
}

/**
 * Whether a book with no time on this device keeps an entry in its rollup: while it has a date finished, which counts
 * toward the books goals, or a finish-by date, which the reading history view lists before any reading.
 */
export const keepsEntry = (orbis: RollupOrbis | undefined): boolean => !!(orbis?.finished?.length || orbis?.finishBy);

/**
 * The rollup with one book's entry worked out again from its history file: what was there for the book goes, and
 * every day of the file goes in, less the sessions the reader removed (`orbis.removed`). A per-book file always wins.
 * A book with no file here, or nothing left in it, keeps an entry only while `keepsEntry` says so. **A day with only a
 * chapter marked as read isn't a day the book was read**, so it leaves `lastRead` as it was.
 */
export function withBook(
  rollup: Rollup,
  path: string,
  title: string,
  file: HistoryFile | null,
  orbis?: RollupOrbis
): Rollup {
  const out = withoutBook(rollup, path);
  if (!file && !keepsEntry(orbis)) return out;
  const removed = new Set(orbis?.removed ?? []);
  const book: RollupBook = { title, readSec: 0, listenSec: 0, words: 0, lastRead: '' };
  if (orbis) book.orbis = orbis;
  const source = file ?? emptyHistoryFile('', '');
  let counted = false;
  for (const date of Object.keys(source.days).sort()) {
    const t = dayTotals(source, date, removed);
    if (isEmpty(t)) continue;
    book.readSec += t.readSec;
    book.listenSec += t.listenSec;
    book.words += t.words;
    counted = true;
    if (t.readSec + t.listenSec + t.words > 0) book.lastRead = date;
    out.days[date] = summed({ ...(out.days[date]?.books ?? {}), [path]: t });
  }
  if (counted || keepsEntry(orbis)) out.books[path] = book;
  return out;
}

/** The rollup after a book was renamed or moved: its days and its entry under the new path. */
export function withBookRenamed(rollup: Rollup, oldPath: string, newPath: string): Rollup {
  if (!(oldPath in rollup.books) || oldPath === newPath) return rollup;
  const days: Record<string, RollupDay> = {};
  for (const [date, day] of Object.entries(rollup.days)) {
    if (!(oldPath in day.books)) {
      days[date] = day;
      continue;
    }
    const { [oldPath]: moved, ...rest } = day.books;
    days[date] = summed({ ...rest, [newPath]: moved });
  }
  const { [oldPath]: book, ...books } = rollup.books;
  return { ...rollup, days, books: { ...books, [newPath]: book } };
}

// ── Goals ────────────────────────────────────────────────────────────────────

/** The weekdays rest days are named by. */
export type Weekday = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday';
export const WEEKDAYS: readonly Weekday[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

/**
 * Every goal and the rules streaks and goals are judged by, from a date until the next entry. 0 means no goal. At most
 * one chapters goal and one books goal are set, which the settings page keeps so; the shape is one number per period,
 * so a goal's path names its streak and its notice. See docs/design/reading-streaks-and-goals.md, Phase 13.
 */
export interface GoalEntry {
  from: string;
  minutes: { day: number; week: number; month: number };
  chapters: { day: number; week: number; month: number };
  books: { week: number; month: number; year: number };
  /** The days read a week that keep the weekly streak. 0 is no weekly streak. */
  weekStreakDays: number;
  restDays: Weekday[];
  /** Whether listening counts toward the time goals and a day read. Chapters and books count it always. */
  countListening: boolean;
}

/** A goal's place in an entry, such as `minutes.day`. */
export type GoalPath =
  | `minutes.${'day' | 'week' | 'month'}`
  | `chapters.${'day' | 'week' | 'month'}`
  | `books.${'week' | 'month' | 'year'}`;

/** The kinds of goal there is one of at a time, each with its periods from the shortest. */
export const ONE_AT_A_TIME = {
  chapters: ['day', 'week', 'month'],
  books: ['week', 'month', 'year'],
} as const;
export type OneGoalKind = keyof typeof ONE_AT_A_TIME;

/** The weekly streak's days when nothing is set. */
const WEEK_STREAK_DEFAULT = 5;

/** An entry with no goals, and the default rules. */
function noGoals(from: string): GoalEntry {
  return {
    from,
    minutes: { day: 0, week: 0, month: 0 },
    chapters: { day: 0, week: 0, month: 0 },
    books: { week: 0, month: 0, year: 0 },
    weekStreakDays: WEEK_STREAK_DEFAULT,
    restDays: [],
    countListening: false,
  };
}

/** A goal's value as stored: a whole number, 0 or more. */
const goalValue = (value: unknown): number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value) : 0;

/**
 * An entry as read: every goal it lacks is 0, and anything of the wrong kind is 0 too. A missing weekly streak is the
 * default and a missing listening switch is off, so an entry from before phase 13 reads as the defaults; its goals
 * that are gone, such as minutes a year and listening, are left behind.
 */
function settleEntry(raw: Record<string, unknown>, from: string): GoalEntry {
  const entry = noGoals(from);
  const groups = ['minutes', 'chapters', 'books'] as const;
  for (const group of groups) {
    const value = raw[group];
    const held = isObject(value) ? value : {};
    const target = entry[group] as Record<string, number>;
    for (const key of Object.keys(target)) target[key] = goalValue(held[key]);
  }
  const days = raw.weekStreakDays;
  if (typeof days === 'number' && Number.isInteger(days) && days >= 0 && days <= 7) entry.weekStreakDays = days;
  entry.restDays = Array.isArray(raw.restDays) ? WEEKDAYS.filter((d) => (raw.restDays as unknown[]).includes(d)) : [];
  entry.countListening = raw.countListening === true;
  return entry;
}

/** The goals as stored, in date order, one entry a date, each with every goal. Entries of the wrong shape go. */
export function settleGoals(raw: unknown): GoalEntry[] {
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<string, GoalEntry>();
  for (const item of raw) {
    if (!isObject(item) || typeof item.from !== 'string' || !DATE_KEY.test(item.from)) continue;
    byDate.set(item.from, settleEntry(item, item.from));
  }
  return [...byDate.values()].sort((a, b) => a.from.localeCompare(b.from));
}

/** The goals in force on a date: the last entry from that date or before, or no goals. */
export function entryOn(goals: readonly GoalEntry[], date: string): GoalEntry {
  let found: GoalEntry | null = null;
  for (const g of goals) if (g.from <= date) found = g;
  return found ?? noGoals(date);
}

/** One goal's value on a date. */
export function goalOn(goals: readonly GoalEntry[], date: string, path: GoalPath): number {
  const [group, key] = path.split('.') as [keyof GoalEntry, string];
  return (entryOn(goals, date)[group] as Record<string, number>)[key] ?? 0;
}

/**
 * The goals after one is changed today: a new entry dated today, copied from the one in force, or today's own entry
 * changed. Earlier entries are never touched, so a past day is still judged by the goal it had.
 */
export function withGoal(goals: readonly GoalEntry[], today: string, path: GoalPath, value: number): GoalEntry[] {
  const [group, key] = path.split('.') as [keyof GoalEntry, string];
  return withEntry(goals, today, (entry) => {
    (entry[group] as Record<string, number>)[key] = goalValue(value);
  });
}

/**
 * The goals after today's entry is changed by `change`, as `withGoal` does for one goal: rest days, say, or the
 * weekly streak. Earlier entries are never touched.
 */
export function withEntry(goals: readonly GoalEntry[], today: string, change: (entry: GoalEntry) => void): GoalEntry[] {
  const current = structuredClone(entryOn(goals, today));
  change(current);
  current.from = today;
  const rest = goals.filter((g) => g.from !== today);
  const next = [...rest, current].sort((a, b) => a.from.localeCompare(b.from));
  // An entry that says the same as the one before it adds nothing.
  return next.filter(
    (g, i) => i === 0 || JSON.stringify({ ...g, from: '' }) !== JSON.stringify({ ...next[i - 1], from: '' })
  );
}

/**
 * The chapters or books goal in force on a date: its period and number. **More than one set**, which only an entry
 * from before phase 13 can have, gives the shortest period set. None set gives the shortest period and 0.
 */
export function oneGoalOn(
  goals: readonly GoalEntry[],
  date: string,
  kind: OneGoalKind
): { period: (typeof ONE_AT_A_TIME)[OneGoalKind][number]; goal: number } {
  const held = entryOn(goals, date)[kind] as Record<string, number>;
  const periods = ONE_AT_A_TIME[kind];
  const period = periods.find((p) => (held[p] ?? 0) > 0) ?? periods[0];
  return { period, goal: held[period] ?? 0 };
}

/** The goals after the chapters or books goal is set today: its number in the period chosen, and 0 in the others. */
export function withOneGoal(
  goals: readonly GoalEntry[],
  today: string,
  kind: OneGoalKind,
  period: string,
  value: number
): GoalEntry[] {
  return withEntry(goals, today, (entry) => {
    const held = entry[kind] as Record<string, number>;
    for (const p of ONE_AT_A_TIME[kind]) held[p] = p === period ? goalValue(value) : 0;
  });
}

/** The minutes a day offered on the settings page. 0 is no goal. */
export const DAILY_MINUTE_CHOICES = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120] as const;

// ── Totals, streaks and notices ──────────────────────────────────────────────

/** The date some days after or before another. A day at a time by the calendar, so a clock change is no matter. */
export function shiftDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number);
  return localDate(new Date(y, m - 1, d + days).getTime());
}

/** One day across every device: its reading and listening, in seconds, its words, chapters read and books finished. */
export interface DaySum {
  readSec: number;
  listenSec: number;
  /** Words in the locations counted that day. Missing is none. */
  words?: number;
  /** Chapters read that day. Missing is none. */
  chapters?: number;
  /** Books finished that day. Missing is none. */
  books?: number;
}

/** Every device's days added up, by date. */
export function daysAcross(rollups: readonly Rollup[]): Map<string, DaySum> {
  const out = new Map<string, DaySum>();
  for (const rollup of rollups) {
    for (const [date, day] of Object.entries(rollup.days)) {
      const held = out.get(date) ?? { readSec: 0, listenSec: 0 };
      const sum: DaySum = { readSec: held.readSec + day.readSec, listenSec: held.listenSec + day.listenSec };
      const words = (held.words ?? 0) + day.words;
      if (words) sum.words = words;
      const chapters = (held.chapters ?? 0) + day.chapters;
      if (chapters) sum.chapters = chapters;
      out.set(date, sum);
    }
  }
  return out;
}

/** One book across every device. */
export interface BookSum {
  path: string;
  title: string;
  readSec: number;
  listenSec: number;
  lastRead: string;
  /** The finish-by goal and the dates finished, from the copy of the book's `.orbis` most recently made. */
  finishBy?: string;
  finishReached?: string;
  finished?: string[];
}

/**
 * Every book across every device, the most recently read first. The title is the one its latest reading gave, and the
 * finish-by goal the one from the newest copy of its `.orbis`.
 */
export function booksAcross(rollups: readonly Rollup[]): BookSum[] {
  const out = new Map<string, HeldBook>();
  for (const rollup of rollups) {
    for (const [path, book] of Object.entries(rollup.books)) out.set(path, addedBook(out.get(path), path, book));
  }
  return [...out.values()]
    .map(({ copiedAt: _copiedAt, ...sum }) => sum)
    .sort((a, b) => b.lastRead.localeCompare(a.lastRead) || b.readSec + b.listenSec - (a.readSec + a.listenSec));
}

type HeldBook = BookSum & { copiedAt: number };

/** One device's entry for a book added to what the others gave: the times summed, the latest reading's title. */
function addedBook(held: HeldBook | undefined, path: string, book: RollupBook): HeldBook {
  if (!held) {
    const { title, readSec, listenSec, lastRead } = book;
    return { path, title, readSec, listenSec, lastRead, copiedAt: -1, ...copied(book) };
  }
  const newer = book.lastRead > held.lastRead;
  return {
    ...held,
    title: (newer && book.title) || held.title || book.title,
    readSec: held.readSec + book.readSec,
    listenSec: held.listenSec + book.listenSec,
    lastRead: newer ? book.lastRead : held.lastRead,
    ...(book.orbis && book.orbis.mtime >= held.copiedAt ? copied(book) : {}),
  };
}

/** The book's finish-by goal from its copy of the `.orbis`, with the mtime it was copied at, so the newest wins. */
function copied(book: RollupBook): Partial<HeldBook> {
  const copy = book.orbis;
  return copy
    ? { finishBy: copy.finishBy, finishReached: copy.finishReached, finished: copy.finished, copiedAt: copy.mtime }
    : {};
}
