// Reading history across every book and device: the rollups added up, kept current as they change, the books
// finished, the rest days marked, and each goal's notice.
//
// One per plugin. It reads each device's rollup once, then again only when one changes in the vault, and adds the open
// books' time not yet written, so Today never waits for a write. The progress indicator's Today mode and the reading
// history view read it. See docs/design/reading-streaks-and-goals.md, What's worked out.

import { type App, moment, Notice, type TAbstractFile, TFile } from 'obsidian';
import { deviceSetting } from './device-settings';
import { getOrCreateDeviceId, readDeviceValue, writeDeviceValue } from './device-store';
import { type HistoryOrbis, sameHistoryOrbis } from './finish-by';
import { FinishStates } from './finish-by-book';
import { finishedPatch, unfinishedPatch, withFinished } from './finished-books';
import { bookTimesIn, historyTotals, MILESTONE_KINDS, type MilestoneKind, milestoneReached } from './history-bests';
import { formatDuration, GOAL_NOTICE_MS } from './history-format';
import {
  firstDayOf,
  GOAL_PATHS,
  goalDays,
  goalNoticeDue,
  goalShape,
  periodStart,
  periodTotal,
} from './history-periods';
import {
  changeOwnRestDays,
  isRestDaysPath,
  isRollupPath,
  readRestFiles,
  readRollups,
  refreshBookInRollup,
  saveHistorySessions,
} from './history-store';
import { t } from './i18n';
import { multiDeviceEnabled, onMultiDeviceChange } from './multi-device';
import { changeHistoryOrbis, progressFilePathFor, readHistoryOrbis } from './progress';
import {
  type BookSum,
  booksAcross,
  type DaySum,
  daysAcross,
  entryOn,
  type GoalEntry,
  type GoalPath,
  goalOn,
  localDate,
  markSession,
  type Rollup,
  sessionKey,
  settleCutoff,
} from './reading-history';
import { mergeRestDays, type RestFile } from './rest-days';
import { bookPathForOrbisFile } from './sidecar-names';

/** What the hub needs from the plugin. */
interface HistoryHubHost {
  app: App;
  settings: {
    historyEnabled?: boolean;
    historyGoals: GoalEntry[];
    historyGoalNotices?: boolean;
    historyWeekStart?: string;
    syncFolder?: string;
  };
  /** Seconds counted on a date in the open books that this device's rollup doesn't have yet. */
  pendingSec(date: string): number;
  /** Listen for a vault event for the plugin's life. */
  onVault(name: 'create' | 'modify' | 'delete' | 'rename', fn: (file: TAbstractFile, oldPath?: string) => void): void;
}

/** Today against the daily goal. The seconds count listening only while the reader counts it. */
export interface TodayTotal {
  sec: number;
  /** The daily goal in minutes, 0 for none. */
  goalMin: number;
  /**
   * What the total covers: today, or for the indicator with no daily goal, this week against a weekly goal or this
   * month against a monthly one. Today when absent.
   */
  period?: 'day' | 'week' | 'month';
}

/**
 * Where this device keeps the period it last showed a goal's notice for. Per device, so a second device doesn't show
 * it again. The daily goal keeps the key it had before the other goals.
 */
const noticedKey = (path: GoalPath): string =>
  path === 'minutes.day' ? 'orbis-history-noticed-day' : `orbis-history-noticed.${path}`;

/** Where this device keeps the highest milestone of a kind that it has shown, or found reached without a notice. */
const milestoneKey = (kind: MilestoneKind): string => `orbis-history-milestone.${kind}`;

/** How long a burst of vault events waits before the rollups are read again. */
const RELOAD_WAIT_MS = 500;

/** How long a book's `.orbis` waits after a change before its goal is read again: a burst of saves reads it once. */
const ORBIS_WAIT_MS = 1_000;

/** A chapter marked as read: its `href`, the date it's for and its entry's key, which takes it off. */
export interface MarkedChapter {
  href: string;
  date: string;
  key: string;
}

/** Told of chapters being marked in a book. `saved` settles once they're in its history. */
type MarkedListener = (bookPath: string, marks: readonly MarkedChapter[], saved: Promise<boolean>) => void;

export class HistoryHub {
  private rollups = new Map<string, Rollup>();
  /** The rest days marked across every device, from the files of marked rest days read. */
  private marked: ReadonlySet<string> = new Set();
  private restFiles: RestFile[] = [];
  /** How many rest-day changes this device has made, so a read begun before one doesn't put the old days back. */
  private restChanges = 0;
  private loaded = false;
  private reloadTimer: number | null = null;
  private readonly listeners = new Set<() => void>();
  private readonly markedListeners = new Set<MarkedListener>();
  /** Each book's finish-by goal and removed sessions, as last read from its `.orbis`, for the books asked about. */
  private goals = new Map<string, HistoryOrbis>();
  private orbisTimers = new Map<string, number>();
  private stopMultiDevice: (() => void) | null = null;
  /** The notices this device's counting earned while the window was hidden, by where each is kept once shown. */
  private readonly owed = new Set<string>();
  /** Each finish-by goal worked out for the reading history view, in the background. */
  readonly finish: FinishStates;

  constructor(private readonly host: HistoryHubHost) {
    this.finish = new FinishStates(host.app, () => this.emit());
  }

  /**
   * Watch the vault for rollups and files of marked rest days changing, synced in from another device or written here,
   * and for a book's `.orbis` changing, which may set a goal or remove a session. Read them again when this device
   * starts or stops using the vault with others.
   */
  start(): void {
    const shared = (path: string) => isRollupPath(path) || isRestDaysPath(path);
    const changed = (file: TAbstractFile, oldPath?: string) => {
      if (shared(file.path) || (oldPath && shared(oldPath))) this.reloadSoon();
      else if (file.path.endsWith('.orbis')) this.orbisChangedSoon(file.path);
    };
    for (const name of ['create', 'modify', 'delete', 'rename'] as const) this.host.onVault(name, changed);
    // The other devices' rollups count only while this device uses the vault with them.
    this.stopMultiDevice = onMultiDeviceChange(() => this.reloadSoon());
  }

  /** A book's goal and removed sessions as last read, or empty until `loadGoal` has read them. */
  goalOf(bookPath: string): HistoryOrbis {
    return this.goals.get(bookPath) ?? {};
  }

  /** Read a book's goal and removed sessions from its `.orbis`, and keep them current from then on. */
  async loadGoal(bookPath: string): Promise<HistoryOrbis> {
    const read = await readHistoryOrbis(this.host.app, bookPath).catch(() => null);
    if (!read) return this.goalOf(bookPath);
    const held = this.goals.get(bookPath);
    this.goals.set(bookPath, read);
    if (!held || !sameHistoryOrbis(held, read)) this.emit();
    return read;
  }

  /**
   * Change a book's goal fields in its `.orbis`, then put its entry in this device's rollup again. A book with a date
   * finished or a finish-by date goes in even when this device has no time on it, so it counts toward the books goals
   * and shows in the reading history view's **Finish by** section.
   */
  async saveGoal(bookFile: TFile, patch: Record<string, unknown>): Promise<void> {
    await this.changeGoal(bookFile, () => patch);
  }

  /**
   * Change a book's goal fields as they stand in its `.orbis`, read and written as one step so that a change close
   * behind it keeps this one, then put its entry in this device's rollup again. `change` gives the patch, or null for
   * no change. Returns whether it changed.
   */
  private async changeGoal(
    bookFile: TFile,
    change: (held: HistoryOrbis) => Record<string, unknown> | null
  ): Promise<boolean> {
    if (!(await changeHistoryOrbis(this.host.app, bookFile, change))) return false;
    await this.loadGoal(bookFile.path);
    const rollup = await refreshBookInRollup(this.host.app, bookFile.path, this.place(), true).catch(() => null);
    if (rollup) this.written(rollup);
    return true;
  }

  /**
   * Mark a book finished on a date, which also reaches a finish-by goal not yet reached. Returns false when it was
   * marked finished on that date already.
   */
  markFinished(bookFile: TFile, date: string): Promise<boolean> {
    return this.changeGoal(bookFile, (held) => finishedPatch(held, date));
  }

  /** Take a date out of the dates a book was finished. */
  async unmarkFinished(bookFile: TFile, date: string): Promise<void> {
    await this.changeGoal(bookFile, (held) => unfinishedPatch(held, date));
  }

  /**
   * Remove a session from the book's history on every device: its key goes in the book's `.orbis`, and each device
   * leaves it out of its rollup. No history file is changed.
   */
  async removeSession(bookFile: TFile, key: string): Promise<void> {
    await this.changeGoal(bookFile, (held) => {
      const removed = held.historyRemoved ?? [];
      return removed.includes(key) ? null : { historyRemoved: [...removed, key] };
    });
  }

  /**
   * Mark chapters of a book as read on a date, whether or not it's open. **Each is an entry of its own in this device's
   * history of the book**, a millisecond apart, since an entry is known by its start. Listeners are told before the
   * write, so an open book can't count one of them by itself meanwhile. Returns whether they were saved.
   */
  async markChapters(bookFile: TFile, title: string, hrefs: readonly string[], date: string): Promise<boolean> {
    if (!hrefs.length) return false;
    const device = getOrCreateDeviceId(this.host.app);
    const cutoff = settleCutoff(deviceSetting('historyIdleCutoffSec'));
    const now = Date.now();
    const added = hrefs.map((href, i) => ({ date, session: markSession(now + i, href, cutoff) }));
    const marks = hrefs.map((href, i) => ({ href, date, key: sessionKey(device, now + i) }));
    const saved = saveHistorySessions(this.host.app, bookFile, title, added, this.place()).then(
      (rollup) => {
        this.written(rollup);
        return rollup !== null;
      },
      () => false
    );
    for (const fn of this.markedListeners) fn(bookFile.path, marks, saved);
    return saved;
  }

  /** Call `fn` whenever chapters are marked in a book. Returns the way to stop. */
  onChaptersMarked(fn: MarkedListener): () => void {
    this.markedListeners.add(fn);
    return () => this.markedListeners.delete(fn);
  }

  /** A book's seconds on a date across every device, reading and listening together, from the rollups. */
  bookSecOn(bookPath: string, date: string): number {
    const { readSec, listenSec } = this.bookDayOn(bookPath, date);
    return readSec + listenSec;
  }

  /** The first day a book was read on any device, from the rollups, or null for none. */
  bookFirstDay(bookPath: string): string | null {
    let first: string | null = null;
    for (const rollup of this.rollups.values()) {
      for (const [date, day] of Object.entries(rollup.days)) {
        const t = day.books[bookPath];
        if (t && t.readSec + t.listenSec > 0 && (first === null || date < first)) first = date;
      }
    }
    return first;
  }

  /** A book's reading and listening on a date across every device, in seconds, from the rollups. */
  bookDayOn(bookPath: string, date: string): { readSec: number; listenSec: number } {
    const out = { readSec: 0, listenSec: 0 };
    for (const rollup of this.rollups.values()) {
      const t = rollup.days[date]?.books[bookPath];
      if (!t) continue;
      out.readSec += t.readSec;
      out.listenSec += t.listenSec;
    }
    return out;
  }

  /** The switch changed: read the rollups, or forget them. */
  setEnabled(on: boolean): void {
    if (on) void this.reload();
    else {
      this.rollups.clear();
      this.goals.clear();
      this.setRestFiles([]);
      this.owed.clear();
      this.loaded = false;
      this.emit();
    }
  }

  /** Call `fn` whenever the totals may have moved. Returns the way to stop. */
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Time was counted in an open book. */
  counted(): void {
    this.checkGoal(true);
    this.emit();
  }

  /** A write here finished, with this device's rollup as it now stands. */
  written(rollup: Rollup | null): void {
    if (rollup) this.rollups.set(rollup.deviceId, rollup);
    this.checkGoal(true);
    this.emit();
  }

  /** The goals changed: the readouts follow, and no notice is shown for a goal set that is met already. */
  goalsChanged(): void {
    this.checkGoal(false);
    this.emit();
  }

  /** Today's seconds across every book and device, as goals count them, with the daily goal. */
  today(now = Date.now()): TodayTotal {
    const date = localDate(now);
    const goals = this.host.settings.historyGoals;
    // Today's day alone, as `goalDays` would count it: the indicator asks often, and needs no other day.
    const day = this.days(now).get(date);
    const listened = day && entryOn(goals, date).countListening ? day.listenSec : 0;
    return {
      sec: day ? day.readSec + listened : 0,
      goalMin: goalOn(goals, date, 'minutes.day'),
    };
  }

  /**
   * What the progress indicator's Today mode shows: today against the daily goal, or with no daily goal, this week
   * against the weekly one, or with neither, this month against the monthly one. The shortest period with a goal,
   * since it is the one a reading session moves most. With no goal at all, today alone, its goal 0.
   */
  indicatorTotal(now = Date.now()): TodayTotal {
    const today = this.today(now);
    if (today.goalMin > 0) return today;
    const date = localDate(now);
    for (const period of ['week', 'month'] as const) {
      const path = period === 'week' ? 'minutes.week' : 'minutes.month';
      const goalMin = goalOn(this.host.settings.historyGoals, date, path);
      if (goalMin > 0) return { sec: periodTotal(this.goalDays(now), path, date, this.firstDay()), goalMin, period };
    }
    return today;
  }

  /** The week's first day, 0 for Sunday: the setting, or the first day for Obsidian's language. */
  firstDay(): number {
    return firstDayOf(this.host.settings.historyWeekStart, this.languageFirstDay());
  }

  /** The first day of the week for Obsidian's language, 0 for Sunday, whatever the setting. */
  languageFirstDay(): number {
    return moment.localeData().firstDayOfWeek();
  }

  /**
   * Every day across every device, with the open books' time not yet written added to today, and the books finished
   * on each day.
   */
  days(now = Date.now()): Map<string, DaySum> {
    const days = withFinished(daysAcross([...this.rollups.values()]), this.books());
    const date = localDate(now);
    const pending = this.host.pendingSec(date);
    if (pending > 0) {
      const held = days.get(date) ?? { readSec: 0, listenSec: 0 };
      days.set(date, { ...held, readSec: held.readSec + pending });
    }
    return days;
  }

  /**
   * The days as goals and streaks count them: listening only on the days the reader counts it. The panel's totals and
   * statistics use `days`.
   */
  goalDays(now = Date.now()): Map<string, DaySum> {
    return goalDays(this.days(now), this.host.settings.historyGoals);
  }

  /** The goals and their rules, every entry with its date. */
  goalEntries(): GoalEntry[] {
    return this.host.settings.historyGoals;
  }

  /** The rest days marked across every device. */
  restDays(): ReadonlySet<string> {
    return this.marked;
  }

  /**
   * Mark or unmark dates as rest days, in this device's file. The newest change for a date wins across devices, so
   * this one does until another device changes the same date.
   */
  async markRestDays(dates: readonly string[], rest: boolean): Promise<void> {
    if (!dates.length) return;
    this.restChanges++;
    const file = await changeOwnRestDays(this.host.app, this.place(), dates, rest, Date.now());
    this.setRestFiles([...this.restFiles.filter((f) => f.deviceId !== file.deviceId), file]);
    this.emit();
  }

  /** Every book across every device, the most recently read first. */
  books(): BookSum[] {
    return booksAcross([...this.rollups.values()]);
  }

  /** The book read most in a year across every device, with its title and seconds, or null for none. */
  mostReadIn(year: string): { path: string; title: string; sec: number } | null {
    const top = bookTimesIn([...this.rollups.values()], year)[0];
    if (!top) return null;
    const title = this.books().find((b) => b.path === top.path)?.title;
    return { ...top, title: title || top.path };
  }

  /** Whether the rollups have been read since the switch went on. */
  get ready(): boolean {
    return this.loaded;
  }

  dispose(): void {
    if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
    for (const timer of this.orbisTimers.values()) window.clearTimeout(timer);
    this.stopMultiDevice?.();
    this.listeners.clear();
    this.markedListeners.clear();
  }

  private place(): { syncFolder: string } {
    return { syncFolder: this.host.settings.syncFolder ?? '' };
  }

  /**
   * A book's `.orbis` changed. Its goal is read again if it was asked for, and its entry in this device's rollup is
   * put in again if the goal or the removed sessions changed. The rollup's own write brings the totals along.
   */
  private orbisChangedSoon(orbisPath: string): void {
    const bookPath = bookPathForOrbisFile(orbisPath);
    if (!bookPath || !this.host.settings.historyEnabled) return;
    const held = this.orbisTimers.get(bookPath);
    if (held !== undefined) window.clearTimeout(held);
    this.orbisTimers.set(
      bookPath,
      window.setTimeout(() => {
        this.orbisTimers.delete(bookPath);
        if (this.goals.has(bookPath)) void this.loadGoal(bookPath);
        this.finish.forget(bookPath);
        const known = [...this.rollups.values()].some((r) => bookPath in r.books);
        if (known) void refreshBookInRollup(this.host.app, bookPath, this.place()).catch(() => null);
      }, ORBIS_WAIT_MS)
    );
  }

  private reloadSoon(): void {
    if (!this.host.settings.historyEnabled) return;
    if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => {
      this.reloadTimer = null;
      void this.reload();
    }, RELOAD_WAIT_MS);
  }

  /**
   * Read every rollup this device adds up, and every file of marked rest days: its own, and the others' while
   * multi-device use is on.
   */
  private async reload(): Promise<void> {
    const others = multiDeviceEnabled();
    const changes = this.restChanges;
    const read = await readRollups(this.host.app, others).catch(() => null);
    const rest = await readRestFiles(this.host.app, others, this.place()).catch(() => null);
    if (!read || !this.host.settings.historyEnabled) return;
    this.rollups = new Map(read.map((r) => [r.deviceId, r]));
    // A change made while reading is newer than what was read. Its own write brings a read of its own.
    if (rest && changes === this.restChanges) this.setRestFiles(rest);
    if (!this.loaded) void this.refreshCopies();
    this.loaded = true;
    // Silent: a goal met by another device's reading, or before this device last looked, is not this device's news.
    this.checkGoal(false);
    this.emit();
  }

  /**
   * Once a session, put in again each book in this device's rollup whose `.orbis` changed since its copy was made: a
   * session removed on another device while Obsidian was closed, say. A copy that still says the same is not written.
   */
  private async refreshCopies(): Promise<void> {
    const app = this.host.app;
    const own = this.rollups.get(getOrCreateDeviceId(app));
    for (const [bookPath, book] of Object.entries(own?.books ?? {})) {
      const orbis = app.vault.getAbstractFileByPath(progressFilePathFor(bookPath));
      if (!(orbis instanceof TFile) || orbis.stat.mtime <= (book.orbis?.mtime ?? 0)) continue;
      await refreshBookInRollup(app, bookPath, this.place()).catch(() => null);
    }
  }

  /**
   * Show each goal's notice once a period, on the device whose counting met it. `own` says whether this device's
   * counting moved the totals. A goal found met any other way is marked as noticed without a notice.
   *
   * **With the window hidden, a notice earned is owed** until a check finds it visible, since it would come and go
   * unseen. It can't only wait to be found again: this device's own write has the totals read again, and that check,
   * which isn't its counting, would mark the goal without a notice.
   */
  private checkGoal(own: boolean): void {
    if (!this.host.settings.historyEnabled) return;
    const now = Date.now();
    const date = localDate(now);
    const days = this.goalDays(now);
    const firstDay = this.firstDay();
    const goals = this.host.settings.historyGoals;
    for (const path of GOAL_PATHS) {
      const key = noticedKey(path);
      if (!goalNoticeDue(days, goals, path, date, firstDay, readDeviceValue(key))) {
        this.owed.delete(key);
        continue;
      }
      const text = () => goalMetText(path, periodTotal(days, path, date, firstDay), date);
      this.notice(key, periodStart(date, goalShape(path).period, firstDay), own, text);
    }
    this.checkMilestones(own, this.days(now));
  }

  /**
   * Show each milestone once, by the same rule as a goal's notice: only on the device whose counting reached it, and
   * marked without a notice when it was reached any other way. Several reached at once show the highest.
   */
  private checkMilestones(own: boolean, days: ReadonlyMap<string, DaySum>): void {
    const totals = historyTotals(days);
    for (const kind of MILESTONE_KINDS) {
      const reached = milestoneReached(kind, totals);
      if (reached <= Number(readDeviceValue(milestoneKey(kind)) ?? 0)) {
        this.owed.delete(milestoneKey(kind));
        continue;
      }
      this.notice(milestoneKey(kind), String(reached), own, () => milestoneText(kind, reached));
    }
  }

  /**
   * A notice is due. Mark it as shown, with `value` under `key`, and show it if this device's counting earned it, now
   * or while the window was hidden. Still hidden, it's owed and nothing is marked.
   */
  private notice(key: string, value: string, own: boolean, text: () => string): void {
    const earned = own || this.owed.has(key);
    if (earned && activeDocument.visibilityState === 'hidden') {
      this.owed.add(key);
      return;
    }
    this.owed.delete(key);
    writeDeviceValue(key, value);
    if (earned && this.loaded && this.host.settings.historyGoalNotices !== false) new Notice(text(), GOAL_NOTICE_MS);
  }

  private setRestFiles(files: RestFile[]): void {
    this.restFiles = files;
    this.marked = mergeRestDays(files);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}

/** What a milestone's notice says. */
function milestoneText(kind: MilestoneKind, n: number): string {
  if (kind === 'hours') return t('history.milestone_hours', { n: n.toLocaleString() });
  if (kind === 'books') return t('history.milestone_books', { n: n.toLocaleString() });
  return n >= 1_000_000
    ? t('history.milestone_million_words', { n: (n / 1_000_000).toLocaleString() })
    : t('history.milestone_words', { n: n.toLocaleString() });
}

/** What a goal's notice says: which goal, and the period's total. */
function goalMetText(path: GoalPath, total: number, date: string): string {
  const time = formatDuration(total);
  const n = String(total);
  switch (path) {
    case 'minutes.day':
      return t('history.goal_met_day', { n: String(Math.floor(total / 60)) });
    case 'minutes.week':
      return t('history.goal_met_week', { time });
    case 'minutes.month':
      return t('history.goal_met_month', { time });
    case 'chapters.day':
      return t('history.chapters_met_day', { n });
    case 'chapters.week':
      return t('history.chapters_met_week', { n });
    case 'chapters.month':
      return t('history.chapters_met_month', { n });
    case 'books.week':
      return t('history.books_met_week', { n });
    case 'books.month':
      return t('history.books_met_month', { n });
    default:
      return t('history.books_met_year', { n, year: date.slice(0, 4) });
  }
}
