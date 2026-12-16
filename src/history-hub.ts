// Reading history across every book and device: the rollups added up, kept current as they change, and the daily
// goal's notice.
//
// One per plugin. It reads each device's rollup once, then again only when one changes in the vault, and adds the open
// books' time not yet written, so Today never waits for a write. The progress indicator's Today mode and the reading
// history view read it. See docs/design/reading-history.md, What's worked out.

import { type App, Notice, type TAbstractFile } from 'obsidian';
import { readDeviceValue, writeDeviceValue } from './device-store';
import { isRollupPath, readRollups } from './history-store';
import { t } from './i18n';
import { multiDeviceEnabled } from './multi-device';
import {
  type BookSum,
  booksAcross,
  type DaySum,
  dailyNoticeDue,
  daysAcross,
  type GoalEntry,
  goalOn,
  localDate,
  type Rollup,
} from './reading-history';

/** What the hub needs from the plugin. */
interface HistoryHubHost {
  app: App;
  settings: { historyEnabled?: boolean; historyGoals: GoalEntry[]; historyGoalNotices?: boolean };
  /** Seconds counted on a date in the open books that this device's rollup doesn't have yet. */
  pendingSec(date: string): number;
  /** Listen for a vault event for the plugin's life. */
  onVault(name: 'create' | 'modify' | 'delete' | 'rename', fn: (file: TAbstractFile, oldPath?: string) => void): void;
}

/** Today against the daily goal. */
export interface TodayTotal {
  sec: number;
  /** The daily goal in minutes, 0 for none. */
  goalMin: number;
}

/** The date this device last showed the daily goal's notice. Per device, so a second device doesn't show it again. */
const NOTICED_KEY = 'orbis-history-noticed-day';

/** How long a burst of vault events waits before the rollups are read again. */
const RELOAD_WAIT_MS = 500;

export class HistoryHub {
  private rollups = new Map<string, Rollup>();
  private loaded = false;
  private reloadTimer: number | null = null;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly host: HistoryHubHost) {}

  /** Watch the vault for rollups changing, synced in from another device or written here. */
  start(): void {
    const changed = (file: TAbstractFile, oldPath?: string) => {
      if (isRollupPath(file.path) || (oldPath && isRollupPath(oldPath))) this.reloadSoon();
    };
    for (const name of ['create', 'modify', 'delete', 'rename'] as const) this.host.onVault(name, changed);
  }

  /** The switch changed: read the rollups, or forget them. */
  setEnabled(on: boolean): void {
    if (on) void this.reload();
    else {
      this.rollups.clear();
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

  /** Today's seconds across every book and device, with the daily goal. */
  today(now = Date.now()): TodayTotal {
    const date = localDate(now);
    const day = this.days().get(date);
    return {
      sec: day ? day.readSec + day.listenSec : 0,
      goalMin: goalOn(this.host.settings.historyGoals, date, 'minutes.day'),
    };
  }

  /** Every day across every device, with the open books' time not yet written added to today. */
  days(now = Date.now()): Map<string, DaySum> {
    const days = daysAcross([...this.rollups.values()]);
    const date = localDate(now);
    const pending = this.host.pendingSec(date);
    if (pending > 0) {
      const held = days.get(date) ?? { readSec: 0, listenSec: 0 };
      days.set(date, { ...held, readSec: held.readSec + pending });
    }
    return days;
  }

  /** Every book across every device, the most recently read first. */
  books(): BookSum[] {
    return booksAcross([...this.rollups.values()]);
  }

  /** Whether the rollups have been read since the switch went on. */
  get ready(): boolean {
    return this.loaded;
  }

  dispose(): void {
    if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
    this.listeners.clear();
  }

  private reloadSoon(): void {
    if (!this.host.settings.historyEnabled) return;
    if (this.reloadTimer !== null) window.clearTimeout(this.reloadTimer);
    this.reloadTimer = window.setTimeout(() => {
      this.reloadTimer = null;
      void this.reload();
    }, RELOAD_WAIT_MS);
  }

  /** Read every rollup this device adds up: its own, and the others' while multi-device use is on. */
  private async reload(): Promise<void> {
    const read = await readRollups(this.host.app, multiDeviceEnabled()).catch(() => null);
    if (!read || !this.host.settings.historyEnabled) return;
    this.rollups = new Map(read.map((r) => [r.deviceId, r]));
    this.loaded = true;
    // Silent: a goal met by another device's reading, or before this device last looked, is not this device's news.
    this.checkGoal(false);
    this.emit();
  }

  /**
   * Show the daily goal's notice once, on the device whose counting met it. `own` says whether this device's counting
   * moved the total. A goal found met any other way is marked as noticed without a notice.
   */
  private checkGoal(own: boolean): void {
    if (!this.host.settings.historyEnabled) return;
    const now = Date.now();
    const date = localDate(now);
    const { sec, goalMin } = this.today(now);
    if (!dailyNoticeDue(sec, goalMin, readDeviceValue(NOTICED_KEY), date)) return;
    writeDeviceValue(NOTICED_KEY, date);
    if (own && this.loaded && this.host.settings.historyGoalNotices !== false) {
      new Notice(t('history.goal_met_day', { n: String(Math.floor(sec / 60)) }));
    }
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }
}
