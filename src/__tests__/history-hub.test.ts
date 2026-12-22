import type { App, TAbstractFile, TFile } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HistoryHub } from '../history-hub';
import { emptyRollup, type GoalEntry, type HistorySession, localDate, type Rollup } from '../reading-history';

const held = vi.hoisted(() => ({
  device: new Map<string, string>(),
  notices: [] as string[],
  rollups: [] as unknown[],
  saved: [] as { date: string; session: HistorySession }[],
}));

vi.mock('obsidian', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  moment: { localeData: () => ({ firstDayOfWeek: () => 0 }) },
  Notice: class {
    constructor(message: string) {
      held.notices.push(message);
    }
  },
}));
vi.mock('../device-store', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  readDeviceValue: (key: string) => held.device.get(key) ?? null,
  writeDeviceValue: (key: string, value: string) => held.device.set(key, value),
  getOrCreateDeviceId: () => 'mac',
}));
vi.mock('../history-store', async (original) => ({
  ...(await original<Record<string, unknown>>()),
  readRollups: () => Promise.resolve(held.rollups),
  saveHistorySessions: (_app: unknown, _file: unknown, _title: string, added: typeof held.saved) => {
    held.saved.push(...added);
    return Promise.resolve(held.rollups[0]);
  },
}));

const GOAL: GoalEntry = {
  from: '2020-01-01',
  minutes: { day: 10, week: 0, month: 0 },
  chapters: { day: 0, week: 0, month: 0 },
  books: { week: 0, month: 0, year: 0 },
  weekStreakDays: 5,
  restDays: [],
  countListening: false,
};

/** This device's rollup with `sec` read today. */
function read(sec: number): Rollup {
  const rollup = emptyRollup('mac', 'Mac');
  const total = { readSec: sec, listenSec: 0, words: 0, chapters: 0 };
  rollup.days[localDate(Date.now())] = { ...total, books: { 'a.epub': total } };
  return rollup;
}

describe('a notice for a goal or a milestone', () => {
  let visibility = 'visible';
  let hub: HistoryHub;
  let changed: (file: TAbstractFile) => void = () => {};

  /** This device's rollup is written with `sec` read today, and the vault says so, which has it read again. */
  const write = async (sec: number) => {
    held.rollups = [read(sec)];
    hub.written(read(sec));
    changed({ path: '!orbis-data/sync/orbis-history.mac.json' } as TAbstractFile);
    await vi.advanceTimersByTimeAsync(1000);
  };

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    visibility = 'visible';
    held.device.clear();
    held.notices.length = 0;
    vi.stubGlobal('activeDocument', {
      get visibilityState() {
        return visibility;
      },
    });
    hub = new HistoryHub({
      app: { vault: { getAbstractFileByPath: () => null }, loadLocalStorage: () => null } as unknown as App,
      settings: { historyEnabled: true, historyGoals: [GOAL] },
      pendingSec: () => 0,
      onVault: (_name, fn) => {
        changed = fn;
      },
    });
    hub.start();
    held.rollups = [read(60)];
    hub.setEnabled(true);
    await vi.advanceTimersByTimeAsync(10);
    expect(hub.ready).toBe(true);
  });

  afterEach(() => {
    hub.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows once when the goal is met', async () => {
    await write(700);
    await write(760);
    expect(held.notices).toHaveLength(1);
  });

  it('waits for the window to show, through the totals being read again, then shows once', async () => {
    visibility = 'hidden';
    await write(11 * 3600); // the daily goal, and the 10 hours milestone
    expect(held.notices).toHaveLength(0);
    visibility = 'visible';
    hub.counted();
    hub.counted();
    expect(held.notices).toHaveLength(2);
  });

  it("doesn't show for a goal met by another device's reading while the window was hidden", async () => {
    visibility = 'hidden';
    held.rollups = [read(60), { ...read(700), deviceId: 'phone' }];
    changed({ path: '!orbis-data/sync/orbis-history.phone.json' } as TAbstractFile);
    await vi.advanceTimersByTimeAsync(1000);
    visibility = 'visible';
    hub.counted();
    expect(held.notices).toHaveLength(0);
  });

  it('marks chapters for a date, each with a key of its own, and tells listeners before they are saved', async () => {
    held.saved.length = 0;
    const told: { path: string; keys: string[]; saved: number }[] = [];
    hub.onChaptersMarked((path, marks) => {
      told.push({ path, keys: marks.map((m) => m.key), saved: held.saved.length });
    });
    const book = { path: 'a.epub' } as TFile;
    expect(await hub.markChapters(book, 'A', ['c1', 'c2'], '2026-06-01')).toBe(true);
    expect(held.saved.map((s) => [s.date, s.session.chapters, s.session.marked])).toEqual([
      ['2026-06-01', ['c1'], true],
      ['2026-06-01', ['c2'], true],
    ]);
    expect(told[0]?.path).toBe('a.epub');
    expect(told[0]?.keys).toEqual(held.saved.map((s) => `mac@${s.session.start}`));
    expect(new Set(told[0]?.keys).size).toBe(2);
    expect(await hub.markChapters(book, 'A', [], '2026-06-01')).toBe(false);
  });
});
