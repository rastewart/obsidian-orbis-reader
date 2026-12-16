// Reading history: nothing is written with its switch off, and with it on a page read counts and pages flicked past
// do not. See docs/design/reading-history.md.

import { closeEveryTab, locationIndexReady, openBook } from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/annotation-workhorse.epub';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Turns reading history on or off, as its settings page does. */
async function setHistoryEnabled(on: boolean): Promise<void> {
  const plugin = (
    window as unknown as {
      app: {
        plugins: {
          plugins: Record<
            string,
            { settings: { historyEnabled: boolean }; saveSettings(): Promise<void>; applyHistoryEnabled(): void }
          >;
        };
      };
    }
  ).app.plugins.plugins['orbis-reader'];
  plugin.settings.historyEnabled = on;
  await plugin.saveSettings();
  plugin.applyHistoryEnabled();
}

type Session = { readSec: number; listenSec: number; locs: number[]; cutoffSec: number };
type Found = {
  files: { path: string; days: Record<string, { sessions: Session[] }> }[];
  rollups: { path: string; books: Record<string, { readSec: number; listenSec: number }> }[];
};

/** Every history file of the book and every rollup in the vault, once `wantFiles` history files are there. */
async function historyFound(stem: string, wantFiles: number, timeoutMs: number): Promise<Found> {
  const app = (
    window as unknown as {
      app: {
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            list(p: string): Promise<{ files: string[]; folders: string[] }>;
            read(p: string): Promise<string>;
          };
        };
      };
    }
  ).app;
  const adapter = app.vault.adapter;
  /** Every file under a folder, by the adapter, which sees a file as soon as it is written. */
  const walk = async (folder: string): Promise<string[]> => {
    if (!(await adapter.exists(folder))) return [];
    const listed = await adapter.list(folder);
    const below = await Promise.all(listed.folders.map(walk));
    return [...listed.files, ...below.flat()];
  };
  const started = Date.now();
  for (;;) {
    const all = await walk('');
    const files = all.filter((f) => f.includes(`${stem}.history.`));
    const rollups = all.filter((f) => /(^|\/)orbis-history\.[a-z0-9]+\.json$/.test(f));
    if (files.length >= wantFiles || Date.now() - started > timeoutMs) {
      return {
        files: await Promise.all(files.map(async (path) => ({ path, ...JSON.parse(await adapter.read(path)) }))),
        rollups: await Promise.all(rollups.map(async (path) => ({ path, ...JSON.parse(await adapter.read(path)) }))),
      };
    }
    await new Promise((r) => setTimeout(r, 200));
  }
}

/** Removes the book's history files and every rollup. */
async function clearHistory(stem: string): Promise<void> {
  const adapter = (
    window as unknown as {
      app: {
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            list(p: string): Promise<{ files: string[]; folders: string[] }>;
            remove(p: string): Promise<void>;
          };
        };
      };
    }
  ).app.vault.adapter;
  const walk = async (folder: string): Promise<string[]> => {
    if (!(await adapter.exists(folder))) return [];
    const listed = await adapter.list(folder);
    const below = await Promise.all(listed.folders.map(walk));
    return [...listed.files, ...below.flat()];
  };
  for (const f of await walk('')) {
    if (f.includes(`${stem}.history.`) || /(^|\/)orbis-history\.[a-z0-9]+\.json$/.test(f)) await adapter.remove(f);
  }
}

/** Turns to the next page and answers the location at its top once it has moved. */
async function nextPage(): Promise<number | null> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { foliateView: { renderer: { next(): Promise<void> } }; lastLocation: { current: number } | null }
    | undefined;
  if (!view) throw new Error('no book is open');
  await view.foliateView.renderer.next();
  await new Promise((r) => setTimeout(r, 300));
  return view.lastLocation?.current ?? null;
}

/** The location at the top of the page. */
function topLoc(): number | null {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { lastLocation: { current: number } | null }
    | undefined;
  return view?.lastLocation?.current ?? null;
}

/** Whether the window has focus, which a desktop needs for reading to count. */
function windowFocused(): boolean {
  return document.hasFocus();
}

/** Opens Orbis's Reading history settings page, by its row on Orbis's tab. False if there was no row. */
async function openHistorySettings(): Promise<boolean> {
  const app = (
    window as unknown as {
      app: { setting: { open(): void; openTabById(id: string): void; activeTab?: { containerEl?: HTMLElement } } };
    }
  ).app;
  app.setting.open();
  app.setting.openTabById('orbis-reader');
  await new Promise((r) => setTimeout(r, 500));
  const doc = app.setting.activeTab?.containerEl?.ownerDocument;
  const row = [...(doc?.querySelectorAll<HTMLElement>('.setting-item') ?? [])].find(
    (el) => el.querySelector('.setting-item-name')?.textContent === 'Reading history'
  );
  if (!row) return false;
  row.click();
  await new Promise((r) => setTimeout(r, 300));
  return true;
}

/** Chooses `value` in the dropdown of the settings row named `name`, and answers what the dropdown then shows. */
async function chooseInRow(name: string, value: string): Promise<string | null> {
  const app = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app;
  const doc = app.setting.activeTab?.containerEl?.ownerDocument;
  const row = [...(doc?.querySelectorAll<HTMLElement>('.setting-item') ?? [])].find(
    (el) => el.querySelector('.setting-item-name')?.textContent === name
  );
  const select = row?.querySelector<HTMLSelectElement>('select');
  if (!select) return null;
  select.value = value;
  select.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 300));
  return select.value;
}

/** Today's daily goal from the settings, and this device's idle cut-off. */
function historySettingsNow(): { goals: { from: string; minutes: { day: number } }[]; cutoff: unknown } {
  const app = (
    window as unknown as {
      app: {
        plugins: {
          plugins: Record<string, { settings: { historyGoals: { from: string; minutes: { day: number } }[] } }>;
        };
        loadLocalStorage(key: string): string | null;
      };
    }
  ).app;
  const held = JSON.parse(app.loadLocalStorage('orbis-device-settings') ?? '{}') as { historyIdleCutoffSec?: unknown };
  return { goals: app.plugins.plugins['orbis-reader'].settings.historyGoals, cutoff: held.historyIdleCutoffSec };
}

/** Closes Obsidian's settings. */
function closeSettings(): void {
  (window as unknown as { app: { setting: { close(): void } } }).app.setting.close();
}

/** Puts the goals back as they were. */
async function resetHistoryGoals(): Promise<void> {
  const plugin = (
    window as unknown as {
      app: {
        plugins: { plugins: Record<string, { settings: { historyGoals: unknown[] }; saveSettings(): Promise<void> }> };
      };
    }
  ).app.plugins.plugins['orbis-reader'];
  plugin.settings.historyGoals = [];
  await plugin.saveSettings();
}

const STEM = 'annotation-workhorse.epub';

export const historyTests: E2eTest[] = [
  {
    name: 'reading history turned off writes nothing',
    timeoutMs: 60_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      await page.run(setHistoryEnabled, false);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        for (let i = 0; i < 3; i++) {
          await page.run(nextPage);
          await sleep(2500);
        }
        await page.run(closeEveryTab);
        const found = await page.run(historyFound, STEM, 1, 3000);
        expect(found.files.length === 0, `history files were written while off: ${JSON.stringify(found.files)}`);
        expect(found.rollups.length === 0, `a rollup was written while off: ${JSON.stringify(found.rollups)}`);
      } finally {
        await page.run(closeEveryTab);
      }
    },
  },
  {
    name: 'reading history counts the time and a page read, and not the pages flicked past',
    timeoutMs: 120_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        // A fresh page, read: long enough for any page of this book at 1,000 words a minute.
        const read = await page.run(nextPage);
        await sleep(25_000);
        // Then flicked past, three pages in two seconds, and the book closed at once.
        for (let i = 0; i < 3; i++) await page.run(nextPage);
        const last = await page.run(topLoc);
        await page.run(closeEveryTab);

        const found = await page.run(historyFound, STEM, 1, 5000);
        expect(found.files.length === 1, `expected one history file, found ${found.files.length}`);
        const sessions = Object.values(found.files[0]?.days ?? {}).flatMap((d) => d.sessions);
        const locs = sessions.flatMap((s) => s.locs);
        const readSec = sessions.reduce((n, s) => n + s.readSec, 0);
        expect(read !== null && locs.includes(read), `the page read (loc. ${read}) is not counted: ${locs}`);
        expect(last !== null && !locs.includes(last), `a page flicked past (loc. ${last}) was counted: ${locs}`);
        expect(
          sessions.every((s) => s.cutoffSec === 120),
          'a session did not record the 2-minute cut-off'
        );
        const focused = await page.run(windowFocused);
        expect(readSec >= 20 || !focused, `only ${readSec} s counted in 25 s of reading`);

        // The rollup says the same.
        expect(found.rollups.length === 1, `expected one rollup, found ${found.rollups.length}`);
        const book = found.rollups[0]?.books[BOOK];
        expect(book?.readSec === readSec, `the rollup has ${JSON.stringify(book)}, the file ${readSec} s`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'reading history settings set the daily goal from today and the idle cut-off on this device',
    async run({ page }) {
      await page.run(setHistoryEnabled, true);
      try {
        expect(await page.run(openHistorySettings), 'there is no Reading history row on the settings tab');
        expect((await page.run(chooseInRow, 'Minutes a day', '30')) === '30', 'Minutes a day did not take 30');
        expect((await page.run(chooseInRow, 'Idle cut-off', '45')) === '45', 'Idle cut-off did not take 45');
        const now = await page.run(historySettingsNow);
        expect(
          now.goals.length === 1 && now.goals[0]?.minutes.day === 30,
          `the goals are ${JSON.stringify(now.goals)}`
        );
        expect(now.cutoff === 45, `this device's cut-off is ${JSON.stringify(now.cutoff)}`);
      } finally {
        // Back through the page, which is what clears this device's cached settings too.
        await page.run(chooseInRow, 'Idle cut-off', '120');
        await page.run(closeSettings);
        await page.run(resetHistoryGoals);
        await page.run(setHistoryEnabled, false);
      }
    },
  },
];
