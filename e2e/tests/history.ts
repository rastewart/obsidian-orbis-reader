// Reading history: nothing is written with its switch off, and with it on a page read counts and pages flicked past
// do not. See docs/design/reading-streaks-and-goals.md.

import type { Page } from '../cdp';
import {
  closeEveryTab,
  getDisplay,
  goToLocation,
  locationIndexReady,
  openBook,
  orbisCommands,
  readerShows,
  runCommand,
  setDisplay,
  setHistoryEnabled,
  setPluginSetting,
  showBook,
  tapProgressChip,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/annotation-workhorse.epub';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

type Session = { readSec: number; listenSec: number; locs: number[]; cutoffSec: number; chapters?: string[] };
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

/** Removes the book's history files and every rollup. `stem` is the book's file name, with its extension. */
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

/** The book's last location, or null before the locations are known. */
function lastLocOf(): number | null {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { lastLocation: { current: number; total: number } | null }
    | undefined;
  return view?.lastLocation?.total || null;
}

/** Turns to the page before, and answers the location at its top once it has moved. */
async function prevPage(): Promise<number | null> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { foliateView: { renderer: { prev(): Promise<void> } }; lastLocation: { current: number } | null }
    | undefined;
  if (!view) throw new Error('no book is open');
  await view.foliateView.renderer.prev();
  await new Promise((r) => setTimeout(r, 300));
  return view.lastLocation?.current ?? null;
}

/** Selects the button in a notice whose text is `label`, and answers whether there was one. */
async function noticeButton(label: string, timeoutMs: number): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const btn = [...document.querySelectorAll<HTMLButtonElement>('.notice button')].find(
      (b) => b.textContent === label
    );
    if (btn) {
      btn.click();
      return true;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

/**
 * Whether the window has focus, which a desktop needs for reading to count. The test driver keeps it focused (see
 * `Page.connect`), so a test that finds it unfocused fails rather than leaving out what it came to check.
 */
function windowFocused(): boolean {
  return document.hasFocus();
}

/** Moves the window's clock on by a day, or puts it back. */
function clockOnADay(on: boolean): void {
  const w = window as unknown as { e2eNow?: () => number };
  const real = w.e2eNow ?? Date.now;
  w.e2eNow = on ? real : undefined;
  Date.now = on ? () => real.call(Date) + 86_400_000 : real;
}

const NO_FOCUS = 'the window does not have focus, so no reading counts';

/** Opens Orbis's Reading streaks and goals settings page, by its row on Orbis's tab. False if there was no row. */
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
    (el) => el.querySelector('.setting-item-name')?.textContent === 'Reading streaks and goals'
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

/** The text of the settings rows shown now, each row's text in order, for checking what a page draws. */
function settingsRowsShown(): string[] {
  const app = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app;
  const doc = app.setting.activeTab?.containerEl?.ownerDocument;
  return [...(doc?.querySelectorAll<HTMLElement>('.vertical-tab-content .setting-item') ?? [])]
    .filter((el) => el.offsetParent !== null)
    .map((el) => el.textContent?.trim() ?? '');
}

/** Selects **Choose** on the Daily streak rest days row. Answers whether the dialog opened. */
async function openRestDays(): Promise<boolean> {
  const doc = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app.setting
    .activeTab?.containerEl?.ownerDocument;
  const row = [...(doc?.querySelectorAll<HTMLElement>('.setting-item') ?? [])].find(
    (el) => el.offsetParent !== null && el.querySelector('.setting-item-name')?.textContent === 'Daily streak rest days'
  );
  row?.querySelector<HTMLButtonElement>('button')?.click();
  await new Promise((r) => setTimeout(r, 400));
  return !!doc?.querySelector('.modal .orbis-checklist');
}

/** Checks the days named in the rest days dialog. Answers the first it couldn't find, or null. */
function checkRestDays(days: string[]): string | null {
  const doc = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app.setting
    .activeTab?.containerEl?.ownerDocument;
  // The settings window is a modal too, with checkboxes of its own: the dialog is the one with a checklist.
  const modal = [...(doc?.querySelectorAll<HTMLElement>('.modal') ?? [])].find((m) =>
    m.querySelector('.orbis-checklist')
  );
  for (const day of days) {
    const box = [...(modal?.querySelectorAll<HTMLInputElement>('input[type=checkbox]') ?? [])].find(
      (b) => b.getAttribute('aria-label') === day
    );
    if (!box) return day;
    box.click();
  }
  return null;
}

/** Selects a button by its text in the dialog with a checklist. Answers whether there was one. */
function selectInRestDays(label: string): boolean {
  const doc = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app.setting
    .activeTab?.containerEl?.ownerDocument;
  const modal = [...(doc?.querySelectorAll<HTMLElement>('.modal') ?? [])].find((m) =>
    m.querySelector('.orbis-checklist')
  );
  const button = [...(modal?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((b) => b.textContent === label);
  button?.click();
  return !!button;
}

/** The description the settings row named `name` shows now, of the rows drawn: a hidden copy can come first. */
function rowDesc(name: string): string | null {
  const doc = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app.setting
    .activeTab?.containerEl?.ownerDocument;
  if (!doc) return null;
  const row = [...doc.querySelectorAll<HTMLElement>('.setting-item')].find(
    (el) => el.offsetParent !== null && el.querySelector('.setting-item-name')?.textContent === name
  );
  return row?.querySelector('.setting-item-description')?.textContent ?? null;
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

/**
 * Opens the first widget of the dashboard named `name` from Orbis's Library dashboards page, on its Properties tab.
 * Answers what the widget's row says under its name, or which step found nothing to select.
 */
async function openWidgetParts(name: string): Promise<string> {
  const app = (
    window as unknown as {
      app: { setting: { open(): void; openTabById(id: string): void; activeTab?: { containerEl?: HTMLElement } } };
    }
  ).app;
  const wait = () => new Promise((r) => setTimeout(r, 500));
  app.setting.open();
  app.setting.openTabById('orbis-reader');
  await wait();
  const doc = app.setting.activeTab?.containerEl?.ownerDocument ?? document;
  const rowNamed = (text: string) =>
    [...doc.querySelectorAll<HTMLElement>('.setting-item')].find(
      (el) => el.querySelector('.setting-item-name')?.textContent === text
    );
  for (const page of ['Library dashboards', 'Dashboards and collections']) {
    const row = rowNamed(page);
    if (!row) return `no ${page} row`;
    row.click();
    await wait();
  }
  if (!doc.querySelector('[aria-label="Edit widget"]')) {
    const show = rowNamed(name)?.querySelector<HTMLElement>('[aria-label="Show widgets"]');
    if (!show) return `no Show widgets on ${name}`;
    show.click();
    await wait();
  }
  const edit = doc.querySelector<HTMLElement>('[aria-label="Edit widget"]');
  if (!edit) return 'no Edit widget';
  const desc = edit.closest('.setting-item')?.querySelector('.setting-item-description')?.textContent ?? '';
  edit.click();
  await wait();
  const tab = [...doc.querySelectorAll<HTMLElement>('.orbis-form-dialog .orbis-tab-row button')].find(
    (el) => el.textContent === 'Properties'
  );
  if (!tab) return 'no Properties tab';
  tab.click();
  await wait();
  return desc;
}

/**
 * The switches of the open widget dialog, by name, after selecting the ones in `flip` in turn, and Save if asked.
 * Looked for where the settings are, which can be a window of their own.
 */
async function partSwitches(flip: string[], save = false): Promise<{ name: string; on: boolean; disabled: boolean }[]> {
  const app = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app;
  const doc = app.setting.activeTab?.containerEl?.ownerDocument ?? document;
  const rows = () => [...doc.querySelectorAll<HTMLElement>('.orbis-form-dialog .setting-item')];
  const nameOf = (row: HTMLElement) => row.querySelector('.setting-item-name')?.textContent ?? '';
  for (const name of flip) {
    // Found again each time, since the tab is drawn new after each one.
    const row = rows().find((r) => nameOf(r) === name);
    row?.querySelector<HTMLElement>('.checkbox-container')?.click();
    await new Promise((r) => setTimeout(r, 50));
  }
  const switches = rows().flatMap((row) => {
    const box = row.querySelector<HTMLElement>('.checkbox-container');
    if (!box) return [];
    const on = box.classList.contains('is-enabled');
    return [{ name: nameOf(row), on, disabled: box.classList.contains('is-disabled') }];
  });
  if (save) {
    doc.querySelector<HTMLElement>('.orbis-form-dialog button.mod-cta')?.click();
    await new Promise((r) => setTimeout(r, 500));
    if (rows().length) throw new Error('the widget dialog did not close on Save');
  }
  return switches;
}

/** The headings of the parts in the Library's reading history panel, and its line for when there are none. */
function libraryParts(): { headings: string[]; empty: string } {
  const panel = document.querySelector('.orbis-library .orbis-history-panel');
  const texts = (selector: string) => [...(panel?.querySelectorAll(selector) ?? [])].map((el) => el.textContent ?? '');
  return { headings: texts('.orbis-stats-section'), empty: texts('.orbis-history-empty').join() };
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

/** A plugin setting as it is now. */
function pluginSettingNow(key: string): unknown {
  const plugin = (
    window as unknown as { app: { plugins: { plugins: Record<string, { settings: Record<string, unknown> }> } } }
  ).app.plugins.plugins['orbis-reader'];
  return plugin.settings[key];
}

/** Sets a daily goal from today, as the settings page does, and forgets this device's last goal notice. */
async function setDailyGoal(minutes: number): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        plugins: {
          plugins: Record<
            string,
            {
              settings: { historyGoals: unknown[] };
              saveSettings(): Promise<void>;
              history: { goalsChanged(): void };
            }
          >;
        };
        saveLocalStorage(key: string, value: string | null): void;
      };
    }
  ).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  plugin.settings.historyGoals = minutes
    ? [
        {
          from: today,
          minutes: { day: minutes, week: 0, month: 0 },
          chapters: { day: 0, week: 0, month: 0 },
          books: { week: 0, month: 0, year: 0 },
          weekStreakDays: 5,
          restDays: [],
          countListening: false,
        },
      ]
    : [];
  app.saveLocalStorage('orbis-history-noticed-day', null);
  await plugin.saveSettings();
  plugin.history.goalsChanged();
}

/**
 * Sets goals from today, as the settings page does, from `minutes.week` to `books.year`, with every other goal none
 * and the default rules, and forgets this device's last notice for each. `daysAgo` dates them that many days back.
 */
async function setGoals(set: Record<string, number>, daysAgo = 0): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        plugins: {
          plugins: Record<
            string,
            { settings: { historyGoals: unknown[] }; saveSettings(): Promise<void>; history: { goalsChanged(): void } }
          >;
        };
        saveLocalStorage(key: string, value: string | null): void;
      };
    }
  ).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const pad = (n: number) => String(n).padStart(2, '0');
  const entry: Record<string, unknown> = {
    from: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    minutes: { day: 0, week: 0, month: 0 },
    chapters: { day: 0, week: 0, month: 0 },
    books: { week: 0, month: 0, year: 0 },
    weekStreakDays: 5,
    restDays: [],
    countListening: false,
  };
  for (const [path, value] of Object.entries(set)) {
    const [group, key] = path.split('.');
    (entry[group] as Record<string, number>)[key] = value;
    app.saveLocalStorage(path === 'minutes.day' ? 'orbis-history-noticed-day' : `orbis-history-noticed.${path}`, null);
  }
  plugin.settings.historyGoals = Object.keys(set).length ? [entry] : [];
  await plugin.saveSettings();
  plugin.history.goalsChanged();
}

/** Writes this device's rollup with `sec` seconds of reading today in `bookPath`, as an earlier session would have. */
async function seedRollup(bookPath: string, title: string, sec: number): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        loadLocalStorage(key: string): string | null;
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            mkdir(p: string): Promise<void>;
            write(p: string, data: string): Promise<void>;
          };
        };
      };
    }
  ).app;
  const id = app.loadLocalStorage('orbis-device-id') ?? 'e2edevice';
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const totals = { readSec: sec, listenSec: 0, words: 0, chapters: 0 };
  const rollup = {
    version: 1,
    deviceId: id,
    deviceName: '',
    built: Date.now(),
    days: { [today]: { ...totals, books: { [bookPath]: totals } } },
    // **The `.orbis` copy as of now**, as every real entry has. Without it, a book whose `.orbis` an earlier test
    // wrote looks changed since, and turning reading history on builds its entry again from its history file. There is
    // none behind a seeded entry, so its time would go.
    books: {
      [bookPath]: { title, readSec: sec, listenSec: 0, words: 0, lastRead: today, orbis: { mtime: Date.now() } },
    },
  };
  for (const folder of ['!orbis-data', '!orbis-data/sync']) {
    if (!(await app.vault.adapter.exists(folder))) await app.vault.adapter.mkdir(folder);
  }
  await app.vault.adapter.write(`!orbis-data/sync/orbis-history.${id}.json`, JSON.stringify(rollup));
}

/** Waits for a notice whose text contains `text`, and answers whether one came. */
async function noticeShown(text: string, timeoutMs: number): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if ([...document.querySelectorAll('.notice')].some((n) => n.textContent?.includes(text))) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

/**
 * The reading history view's text, once it shows `want`, or what it shows when the time is up. The reading data's
 * Reading sessions section has the panel's class too, so it's passed over.
 */
async function historyViewText(want: string, timeoutMs: number): Promise<string> {
  const started = Date.now();
  for (;;) {
    const panels = [...document.querySelectorAll('.orbis-history-panel')];
    const text = panels.find((p) => !p.closest('.orbis-data-view'))?.textContent ?? '';
    if (text.includes(want) || Date.now() - started > timeoutMs) return text;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/**
 * Writes this device's history of `bookPath` with two sessions earlier today, of 600 and 300 seconds, and answers the
 * device's id and the sessions' starts, oldest first.
 */
async function seedHistoryFile(bookPath: string): Promise<{ id: string; starts: number[] }> {
  const app = (
    window as unknown as {
      app: {
        loadLocalStorage(key: string): string | null;
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            mkdir(p: string): Promise<void>;
            write(p: string, d: string): Promise<void>;
          };
        };
      };
    }
  ).app;
  const id = app.loadLocalStorage('orbis-device-id') ?? 'e2edevice';
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  // Two starts earlier today, an hour apart, or a minute apart just after midnight.
  const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const step = Math.min(3_600_000, Math.floor((Date.now() - midnight) / 3));
  const starts = [Date.now() - 2 * step, Date.now() - step];
  const session = (start: number, readSec: number) => ({
    start,
    end: start + readSec * 1000,
    lastInput: start + readSec * 1000,
    cutoffSec: 120,
    readSec,
    listenSec: 0,
    words: 0,
    locs: [],
    chapters: [],
  });
  const folder = `${bookPath.split('/').slice(0, -1).join('/')}/!orbis-data`;
  if (!(await app.vault.adapter.exists(folder))) await app.vault.adapter.mkdir(folder);
  const file = {
    version: 1,
    deviceId: id,
    deviceName: '',
    days: { [today]: { sessions: [session(starts[0], 600), session(starts[1], 300)] } },
  };
  await app.vault.adapter.write(`${folder}/${bookPath.split('/').pop()}.history.${id}.json`, JSON.stringify(file));
  return { id, starts };
}

/** A file's text, or null when there is none. */
async function fileText(path: string): Promise<string | null> {
  const adapter = (
    window as unknown as {
      app: { vault: { adapter: { exists(p: string): Promise<boolean>; read(p: string): Promise<string> } } };
    }
  ).app.vault.adapter;
  return (await adapter.exists(path)) ? adapter.read(path) : null;
}

/** Puts a file back as it was: its text, or no file. */
async function restoreFile(path: string, text: string | null): Promise<void> {
  const adapter = (
    window as unknown as {
      app: {
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            write(p: string, d: string): Promise<void>;
            remove(p: string): Promise<void>;
          };
        };
      };
    }
  ).app.vault.adapter;
  if (text !== null) await adapter.write(path, text);
  else if (await adapter.exists(path)) await adapter.remove(path);
}

/** Makes a note through the vault, so Obsidian knows of it at once, or sets the text of the note that is there. */
async function putNote(path: string, text: string): Promise<void> {
  const vault = (
    window as unknown as {
      app: {
        vault: {
          getAbstractFileByPath(p: string): { extension?: string } | null;
          create(p: string, d: string): Promise<unknown>;
          modify(f: unknown, d: string): Promise<void>;
        };
      };
    }
  ).app.vault;
  const held = vault.getAbstractFileByPath(path);
  if (held?.extension) await vault.modify(held, text);
  else await vault.create(path, text);
}

/**
 * How the reading history view's first book row looks: its background, its title's color and the link color, worked
 * out the same way. Then selects **Most-read book** and answers whether that book opened in a reader tab.
 */
async function bookLinks(bookPath: string): Promise<{ bg: string; title: string; link: string; opened: boolean }> {
  const panel = [...document.querySelectorAll<HTMLElement>('.orbis-history-panel')].find(
    (p) => !p.closest('.orbis-data-view')
  );
  const row = panel?.querySelector('.orbis-history-book');
  const title = row?.querySelector('.orbis-history-book-title');
  const probe = document.createElement('span');
  probe.style.color = 'var(--link-color)';
  panel?.appendChild(probe);
  const link = getComputedStyle(probe).color;
  probe.remove();
  const look = {
    bg: row ? getComputedStyle(row).backgroundColor : 'no book row',
    title: title ? getComputedStyle(title).color : 'no title',
    link,
  };
  const mostRead = () => panel?.querySelector<HTMLElement>('.orbis-history-title-link');
  // On January 1 the days before today are all in last year, so this year has no most-read book yet.
  const pick = panel?.querySelector<HTMLSelectElement>('.orbis-history-year-pick');
  if (!mostRead() && pick) {
    pick.value = String(new Date().getFullYear() - 1);
    pick.dispatchEvent(new Event('change'));
    for (let i = 0; i < 20 && !mostRead(); i++) await new Promise((r) => setTimeout(r, 100));
  }
  mostRead()?.click();
  const app = (
    window as unknown as {
      app: { workspace: { getLeavesOfType(t: string): { view: { file?: { path: string } } }[] } };
    }
  ).app;
  const started = Date.now();
  let opened = false;
  while (!opened && Date.now() - started < 10000) {
    opened = app.workspace.getLeavesOfType('orbis-reader').some((l) => l.view.file?.path === bookPath);
    if (!opened) await new Promise((r) => setTimeout(r, 250));
  }
  return { ...look, opened };
}

/**
 * Sets a book's finish-by date some days from today through the plugin, without opening the book, or clears it with
 * null. Answers the date.
 */
async function saveFinishBy(bookPath: string, days: number | null): Promise<string> {
  const app = (
    window as unknown as {
      app: {
        vault: { getAbstractFileByPath(p: string): unknown };
        plugins: {
          plugins: Record<string, { history: { saveGoal(f: unknown, patch: Record<string, unknown>): Promise<void> } }>;
        };
      };
    }
  ).app;
  const d = new Date();
  d.setDate(d.getDate() + (days ?? 0));
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const patch =
    days === null ? { finishBy: undefined, finishAt: undefined, finishReached: undefined } : { finishBy: date };
  await app.plugins.plugins['orbis-reader'].history.saveGoal(app.vault.getAbstractFileByPath(bookPath), patch);
  return date;
}

/** Fills the finish-by dialog with a date some days from today and saves it. Answers the date, or null with no dialog. */
async function fillFinishBy(days: number): Promise<string | null> {
  const started = Date.now();
  let input: HTMLInputElement | null = null;
  while (!input && Date.now() - started < 5000) {
    input = document.querySelector<HTMLInputElement>('.modal input[type="date"]');
    if (!input) await new Promise((r) => setTimeout(r, 100));
  }
  if (!input) return null;
  const d = new Date();
  const by = new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${by.getFullYear()}-${pad(by.getMonth() + 1)}-${pad(by.getDate())}`;
  input.value = date;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.closest('.modal')?.querySelector<HTMLButtonElement>('button.mod-cta')?.click();
  return date;
}

/**
 * Selects **Change** beside a book in the reading history view's Finish by section, and answers the date the dialog
 * opens with, or null when there was no button or no dialog.
 */
async function changeInView(bookPath: string): Promise<string | null> {
  const panel = [...document.querySelectorAll<HTMLElement>('.orbis-history-panel')].find(
    (p) => !p.closest('.orbis-data-view')
  );
  const button = panel?.querySelector<HTMLElement>(`[data-orbis-focus="${CSS.escape(`finish-change:${bookPath}`)}"]`);
  if (!button) return null;
  button.click();
  const started = Date.now();
  while (Date.now() - started < 5000) {
    const input = document.querySelector<HTMLInputElement>('.modal input[type="date"]');
    if (input) return input.value;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

/** The reading data's text, once it shows `want`, or what it shows when the time is up. */
async function readingDataText(want: string, timeoutMs: number): Promise<string> {
  const started = Date.now();
  for (;;) {
    const text = document.querySelector('.orbis-data-view')?.textContent ?? '';
    if (text.includes(want) || Date.now() - started > timeoutMs) return text;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** The × beside the newest session in the reading data's Reading sessions fold. */
const SESSION_REMOVE = '.orbis-data-view .orbis-history-session-remove';
/** The first × on the reading data's Chapters read section. */
const MARK_REMOVE = '.orbis-data-view .orbis-chapter-read button';
/** The × beside the newest date on the reading data's Finished row. */
const FINISHED_REMOVE = '.orbis-data-view .orbis-data-finished-date button';

/** Selects the first chapter under Chapters read, by what is on screen at its date, once × is found to be on top. */
function selectChapterRead(): boolean {
  const row = document.querySelector<HTMLElement>('.orbis-data-view .orbis-chapter-read');
  row?.scrollIntoView({ block: 'center' });
  const at = (selector: string): Element | null => {
    const box = row?.querySelector(selector)?.getBoundingClientRect();
    return box ? document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) : null;
  };
  const name = at('.orbis-history-book-meta');
  if (!at('button')?.closest('button') || !name?.matches('[role="button"]')) return false;
  (name as HTMLElement).click();
  return true;
}

/** For a failure: the tab in front, the chapter the open book is in, its marks and the last notices shown. */
function chapterMarkState(): string {
  type Book = {
    chapterHere?: { label: string } | null;
    history?: { log?: { marks: Map<string, unknown>; counted: Map<string, string> } };
  };
  const w = window as unknown as {
    app: {
      workspace: {
        activeLeaf: { view: { getViewType(): string } } | null;
        getLeavesOfType(type: string): { view: Book }[];
      };
    };
    orbisE2eNotices: string[];
  };
  const { workspace } = w.app;
  const books = workspace.getLeavesOfType('orbis-reader').map(({ view }) => ({
    chapter: view.chapterHere?.label ?? null,
    marks: [...(view.history?.log?.marks ?? [])],
    counted: [...(view.history?.log?.counted ?? [])],
  }));
  const front = workspace.activeLeaf?.view.getViewType() ?? null;
  return JSON.stringify({ front, books, notices: w.orbisE2eNotices.slice(-6) });
}

/** Selects the first button in the reading data that `selector` finds, then Remove in the dialog that asks. */
async function removeAfterAsking(selector: string): Promise<boolean> {
  const btn = document.querySelector<HTMLButtonElement>(selector);
  if (!btn) return false;
  btn.click();
  const started = Date.now();
  while (Date.now() - started < 5000) {
    const confirm = [...document.querySelectorAll<HTMLButtonElement>('.modal button')].find(
      (b) => b.textContent === 'Remove'
    );
    if (confirm) {
      confirm.click();
      return true;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

/**
 * Opens the Mark as finished dialog from the reading data, enters a date some days ago and, with `chapters`, selects
 * those by name. Answers the date and the notes beside chapters that can't be selected, once saved or canceled.
 */
async function markInDialog(
  daysAgo: number,
  chapters: string[] | null,
  save: boolean
): Promise<{ date: string; counted: string[] } | null> {
  const wait = async <T>(find: () => T | null | undefined): Promise<T | null> => {
    for (let i = 0; i < 50; i++) {
      const found = find();
      if (found) return found;
      await new Promise((r) => setTimeout(r, 100));
    }
    return null;
  };
  const open = await wait(() =>
    document.querySelector<HTMLElement>('.orbis-data-view [data-orbis-focus="history:mark-finished"]')
  );
  open?.click();
  const input = await wait(() => document.querySelector<HTMLInputElement>('.modal input[type="date"]'));
  const modal = input?.closest('.modal');
  if (!input || !modal) return null;
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  input.value = date;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  if (chapters) modal.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]?.click();
  const rows = [...modal.querySelectorAll<HTMLElement>('.orbis-checklist-row')];
  const nameOf = (r: HTMLElement) => r.querySelector('.orbis-checklist-label')?.textContent ?? '';
  const counted = rows
    .filter((r) => r.querySelector<HTMLInputElement>('input')?.disabled)
    .map((r) => `${nameOf(r)} ${r.querySelector('.orbis-checklist-note')?.textContent}`);
  for (const row of rows) if (chapters?.includes(nameOf(row))) row.querySelector<HTMLInputElement>('input')?.click();
  const buttons = [...modal.querySelectorAll<HTMLButtonElement>('button')];
  buttons.find((b) => b.textContent === (save ? 'Save' : 'Cancel'))?.click();
  return { date, counted };
}

/**
 * In the Mark as finished dialog, selects Select all and Clear, and answers how many chapters were selected after each
 * and whether focus stayed on the button. The dialog is canceled.
 */
async function selectAllInDialog(): Promise<{ all: number; none: number; kept: boolean } | null> {
  document.querySelector<HTMLElement>('.orbis-data-view [data-orbis-focus="history:mark-finished"]')?.click();
  await new Promise((r) => setTimeout(r, 500));
  const modal = document.querySelector('.modal input[type="date"]')?.closest('.modal');
  if (!modal) return null;
  modal.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]?.click();
  const [all, clear] = [...modal.querySelectorAll<HTMLButtonElement>('.orbis-chapter-text-btn')];
  let kept = true;
  const select = (button: HTMLButtonElement | undefined): number => {
    button?.focus();
    button?.click();
    kept &&= !!button && document.activeElement === button;
    return modal.querySelectorAll('input[type="checkbox"]:checked').length;
  };
  const counts = { all: select(all), none: select(clear) };
  [...modal.querySelectorAll<HTMLButtonElement>('button')].find((b) => b.textContent === 'Cancel')?.click();
  return { ...counts, kept };
}

/** Closes the book, leaving the reading data open. */
function closeReader(): void {
  (
    window as unknown as { app: { workspace: { detachLeavesOfType(type: string): void } } }
  ).app.workspace.detachLeavesOfType('orbis-reader');
}

/** Opens the reading data's folds that `names` names, as a reader would, and answers how many it found. */
function openFolds(names: string[]): number {
  const folds = [...document.querySelectorAll<HTMLDetailsElement>('.orbis-data-view details[data-orbis-fold]')];
  const found = folds.filter((d) => names.includes(d.dataset.orbisFold ?? ''));
  for (const fold of found) fold.open = true;
  return found.length;
}

/** The reading data's parts from the Reading activity heading on, in order: `heading`, `table`, `line` or a fold. */
function dataOrder(): string[] {
  const parts = '.orbis-data-section-hdr, .orbis-data-table, .orbis-data-divider, details.orbis-data-details';
  return [...document.querySelectorAll<HTMLElement>(`.orbis-data-view :is(${parts})`)].map((el) => {
    if (el.matches('details')) return el.dataset.orbisFold ?? '';
    return el.matches('h3') ? 'heading' : el.matches('table') ? 'table' : 'line';
  });
}

/**
 * Empties a closed book's location files, as if no device had opened it, and opens its reading data. Returns what the
 * files held, to put back.
 */
async function openDataNeverOpened(orbis: string): Promise<Array<[string, string]>> {
  const { app } = window as unknown as {
    app: {
      vault: {
        getAbstractFileByPath(p: string): unknown;
        adapter: {
          list(p: string): Promise<{ files: string[] }>;
          read(p: string): Promise<string>;
          write(p: string, text: string): Promise<void>;
        };
      };
      workspace: { getLeaf(kind: 'tab'): { openFile(f: unknown): Promise<void> } };
    };
  };
  const { adapter } = app.vault;
  const listed = await adapter.list(orbis.slice(0, orbis.lastIndexOf('/')));
  const paths = listed.files.filter((f) => f.startsWith(`${orbis.slice(0, -'.orbis'.length)}.location.`));
  const was: Array<[string, string]> = [];
  for (const path of paths) {
    was.push([path, await adapter.read(path)]);
    await adapter.write(path, '{}');
  }
  await app.workspace.getLeaf('tab').openFile(app.vault.getAbstractFileByPath(orbis));
  return was;
}

/** How tall the first day in the reading data's Reading sessions is, in pixels, or -1 when there is none. */
function firstDayHeight(): number {
  const day = document.querySelector<HTMLElement>('.orbis-data-view .orbis-session-day');
  return day ? day.getBoundingClientRect().height : -1;
}

/** The names of the reading data's open folds, and the focus key of the control that has focus, once it has one. */
async function foldsAndFocus(timeoutMs: number): Promise<{ open: string[]; focus: string | null }> {
  const read = () => ({
    open: [...document.querySelectorAll<HTMLDetailsElement>('.orbis-data-view details[data-orbis-fold]')]
      .filter((d) => d.open)
      .map((d) => d.dataset.orbisFold ?? ''),
    focus:
      (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-orbis-focus]')?.dataset.orbisFocus ??
      null,
  });
  const started = Date.now();
  while (Date.now() - started < timeoutMs && !read().focus) await new Promise((r) => setTimeout(r, 100));
  return read();
}

/** Waits until a JSON file passes `test`, and answers it, or what it was when the time is up. */
async function jsonWhen(path: string, test: string, timeoutMs: number): Promise<unknown> {
  const adapter = (
    window as unknown as {
      app: { vault: { adapter: { exists(p: string): Promise<boolean>; read(p: string): Promise<string> } } };
    }
  ).app.vault.adapter;
  const check = new Function('j', `return (${test});`) as (j: unknown) => boolean;
  const started = Date.now();
  for (;;) {
    const json = (await adapter.exists(path)) ? (JSON.parse(await adapter.read(path)) as unknown) : null;
    if ((json !== null && check(json)) || Date.now() - started > timeoutMs) return json;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/**
 * Adds a reading history widget to the front of every dashboard, or takes it out again, and repaints the Library.
 * Only in memory: the next settings save writes it, and taking it out saves again.
 */
async function historyWidget(on: boolean): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        plugins: {
          plugins: Record<
            string,
            { settings: { libraryDashboards: { widgets: { id: string }[] }[] }; saveSettings(): Promise<void> }
          >;
        };
        workspace: { getLeavesOfType(t: string): { view: { refresh?: () => void } }[] };
      };
    }
  ).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  for (const dashboard of plugin.settings.libraryDashboards) {
    dashboard.widgets = dashboard.widgets.filter((w) => w.id !== 'e2e-history');
    if (on) {
      const widget = {
        id: 'e2e-history',
        kind: 'history',
        collection: 'collection-all-titles',
        view: 'list',
        enabled: true,
      };
      dashboard.widgets.unshift(widget);
    }
  }
  if (!on) await plugin.saveSettings();
  for (const leaf of app.workspace.getLeavesOfType('orbis-library')) leaf.view.refresh?.();
}

/**
 * The Library's reading history panel: its text once it shows `want`, or what it shows when the time is up, and
 * whether it is the same element as when `mark` was first called, so a change drawn without repainting the page
 * can be told from one that repainted it.
 */
async function libraryHistory(want: string, timeoutMs: number): Promise<{ text: string; same: boolean } | null> {
  const started = Date.now();
  for (;;) {
    const panel = document.querySelector<HTMLElement>('.orbis-library .orbis-history-panel');
    const text = panel?.closest('.orbis-library-collection')?.textContent ?? '';
    if ((panel && text.includes(want)) || Date.now() - started > timeoutMs) {
      if (!panel) return null;
      const same = panel.dataset.e2eMark === 'seen';
      panel.dataset.e2eMark = 'seen';
      return { text, same };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** Today's date as reading history writes it. */
function todayKey(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Sets a title note's reading status, as typing it into the note's properties would. */
async function setNoteStatus(path: string, status: string): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        vault: { getAbstractFileByPath(p: string): unknown };
        fileManager: { processFrontMatter(f: unknown, fn: (fm: Record<string, unknown>) => void): Promise<void> };
      };
    }
  ).app;
  const note = app.vault.getAbstractFileByPath(path);
  if (!note) throw new Error(`no note at ${path}`);
  await app.fileManager.processFrontMatter(note, (fm) => {
    fm.reading_status = status;
  });
}

/** Waits for a file's text to contain `want`, and answers whether it did. */
async function fileContains(path: string, want: string, timeoutMs: number): Promise<boolean> {
  const adapter = (window as unknown as { app: { vault: { adapter: { read(p: string): Promise<string> } } } }).app.vault
    .adapter;
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if ((await adapter.read(path).catch(() => '')).includes(want)) return true;
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

/** This device's id. */
function deviceIdNow(): string {
  const app = (window as unknown as { app: { loadLocalStorage(key: string): string | null } }).app;
  return app.loadLocalStorage('orbis-device-id') ?? 'e2edevice';
}

/** Takes a date out of a book's finished dates, as Remove in the reading data does. */
async function removeFinishedDate(bookPath: string, date: string): Promise<boolean> {
  const app = (
    window as unknown as {
      app: {
        vault: { getAbstractFileByPath(p: string): unknown };
        plugins: {
          plugins: Record<string, { history: { unmarkFinished(f: unknown, d: string): Promise<void> } }>;
        };
      };
    }
  ).app;
  const file = app.vault.getAbstractFileByPath(bookPath);
  if (!file) return false;
  await app.plugins.plugins['orbis-reader'].history.unmarkFinished(file, date);
  return true;
}

/** Selects the row of an open pick dialog whose label is `label`, in any case, and answers whether there was one. */
async function pickRow(label: string): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < 5000) {
    const row = [...document.querySelectorAll<HTMLElement>('.modal .orbis-pick-row')].find(
      (r) => r.querySelector('.orbis-pick-label')?.textContent?.toLowerCase() === label.toLowerCase()
    );
    if (row) {
      row.click();
      return true;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

/**
 * Whether the heading `text` is on screen in the open book, after at least a line of the chapter before. With `atTop`,
 * whether it is the first thing on the page, so the chapter before ended with the page before.
 */
function headingShown(text: string, atTop = false): boolean {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as { lastPageRange: Range | null };
  const shown = (view.lastPageRange?.toString() ?? '').trim();
  return atTop ? shown.startsWith(text) : shown.indexOf(text) > 0;
}

/**
 * Reads the open book in a phone-wide pane from the start of section `from` into section `to`, 15 seconds a page by a
 * clock moved on. With `quickEnds`, each section's last page is turned after under a second. Answers the chapters that
 * counted since the book opened.
 */
async function readSections(from: number, to: number, quickEnds: boolean): Promise<string[]> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as {
    contentEl: HTMLElement;
    atSectionEnd: boolean;
    currentSectionIndex: number;
    foliateView: { goTo(section: number): Promise<unknown>; next(): Promise<unknown> };
    history: { log: { counted: Map<string, string> } };
  };
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  view.contentEl.style.width = '360px';
  await wait(400);
  const now = Date.now;
  let ahead = 0;
  Date.now = () => now.call(Date) + ahead;
  try {
    await view.foliateView.goTo(from);
    await wait(400);
    for (let i = 0; i < 40 && view.currentSectionIndex < to; i++) {
      if (quickEnds && view.atSectionEnd) await wait(600);
      else ahead += 15_000;
      await view.foliateView.next();
      await wait(200);
    }
    return [...view.history.log.counted.keys()];
  } finally {
    Date.now = now;
    view.contentEl.style.width = '';
  }
}

/** The lines the progress indicator takes in Focus mode with `text`, in a phone-wide pane with a phone's larger text. */
async function focusIndicatorLines(text: string): Promise<number> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as {
    contentEl: HTMLElement;
    toggleFocusMode(): void;
  };
  view.contentEl.style.width = '360px';
  view.toggleFocusMode();
  try {
    await new Promise((r) => setTimeout(r, 400));
    const chip = view.contentEl.querySelector<HTMLElement>('.orbis-focus-progress');
    if (!chip) return 0;
    chip.style.fontSize = '16px';
    chip.textContent = text;
    const range = document.createRange();
    range.selectNodeContents(chip);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  } finally {
    view.toggleFocusMode();
    view.contentEl.style.width = '';
  }
}

/** The open book's chapters, each with its first and last locations. */
function chaptersNow(): { href: string; first: number; last: number }[] {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { history: { chapters(): { href: string; first: number; last: number }[] } }
    | undefined;
  return view?.history.chapters() ?? [];
}

/**
 * Scrolls the open book a few words each second, as someone reading in Scrolled mode does, until a notice with `text`
 * shows. Answers the seconds it took, or null when none showed, and how far the book moved in pixels.
 */
async function scrollReading(
  text: string,
  wordsEach: number,
  most: number
): Promise<{ took: number | null; px: number }> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as {
    currentSectionIndex: number;
    stats: { wordsBetween(from: number, to: number): number };
    foliateView: {
      getSectionFractions(): number[];
      renderer: { scrollBy(x: number, y: number): void; start: number; viewSize: number };
    };
  };
  const { renderer } = view.foliateView;
  const ends = view.foliateView.getSectionFractions();
  const words = view.stats.wordsBetween(ends[view.currentSectionIndex], ends[view.currentSectionIndex + 1]);
  const step = (renderer.viewSize * wordsEach) / words;
  const from = renderer.start;
  // A notice left from the test before says nothing about this one.
  const old = new Set(document.querySelectorAll('.notice'));
  const up = () => [...document.querySelectorAll('.notice')].some((n) => !old.has(n) && n.textContent?.includes(text));
  for (let i = 0; i < most; i++) {
    if (up()) return { took: i, px: renderer.start - from };
    renderer.scrollBy(step, step);
    await new Promise((r) => setTimeout(r, 1000));
  }
  return { took: up() ? most : null, px: renderer.start - from };
}

/** The text of every notice showing. */
function noticesNow(): string {
  return [...document.querySelectorAll('.notice')].map((n) => n.textContent ?? '').join(' | ');
}

/**
 * Opens the full-screen audio player, whose pages don't turn, and listens from the page shown with a silent voice. It
 * takes the time a voice would at 3 times the speed, so the test needs no voice on the machine.
 */
function listenSilently(): boolean {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  type Tts = {
    engine: unknown;
    canSpeakNow(): Promise<boolean>;
    dropEngineIfVoiceChanged(): boolean;
    loadRecordedFor(): Promise<null>;
    onSpeechProgress(share: number): void;
    startListenMode(): boolean;
    start(): void;
    isPlaying(): boolean;
  };
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as { tts: Tts; ttsRate(): number } | undefined;
  if (!view) return false;
  const { tts } = view;
  const CHARS_PER_SEC = 60;
  let finish: (() => void) | null = null;
  const stop = () => finish?.();
  tts.engine = {
    id: 'web-speech',
    label: 'Silent',
    isAvailable: () => true,
    speak: (text: string, from = 0) =>
      new Promise<void>((resolve) => {
        const started = Date.now();
        const timer = window.setInterval(() => {
          const share = from + ((Date.now() - started) / 1000) * (CHARS_PER_SEC / Math.max(1, text.length));
          if (share < 1) tts.onSpeechProgress(share);
          else stop();
        }, 100);
        finish = () => {
          window.clearInterval(timer);
          finish = null;
          resolve();
        };
      }),
    pause: stop,
    resume: () => {},
    stop,
    setRate: () => {},
    canPauseMidUtterance: () => false,
    dispose: stop,
  };
  tts.canSpeakNow = () => Promise.resolve(true);
  tts.dropEngineIfVoiceChanged = () => false;
  tts.loadRecordedFor = () => Promise.resolve(null);
  view.ttsRate = () => 3;
  tts.startListenMode();
  tts.start();
  return tts.isPlaying();
}

/** Writes another device's history of `bookPath`, with one session yesterday that counted `locs`, and `chapters`. */
async function seedOtherDevice(bookPath: string, locs: number[], chapters: string[] = []): Promise<void> {
  const adapter = (
    window as unknown as {
      app: { vault: { adapter: { exists(p: string): Promise<boolean>; write(p: string, d: string): Promise<void> } } };
    }
  ).app.vault.adapter;
  const d = new Date();
  const y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, 12);
  const pad = (n: number) => String(n).padStart(2, '0');
  const yesterday = `${y.getFullYear()}-${pad(y.getMonth() + 1)}-${pad(y.getDate())}`;
  const session = {
    start: y.getTime(),
    end: y.getTime() + 600_000,
    lastInput: y.getTime() + 600_000,
    cutoffSec: 120,
    readSec: 600,
    listenSec: 0,
    words: 0,
    locs,
    chapters,
  };
  const file = {
    version: 1,
    deviceId: 'e2eother',
    deviceName: 'Other',
    days: { [yesterday]: { sessions: [session] } },
  };
  const folder = `${bookPath.split('/').slice(0, -1).join('/')}/!orbis-data`;
  await adapter.write(`${folder}/${bookPath.split('/').pop()}.history.e2eother.json`, JSON.stringify(file));
}

/**
 * Writes this device's rollup with reading in `bookPath` today and on the same day last year, and forgets the
 * milestones this device has shown, so the next one reached is shown.
 */
async function seedTwoYears(bookPath: string, title: string, todaySec: number, lastYearSec: number): Promise<string> {
  const app = (
    window as unknown as {
      app: {
        loadLocalStorage(key: string): string | null;
        saveLocalStorage(key: string, value: string | null): void;
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            mkdir(p: string): Promise<void>;
            write(p: string, data: string): Promise<void>;
          };
        };
      };
    }
  ).app;
  for (const kind of ['hours', 'words', 'books']) app.saveLocalStorage(`orbis-history-milestone.${kind}`, null);
  const id = app.loadLocalStorage('orbis-device-id') ?? 'e2edevice';
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const lastYear = `${d.getFullYear() - 1}-01-15`;
  const totals = (readSec: number) => ({ readSec, listenSec: 0, words: 0, chapters: 0 });
  const rollup = {
    version: 1,
    deviceId: id,
    deviceName: '',
    built: Date.now(),
    days: {
      [lastYear]: { ...totals(lastYearSec), books: { [bookPath]: totals(lastYearSec) } },
      [today]: { ...totals(todaySec), books: { [bookPath]: totals(todaySec) } },
    },
    // The `.orbis` copy as of now, as every real entry has. See `seedRollup`.
    books: { [bookPath]: { title, ...totals(todaySec + lastYearSec), lastRead: today, orbis: { mtime: Date.now() } } },
  };
  for (const folder of ['!orbis-data', '!orbis-data/sync']) {
    if (!(await app.vault.adapter.exists(folder))) await app.vault.adapter.mkdir(folder);
  }
  await app.vault.adapter.write(`!orbis-data/sync/orbis-history.${id}.json`, JSON.stringify(rollup));
  return String(d.getFullYear() - 1);
}

/** The year calendar's squares by level, and whether the year can be chosen. */
function calendarNow(): { squares: number; levels: Record<string, number>; years: string[] } {
  const cells = [...document.querySelectorAll<HTMLElement>('.orbis-history-calendar .orbis-history-day')];
  const levels: Record<string, number> = {};
  for (const c of cells) levels[c.dataset.level ?? ''] = (levels[c.dataset.level ?? ''] ?? 0) + 1;
  const pick = document.querySelector<HTMLSelectElement>('.orbis-history-year-pick');
  return { squares: cells.length, levels, years: [...(pick?.options ?? [])].map((o) => o.value) };
}

/** The month dialog: its text, the day selected, that day's row, what the keyboard is on and its smallest day. */
function monthNow() {
  const el = document.querySelector<HTMLElement>('.orbis-history-month');
  if (!el) return null;
  const days = [...el.querySelectorAll<HTMLElement>('.orbis-history-date')];
  return {
    title: el.querySelector('.orbis-history-month-name')?.textContent ?? '',
    days: days.length,
    selected: days.find((d) => d.getAttribute('aria-pressed') === 'true')?.dataset.date ?? null,
    detail: el.querySelector('.orbis-history-month-day')?.textContent ?? '',
    marked: [...el.querySelectorAll<HTMLElement>('.orbis-history-date[data-rest="marked"]')].map((d) => d.dataset.date),
    rest: el.querySelector<HTMLElement>('.checkbox-container')?.classList.contains('is-enabled') ?? null,
    size: Math.min(...days.map((d) => Math.min(d.offsetWidth, d.offsetHeight))),
  };
}

/** Makes today's day of the week a rest day every week. */
async function restEveryWeekToday(): Promise<void> {
  type Plugin = {
    settings: { historyGoals: { restDays: string[] }[] };
    saveSettings(): Promise<void>;
    history: { goalsChanged(): void };
  };
  const app = (window as unknown as { app: { plugins: { plugins: Record<string, Plugin> } } }).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  plugin.settings.historyGoals[0].restDays = [names[new Date().getDay()]];
  await plugin.saveSettings();
  plugin.history.goalsChanged();
}

/** Takes every weekly rest day off from today, and gives a day last month that was one. */
async function restEveryWeekUntilToday(): Promise<string> {
  type Plugin = {
    settings: { historyGoals: { from: string; restDays: string[] }[] };
    saveSettings(): Promise<void>;
    history: { goalsChanged(): void };
  };
  const app = (window as unknown as { app: { plugins: { plugins: Record<string, Plugin> } } }).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  const pad = (n: number) => String(n).padStart(2, '0');
  const key = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const goals = plugin.settings.historyGoals;
  goals.push({ ...goals[0], from: key(new Date()), restDays: [] });
  await plugin.saveSettings();
  plugin.history.goalsChanged();
  const d = new Date();
  const month = d.getMonth();
  while (d.getMonth() === month) d.setDate(d.getDate() - 7);
  return key(d);
}

/** The weekly rest days shown: in the month dialog, in the year, and those in the year still to come. */
function weeklyMarks() {
  const count = (selector: string) => document.querySelectorAll(selector).length;
  return {
    month: count('.orbis-history-date[data-rest="weekly"]'),
    year: count('.orbis-history-calendar .orbis-history-day[data-rest="weekly"]'),
    later: count('.orbis-history-calendar .orbis-history-day[data-rest="weekly"][data-level="later"]'),
    toCome: count('.orbis-history-date[data-rest="weekly"][data-level="later"]'),
    locked: count('.orbis-history-month .checkbox-container.is-disabled'),
  };
}

/** The outline of the day selected, and the ring around it while the keyboard is on it. */
function selectedLook() {
  const day = document.querySelector<HTMLElement>('.orbis-history-date[aria-pressed="true"]');
  if (!day) throw new Error('no day is selected');
  const { outlineColor, outlineWidth, boxShadow } = getComputedStyle(day);
  return { outline: `${outlineWidth} ${outlineColor}`, ring: boxShadow };
}

/** What the keyboard is on, by its key. */
function focusedKey(): string | null {
  return (document.activeElement as HTMLElement | null)?.dataset.orbisFocus ?? null;
}

/** Selects something, with the keyboard on it first where it can be. */
function focusAndSelect(selector: string): void {
  const el = document.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`there is no ${selector}`);
  el.focus();
  el.click();
}

/** Makes the open dialog as wide as a phone. */
function phoneWideDialog(): void {
  const modal = document.querySelector<HTMLElement>('.orbis-history-month')?.closest<HTMLElement>('.modal');
  modal?.style.setProperty('width', '360px', 'important');
  modal?.style.setProperty('min-width', '0', 'important');
}

/** Chooses a year in the year in review, as the reader would. */
function chooseYear(year: string): void {
  const pick = document.querySelector<HTMLSelectElement>('.orbis-history-year-pick');
  if (!pick) throw new Error('no year to choose');
  pick.value = year;
  pick.dispatchEvent(new Event('change'));
}

/** Sets fields on a note's frontmatter, as typing them into its properties would. A null value removes the field. */
async function setNoteFields(path: string, fields: Record<string, unknown>): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        vault: { getAbstractFileByPath(p: string): unknown };
        fileManager: { processFrontMatter(f: unknown, fn: (fm: Record<string, unknown>) => void): Promise<void> };
      };
    }
  ).app;
  const note = app.vault.getAbstractFileByPath(path);
  if (!note) throw new Error(`no note at ${path}`);
  await app.fileManager.processFrontMatter(note, (fm) => {
    for (const [key, value] of Object.entries(fields)) {
      if (value === null) delete fm[key];
      else fm[key] = value;
    }
  });
}

/**
 * Adds a reading list of the title notes tagged `e2e-list`, from `from` to `by`, with a titles widget on each
 * dashboard, or takes both away when `from` is empty.
 */
async function readingList(from: string, by: string): Promise<void> {
  type Plugin = {
    settings: {
      libraryCollections: { id: string }[];
      libraryDashboards: { widgets: { id: string }[] }[];
    };
    saveSettings(): Promise<void>;
  };
  const app = (
    window as unknown as {
      app: {
        plugins: { plugins: Record<string, Plugin> };
        workspace: { getLeavesOfType(t: string): { view: { refresh?: () => void } }[] };
      };
    }
  ).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  const { settings } = plugin;
  settings.libraryCollections = settings.libraryCollections.filter((c) => c.id !== 'e2e-list');
  for (const dashboard of settings.libraryDashboards) {
    dashboard.widgets = dashboard.widgets.filter((w) => w.id !== 'e2e-list-widget');
  }
  if (from) {
    const rules = [{ field: 'file.tag', op: 'is', value: 'e2e-list' }];
    const list = { id: 'e2e-list', name: 'E2E list', ruleSets: [{ match: 'all', rules }], readingGoal: { from, by } };
    settings.libraryCollections.push(list);
    const widget = { id: 'e2e-list-widget', kind: 'titles', collection: 'e2e-list', view: 'list', enabled: true };
    for (const dashboard of settings.libraryDashboards) dashboard.widgets.unshift(widget);
  }
  await plugin.saveSettings();
  for (const leaf of app.workspace.getLeavesOfType('orbis-library')) leaf.view.refresh?.();
}

/** The reading list line under a Library widget's heading, once it shows `want`, or what it shows at the end. */
async function libraryListLine(want: string, timeoutMs: number): Promise<string> {
  const started = Date.now();
  for (;;) {
    const text = document.querySelector('.orbis-library .orbis-library-list-goal')?.textContent ?? '';
    if (text.includes(want) || Date.now() - started > timeoutMs) return text;
    await new Promise((r) => setTimeout(r, 250));
  }
}

/** A day `days` from today, as reading history writes it. */
function dayFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Chooses `value` in the settings dropdown with the accessible name `label`, and answers what it then shows. */
async function chooseInList(label: string, value: string): Promise<string | null> {
  const app = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app;
  const doc = app.setting.activeTab?.containerEl?.ownerDocument;
  const select = [...(doc?.querySelectorAll<HTMLSelectElement>('select') ?? [])].find(
    (el) => el.offsetParent !== null && el.getAttribute('aria-label') === label
  );
  if (!select) return null;
  select.value = value;
  select.dispatchEvent(new Event('change'));
  await new Promise((r) => setTimeout(r, 300));
  return select.value;
}

/** Today's goals entry from the settings, or null with none from today. */
function goalEntryToday(): Record<string, unknown> | null {
  const plugin = (
    window as unknown as {
      app: { plugins: { plugins: Record<string, { settings: { historyGoals: Record<string, unknown>[] } }> } };
    }
  ).app.plugins.plugins['orbis-reader'];
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const today = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return plugin.settings.historyGoals.find((g) => g.from === today) ?? null;
}

/** Writes this device's rollup with `sec` seconds of reading in `bookPath` on each day that many days ago. */
async function seedPastDays(bookPath: string, title: string, daysAgo: number[], sec: number): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        loadLocalStorage(key: string): string | null;
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            mkdir(p: string): Promise<void>;
            write(p: string, data: string): Promise<void>;
          };
        };
      };
    }
  ).app;
  const id = app.loadLocalStorage('orbis-device-id') ?? 'e2edevice';
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateOf = (back: number) => {
    const d = new Date();
    d.setDate(d.getDate() - back);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const totals = { readSec: sec, listenSec: 0, words: 0, chapters: 0 };
  const days: Record<string, unknown> = {};
  for (const back of daysAgo) days[dateOf(back)] = { ...totals, books: { [bookPath]: totals } };
  const rollup = {
    version: 1,
    deviceId: id,
    deviceName: '',
    built: Date.now(),
    days,
    books: {
      [bookPath]: {
        title,
        readSec: sec * daysAgo.length,
        listenSec: 0,
        words: 0,
        lastRead: dateOf(Math.min(...daysAgo)),
        orbis: { mtime: Date.now() },
      },
    },
  };
  for (const folder of ['!orbis-data', '!orbis-data/sync']) {
    if (!(await app.vault.adapter.exists(folder))) await app.vault.adapter.mkdir(folder);
  }
  await app.vault.adapter.write(`!orbis-data/sync/orbis-history.${id}.json`, JSON.stringify(rollup));
}

/** Where this device's file of marked rest days is, found by name, or null when there is none. */
function restFilePath(): string | null {
  const app = (
    window as unknown as {
      app: { loadLocalStorage(key: string): string | null; vault: { getFiles(): { name: string; path: string }[] } };
    }
  ).app;
  const name = `orbis-rest-days.${app.loadLocalStorage('orbis-device-id') ?? 'e2edevice'}.json`;
  return app.vault.getFiles().find((f) => f.name === name)?.path ?? null;
}

/** The Mark rest days dialog, found by its title, or null while it isn't open. */
function restDialog(): HTMLElement | null {
  return (
    [...document.querySelectorAll<HTMLElement>('.modal')].find((m) =>
      m.querySelector('.orbis-dialog-title')?.textContent?.includes('Mark rest days')
    ) ?? null
  );
}

/**
 * The room each date field in the Mark rest days dialog has before its date on Android, in widths of its text. The
 * calendar icon there is one wide, with a few pixels before it.
 */
function dateFieldRoom(): number[] {
  const had = document.body.classList.contains('is-android');
  document.body.classList.add('is-android');
  const room = [...document.querySelectorAll<HTMLElement>('.modal input[type=date]')].map((field) => {
    const style = getComputedStyle(field);
    return Number.parseFloat(style.paddingInlineStart) / Number.parseFloat(style.fontSize);
  });
  if (!had) document.body.classList.remove('is-android');
  return room;
}

/**
 * The reading history view at `width`: the least room between a row's name and its value, and the room above **Mark
 * rest days**, in pixels.
 */
function streakRoom(width: number): { between: number; above: number } {
  const panels = [...document.querySelectorAll<HTMLElement>('.orbis-history-panel')];
  const panel = panels.find((p) => !p.closest('.orbis-data-view'));
  if (!panel) return { between: -1, above: -1 };
  const had = panel.style.width;
  panel.style.width = `${width}px`;
  const between = [...panel.querySelectorAll('.orbis-stats-row')].map((r) => {
    const [label, value] = [...r.children].map((c) => c.getBoundingClientRect());
    return value.left - label.right;
  });
  const button = panel.querySelector('[data-orbis-focus="rest-days"]');
  const line = button?.parentElement?.previousElementSibling;
  const above = button && line ? button.getBoundingClientRect().top - line.getBoundingClientRect().bottom : -1;
  panel.style.width = had;
  return { between: Math.min(...between), above };
}

/** Types the first and last dates into the Mark rest days dialog. Answers whether Mark can be selected then. */
function fillRestRange(first: string, last: string): boolean {
  const modal = [...document.querySelectorAll<HTMLElement>('.modal')].find((m) =>
    m.querySelector('.orbis-dialog-title')?.textContent?.includes('Mark rest days')
  );
  const fields = [...(modal?.querySelectorAll<HTMLInputElement>('input[type=date]') ?? [])];
  [first, last].forEach((value, i) => {
    const field = fields[i];
    if (!field) return;
    field.value = value;
    field.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const mark = [...(modal?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find((b) => b.textContent === 'Mark');
  return fields.length === 2 && !!mark && !mark.disabled;
}

/** Selects a button in the Mark rest days dialog by its text, or by its accessible name. Answers whether it was there. */
function selectInRestDialog(label: string): boolean {
  const modal = [...document.querySelectorAll<HTMLElement>('.modal')].find((m) =>
    m.querySelector('.orbis-dialog-title')?.textContent?.includes('Mark rest days')
  );
  const button = [...(modal?.querySelectorAll<HTMLButtonElement>('button') ?? [])].find(
    (b) => b.textContent === label || b.getAttribute('aria-label') === label
  );
  button?.click();
  return !!button;
}

/** The days the Mark rest days dialog lists as marked, as it names them. */
function restDialogList(): string[] {
  const modal = [...document.querySelectorAll<HTMLElement>('.modal')].find((m) =>
    m.querySelector('.orbis-dialog-title')?.textContent?.includes('Mark rest days')
  );
  return [...(modal?.querySelectorAll('.orbis-rest-days-list .setting-item-name') ?? [])].map(
    (n) => n.textContent ?? ''
  );
}

/** Selects a button in the reading history view by its text. Answers whether there was one. */
function selectInHistoryView(label: string): boolean {
  const button = [...document.querySelectorAll<HTMLButtonElement>('.orbis-history-panel button')].find(
    (b) => b.textContent === label
  );
  button?.click();
  return !!button;
}

/** Whether the ribbon has the reading history view's icon, selecting it first when `select` is true. */
function historyRibbon(select: boolean): boolean {
  const icon = document.querySelector<HTMLElement>('.side-dock-ribbon-action[aria-label="Open reading history"]');
  if (select) icon?.click();
  return !!icon;
}

/**
 * What in Orbis's views has a `title`, which the browser draws as its own tooltip, at the pointer, where the Tooltip
 * distance setting can't move it. Orbis uses Obsidian's tooltip instead (`tooltip-gap.ts`), so this should be empty.
 */
function orbisTitles(): string[] {
  return [...document.querySelectorAll<HTMLElement>('.workspace-leaf-content[data-type^="orbis"] [title]')].map(
    (el) => `${el.className}: ${el.getAttribute('title')}`
  );
}

/** Whether the reading history view is open, once it is or when the time is up. */
async function historyViewOpen(timeoutMs: number): Promise<boolean> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(type: string): unknown[] } } }).app;
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (app.workspace.getLeavesOfType('orbis-history').length) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

/**
 * With the page dressed as a phone with Obsidian's bar floating, how far above the bottom of the view its content ends
 * once scrolled all the way down, and how much of that the bar covers.
 */
async function endOfPageOnPhone(type: string): Promise<{ clear: number; bar: number } | null> {
  const { workspace } = (
    window as unknown as {
      app: { workspace: { getLeavesOfType(type: string): unknown[]; revealLeaf(leaf: unknown): Promise<void> } };
    }
  ).app;
  await workspace.revealLeaf(workspace.getLeavesOfType(type)[0]);
  await new Promise((r) => setTimeout(r, 300));
  const view = document.querySelector<HTMLElement>(`.workspace-leaf-content[data-type="${type}"] .view-content`);
  const last = view?.lastElementChild;
  if (!view || !last) return null;
  const phone = ['is-mobile', 'is-phone', 'is-floating-nav'].filter((c) => !document.body.classList.contains(c));
  document.body.classList.add(...phone);
  // A phone shows only the pane marked visible, which a desktop marks none of.
  const panes: Element[] = [];
  for (let el: Element | null = view; el; el = el.parentElement) {
    if (el.matches('.workspace-split, .workspace-tabs') && !el.matches('.mod-visible')) panes.push(el);
  }
  for (const el of panes) el.classList.add('mod-visible');
  // Tall enough to scroll, however little the test vault holds.
  const tall = document.createElement('div');
  tall.style.height = '3000px';
  view.prepend(tall);
  view.scrollTop = view.scrollHeight;
  const probe = document.createElement('div');
  probe.style.cssText = 'position: absolute; height: var(--view-bottom-spacing)';
  view.append(probe);
  const bar = probe.offsetHeight;
  const clear = view.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom;
  probe.remove();
  tall.remove();
  for (const el of panes) el.classList.remove('mod-visible');
  document.body.classList.remove(...phone);
  return { clear, bar };
}

/**
 * The open book's ⋯ menu, as each item's title and icon, from the view's own `onPaneMenu` with a stand-in menu that
 * records them. A stand-in rather than the real menu: on a Mac with native menus there is nothing in the page to read.
 */
function bookMenuItems(): Array<{ title: string; icon: string }> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(type: string): Array<{ view: unknown }> } } })
    .app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { onPaneMenu(menu: unknown, source: string): void }
    | undefined;
  const items: Array<{ title: string; icon: string }> = [];
  const textOf = (v: unknown) => (typeof v === 'string' ? v : ((v as Node | null)?.textContent ?? ''));
  const newItem = (): unknown => {
    const rec = { title: '', icon: '' };
    items.push(rec);
    const item: unknown = new Proxy(
      {},
      {
        get: (_t, key) => (arg: unknown) => {
          if (key === 'setTitle') rec.title = textOf(arg);
          if (key === 'setIcon') rec.icon = textOf(arg);
          return item;
        },
      }
    );
    return item;
  };
  const menu: unknown = new Proxy(
    {},
    {
      get: (_t, key) => (arg: unknown) => {
        if (key === 'addItem') (arg as (item: unknown) => void)(newItem());
        return menu;
      },
    }
  );
  view?.onPaneMenu(menu, 'more-options');
  return items;
}

/** Opens the book with its location index up, and answers what the progress chip shows. */
async function openBookChip(page: Page): Promise<string> {
  await page.run(openBook, BOOK, 20000);
  await dismissDialogs(page);
  expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
  return (await page.run(readerShows)).chip;
}

/**
 * Leaves the book closed in the middle of its longest chapter. A page with a chapter's end on it counts as a session
 * once it has been up for half a second, so a test that counts sessions would depend on how fast it runs.
 */
async function leaveInMidChapter(page: Page): Promise<void> {
  await openBookChip(page);
  const [longest] = (await page.run(chaptersNow)).sort((a, b) => b.last - b.first - (a.last - a.first));
  expect(!!longest, 'the book has no chapters');
  await page.run(goToLocation, String(Math.round((longest.first + longest.last) / 2)));
  await page.run(closeEveryTab);
  await sleep(500);
}

/** Steps the progress chip on to the Today mode, and answers what it shows there. */
async function chipToToday(page: Page, from: string): Promise<string> {
  let chip = from;
  for (let i = 0; i < 12 && !chip.startsWith('⏱'); i++) {
    await page.run(tapProgressChip);
    chip = (await page.run(readerShows)).chip;
  }
  return chip;
}

/** Steps the progress chip back to what it showed, through the chip, so this device's cached settings follow. */
async function chipBack(page: Page, was: string): Promise<void> {
  for (let i = 0; i < 12 && was; i++) {
    const now = await page.run(readerShows).catch(() => null);
    if (!now || now.chip === was) break;
    await page.run(tapProgressChip);
  }
}

const STEM = 'annotation-workhorse.epub';
const ORBIS = 'fixtures/!orbis-data/annotation-workhorse.epub.orbis';
const NOTE = 'fixtures/library/Annotation Workhorse.md';
const SECOND_NOTE = 'fixtures/library/First Open.md';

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
    name: 'the ribbon opens reading history, the book menu sets a finish-by date, and Reading sessions opens the view',
    timeoutMs: 90_000,
    async run({ page }) {
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      const setupWas = await page.run(pluginSettingNow, 'librarySetupDone');
      await page.run(setHistoryEnabled, true);
      try {
        expect(await page.run(historyRibbon, true), 'there is no reading history icon on the ribbon');
        expect(await page.run(historyViewOpen, 5000), 'the ribbon icon did not open the view');
        const inView = await page.run(orbisTitles);
        expect(inView.length === 0, `browser tooltips in the reading history view: ${JSON.stringify(inView)}`);
        await page.run(closeEveryTab);

        await page.run(setPluginSetting, 'libraryEnabled', false);
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        const menu = await page.run(bookMenuItems);
        const titles = menu.map((i) => i.title);
        const at = titles.indexOf('Show reading data');
        expect(
          titles[at + 1] === 'Set a finish-by date…' && titles[at + 2] === 'Mark as finished',
          `the book menu: ${JSON.stringify(titles)}`
        );
        expect(
          menu.slice(at + 1, at + 3).every((i) => i.icon === 'calendar-clock'),
          `the icons: ${JSON.stringify(menu)}`
        );
        expect(!titles.includes('Open reading history'), 'the book menu opens the view of all your reading');

        await page.run(setPluginSetting, 'librarySetupDone', true);
        await page.run(setPluginSetting, 'libraryEnabled', true);
        const withLibrary = (await page.run(bookMenuItems)).map((i) => i.title);
        expect(
          withLibrary.includes('Set a finish-by date…') && !withLibrary.includes('Mark as finished'),
          `with the Library on: ${JSON.stringify(withLibrary)}`
        );
        expect(withLibrary.includes('Set reading status…'), `no Set reading status…: ${JSON.stringify(withLibrary)}`);

        expect(await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'), 'no reading data');
        const data = await page.run(readingDataText, 'Reading sessions', 10000);
        expect(data.includes('Reading sessions'), `no Reading sessions section: ${data}`);
        // The reader, with its progress chip, and the reading data, both open now.
        const inBook = await page.run(orbisTitles);
        expect(inBook.length === 0, `browser tooltips in the reader or the reading data: ${JSON.stringify(inBook)}`);
        expect(await page.run(selectInHistoryView, 'Open reading history'), 'no Open reading history in the section');
        expect(await page.run(historyViewOpen, 5000), 'Open reading history did not open the view');
      } finally {
        await page.run(closeEveryTab);
        await page.run(setHistoryEnabled, false);
        // The Library as it was. Left on, with its setup done, the tests after this one found the settings changed.
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(setPluginSetting, 'librarySetupDone', setupWas);
      }
      expect(!(await page.run(historyRibbon, false)), 'the ribbon icon is still there with reading history off');
      await page.run(openBook, BOOK, 20000);
      const off = (await page.run(bookMenuItems)).map((i) => i.title);
      await page.run(closeEveryTab);
      expect(!off.includes('Set a finish-by date…'), `the book menu with reading history off: ${JSON.stringify(off)}`);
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
        // A fresh page, read: long enough for any page of this book at 2,000 words a minute.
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
        expect(await page.run(windowFocused), NO_FOCUS);
        expect(readSec >= 20, `only ${readSec} s counted in 25 s of reading`);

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
    name: 'the daily streak rest days dialog saves the days checked as one change dated today',
    async run({ page }) {
      await page.run(resetHistoryGoals);
      await page.run(setHistoryEnabled, true);
      try {
        expect(await page.run(openHistorySettings), 'there is no Reading streaks and goals row on the settings tab');
        const before = await page.run(rowDesc, 'Daily streak rest days');
        expect(before === 'No rest days', `the row started with "${before}"`);
        expect(await page.run(openRestDays), 'Choose opened no rest days dialog');
        const missing = await page.run(checkRestDays, ['Saturday', 'Sunday']);
        expect(missing === null, `the dialog has no box for ${missing}`);
        expect(await page.responsive(5000), 'Obsidian stopped answering after the boxes were checked');
        expect(await page.run(selectInRestDays, 'Save'), 'the dialog has no Save');
        expect(await page.responsive(5000), 'Obsidian stopped answering after Save');
        await sleep(300);
        const now = await page.run(historySettingsNow);
        const rest = (now.goals as unknown as { restDays?: string[] }[])[0]?.restDays;
        expect(
          now.goals.length === 1 && JSON.stringify(rest) === JSON.stringify(['sunday', 'saturday']),
          `the goals are ${JSON.stringify(now.goals)}`
        );
        const desc = await page.run(rowDesc, 'Daily streak rest days');
        expect(desc === 'Saturday and Sunday' || desc === 'Sunday and Saturday', `the row shows "${desc}"`);
      } finally {
        await page.run(closeSettings);
        await page.run(resetHistoryGoals);
        await page.run(setHistoryEnabled, false);
      }
    },
  },
  {
    name: 'with no goal the Today mode shows the minutes read today',
    timeoutMs: 90_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      await page.run(setGoals, {});
      // 4 min 10 s read earlier today in another book.
      await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 250);
      await page.run(setHistoryEnabled, true);
      let chipWas = '';
      try {
        chipWas = await openBookChip(page);
        const chip = await chipToToday(page, chipWas);
        expect(/^⏱ \d+ min today$/.test(chip), `with no goal the Today mode shows "${chip}"`);
      } finally {
        await chipBack(page, chipWas);
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'Toggle today as a rest day marks and unmarks today, and Mark rest days marks a range, lists it and unmarks a day',
    timeoutMs: 90_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const pathWas = await page.run(restFilePath);
      const textWas = pathWas ? await page.run(fileText, pathWas) : null;
      if (pathWas) await page.run(restoreFile, pathWas, null);
      // Some time today, so the view shows its streaks and their button.
      await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 250);
      await page.run(setHistoryEnabled, true);
      try {
        await dismissDialogs(page);
        await sleep(1500);
        const today = await page.run(todayKey);
        expect(
          await page.run(runCommand, 'orbis-reader:orbis-mark-rest-today'),
          'Toggle today as a rest day did not run'
        );
        expect(await page.run(noticeShown, 'Today marked as a rest day.', 5000), 'no notice for today');
        const offered = async () =>
          (await page.run(orbisCommands)).some((c) => c.id === 'orbis-reader:orbis-mark-rest-today');
        expect(await offered(), 'Toggle today as a rest day is not offered with today marked');
        const path = await page.run(restFilePath);
        expect(path !== null, 'no file of rest days was written');
        expect(await page.run(fileContains, path ?? '', `"${today}"`, 5000), 'today is not in the file');
        // Again takes the mark off, and once more puts it back for the dialog below.
        await page.run(runCommand, 'orbis-reader:orbis-mark-rest-today');
        expect(
          await page.run(noticeShown, 'Today is no longer marked as a rest day.', 5000),
          'no notice for today unmarked'
        );
        await page.run(runCommand, 'orbis-reader:orbis-mark-rest-days');
        await sleep(300);
        expect((await page.run(restDialogList)).length === 0, 'today is still listed after it was unmarked');
        await page.run(selectInRestDialog, 'Done');
        await page.run(runCommand, 'orbis-reader:orbis-mark-rest-today');
        await sleep(1000);

        expect(await page.run(runCommand, 'orbis-reader:orbis-mark-rest-days'), 'Mark rest days did not run');
        await sleep(300);
        expect((await page.run(restDialog)) !== null, 'the Mark rest days dialog did not open');
        expect((await page.run(restDialogList)).length === 1, 'the dialog does not list today');
        const room = await page.run(dateFieldRoom);
        expect(room.length === 2 && room.every((n) => n > 1.5), `on Android the icon covers the date: ${room}`);
        expect(
          !(await page.run(fillRestRange, await page.run(dayFromToday, -400), today)),
          'Mark could be selected for more than a year of days'
        );
        expect(
          await page.run(fillRestRange, await page.run(dayFromToday, 2), await page.run(dayFromToday, 4)),
          'Mark could not be selected for three days'
        );
        expect(await page.run(selectInRestDialog, 'Mark'), 'no Mark');
        expect(await page.run(noticeShown, '3 days marked as rest days.', 5000), 'no notice for three days');
        await sleep(300);
        const listed = await page.run(restDialogList);
        expect(listed.length === 4, `the dialog lists ${listed.length} days, not 4: ${listed.join(', ')}`);
        expect(await page.run(selectInRestDialog, `Unmark ${listed[0]}`), `no Unmark for ${listed[0]}`);
        expect(await page.run(noticeShown, '1 rest day unmarked.', 5000), 'no notice for one day unmarked');
        await sleep(300);
        expect((await page.run(restDialogList)).length === 3, 'the day unmarked is still listed');
        expect(await page.run(selectInRestDialog, 'Done'), 'no Done');
        await sleep(300);
        await page.run(runCommand, 'orbis-reader:orbis-mark-rest-today');
        await page.run(noticeShown, 'Today marked as a rest day.', 5000);

        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        const text = await page.run(historyViewText, 'Mark rest days', 5000);
        expect(text.includes('Mark rest days'), `the view has no Mark rest days: ${text}`);
        expect(await page.run(selectInHistoryView, 'Mark rest days'), 'no Mark rest days button');
        await sleep(300);
        expect((await page.run(restDialogList)).length === 4, 'the view’s button did not open the dialog with 4 days');
        await page.run(selectInRestDialog, 'Done');
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        const pathNow = await page.run(restFilePath);
        if (pathNow) await page.run(restoreFile, pathNow, null);
        if (pathWas) await page.run(restoreFile, pathWas, textWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'the settings page sets a books goal from its two lists and the weekly streak’s days, each from today',
    timeoutMs: 60_000,
    async run({ page }) {
      await page.run(resetHistoryGoals);
      await page.run(setHistoryEnabled, true);
      try {
        expect(await page.run(openHistorySettings), 'there is no Reading streaks and goals row on the settings tab');
        expect((await page.run(chooseInList, 'Finished books, how often', 'year')) === 'year', 'no a year for books');
        expect((await page.run(chooseInList, 'Finished books, how many', '12')) === '12', 'no 12 books');
        let entry = await page.run(goalEntryToday);
        const books = (e: typeof entry) => JSON.stringify((e as { books?: unknown } | null)?.books);
        expect(books(entry) === '{"week":0,"month":0,"year":12}', `books a year not saved: ${books(entry)}`);
        expect(
          (await page.run(chooseInList, 'Finished books, how often', 'month')) === 'month',
          'no a month for books'
        );
        entry = await page.run(goalEntryToday);
        expect(books(entry) === '{"week":0,"month":12,"year":0}', `the goal did not move to a month: ${books(entry)}`);
        expect((await page.run(chooseInRow, 'Weekly streak minimum active days', '3')) === '3', 'no 3 days a week');
        entry = await page.run(goalEntryToday);
        const need = (entry as { weekStreakDays?: unknown } | null)?.weekStreakDays;
        expect(need === 3, `the weekly streak's days were not saved: ${String(need)}`);
      } finally {
        await page.run(closeSettings);
        await page.run(setHistoryEnabled, false);
        await page.run(resetHistoryGoals);
      }
    },
  },
  {
    name: 'a goal set 20 days ago shows its streak and hit rate in the view, and the bests show the longest streak',
    timeoutMs: 60_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      // 10 minutes on each of the last 10 days but the third: 7 days in a row, a miss, then 2 more.
      await page.run(seedPastDays, 'fixtures/cafe-and-co.epub', 'Café sample', [10, 9, 8, 7, 6, 5, 4, 2, 1], 600);
      await page.run(setGoals, { 'minutes.day': 5 }, 20);
      await page.run(setHistoryEnabled, true);
      try {
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        const text = await page.run(historyViewText, '9 of the last 20 days', 5000);
        expect(
          text.includes('Daily reading goal met9 of the last 20 days'),
          `no hit rate of 9 of the last 20 days: ${text}`
        );
        // The longest daily streak is in the bests alone.
        expect(text.includes('Daily streak2 daysWeekly streak'), `no daily streak of 2 by itself: ${text}`);
        expect(
          text.includes('Daily reading goal streak2 days longest 7 days'),
          `no goal streak of 2, longest 7: ${text}`
        );
        expect(text.includes('Longest daily streak7 days'), `no best of 7 days: ${text}`);
        // Narrower than a phone, so the weekly streak's days have to wrap.
        const room = await page.run(streakRoom, 220);
        expect(room.between >= 11, `a value is ${room.between}px from its name`);
        expect(room.above >= 11, `Mark rest days is ${room.above}px below the line above it`);
        // The book rows have no fill until hovered, their titles are in the link color, and Most-read book opens.
        const look = await page.run(bookLinks, 'fixtures/cafe-and-co.epub');
        expect(look.bg === 'rgba(0, 0, 0, 0)', `a book row has the background ${look.bg}`);
        expect(look.title === look.link, `a book title is ${look.title}, not the link color ${look.link}`);
        expect(look.opened, 'Most-read book did not open the book');
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'reading history settings set the daily goal from today and the idle cut-off on this device',
    async run({ page }) {
      await page.run(setHistoryEnabled, true);
      try {
        expect(await page.run(openHistorySettings), 'there is no Reading streaks and goals row on the settings tab');
        // Each group opens with its sentence, drawn as a row of its own.
        const rows = await page.run(settingsRowsShown);
        for (const lead of ['Track the days and weeks when you read', 'Set reading targets to stay motivated']) {
          expect(
            rows.some((r) => r.startsWith(lead)),
            `no row says "${lead}…": ${JSON.stringify(rows.slice(0, 6))}`
          );
        }
        expect((await page.run(chooseInRow, 'Daily', '30')) === '30', 'Daily did not take 30');
        expect((await page.run(chooseInRow, 'Pause when idle', '45')) === '45', 'Pause when idle did not take 45');
        const now = await page.run(historySettingsNow);
        expect(
          now.goals.length === 1 && now.goals[0]?.minutes.day === 30,
          `the goals are ${JSON.stringify(now.goals)}`
        );
        expect(now.cutoff === 45, `this device's cut-off is ${JSON.stringify(now.cutoff)}`);
      } finally {
        // Back through the page, which is what clears this device's cached settings too.
        await page.run(chooseInRow, 'Pause when idle', '120');
        await page.run(closeSettings);
        await page.run(resetHistoryGoals);
        await page.run(setHistoryEnabled, false);
      }
    },
  },
  {
    name: 'reading history shows today in the indicator and its view with the Library off, and notices the goal once',
    timeoutMs: 180_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setDailyGoal, 5);
      // 4 min 10 s read earlier today in another book: a minute more here meets the goal, after the chip is read.
      await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 250);
      await page.run(setHistoryEnabled, true);
      let chipWas = '';
      try {
        chipWas = await openBookChip(page);
        let chip = await chipToToday(page, chipWas);
        expect(/^⏱ 4 of 5 min today$/.test(chip), `the Today mode shows "${chip}"`);

        expect(await page.run(windowFocused), NO_FOCUS);
        expect(await page.run(noticeShown, 'Daily reading goal met', 90_000), 'no notice when the goal was met');
        // It stays longer than Obsidian's own 4 seconds, which are easily missed while reading.
        await sleep(6000);
        expect(await page.run(noticeShown, 'Daily reading goal met', 100), 'the notice was gone within 6 seconds');
        chip = (await page.run(readerShows)).chip;
        expect(/^⏱ 5 of 5 min today ✓$/.test(chip), `after the goal the Today mode shows "${chip}"`);

        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the command did not run');
        const text = await page.run(historyViewText, 'Café sample', 5000);
        expect(text.includes('Daily reading goal'), `the view has no daily goal: ${text}`);
        expect(text.includes('Café sample'), `the view does not list the book read earlier: ${text}`);
        expect(text.includes('Daily reading goal streak'), `no goal streak: ${text}`);
      } finally {
        await chipBack(page, chipWas);
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setDailyGoal, 0);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'a finish-by date shows in the reading data, and a session removed leaves the totals',
    timeoutMs: 120_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await leaveInMidChapter(page);
      // Two sessions earlier today, before the switch goes on, so turning it on builds the rollup from them.
      const seeded = await page.run(seedHistoryFile, BOOK);
      await page.run(setHistoryEnabled, true);
      let chipWas = '';
      try {
        chipWas = await openBookChip(page);

        expect(await page.run(runCommand, 'orbis-reader:orbis-set-finish-by'), 'the command did not run');
        const date = await page.run(fillFinishBy, 10);
        expect(date !== null, 'the finish-by dialog did not open');
        const orbis = (await page.run(jsonWhen, ORBIS, `j.finishBy === ${JSON.stringify(date)}`, 5000)) as {
          finishBy?: string;
        } | null;
        expect(orbis?.finishBy === date, `the .orbis file has finishBy ${JSON.stringify(orbis?.finishBy)}`);

        expect(await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'), 'no reading data');
        const text = await page.run(readingDataText, 'Sessions by day', 10000);
        expect(/Finish by.*(min a day|Gathering data)/.test(text), `no finish-by goal: ${text}`);
        expect(text.includes('15 min'), `the book's total is not 15 min: ${text}`);
        expect(/Reading sessions2/.test(text), `Reading sessions does not count its 2 sessions: ${text}`);
        const order = (await page.run(dataOrder)).join(' ');
        expect(order.startsWith('heading table chapters-read history line contents'), `the parts are: ${order}`);
        const today = await page.run(todayKey);
        expect((await page.run(openFolds, ['history'])) === 1, 'no Reading sessions section');
        const last = await page.run(
          () => document.querySelector('.orbis-data-view .orbis-history-panel')?.lastElementChild?.textContent
        );
        expect(last === 'Open reading history', `Reading sessions ends with: ${last}`);
        // A closed day is one short row, not a square: the year calendar's day class once made it one.
        const closedDay = await page.run(firstDayHeight);
        expect(closedDay > 0 && closedDay < 100, `a closed day is ${closedDay}px tall`);
        expect((await page.run(openFolds, [`history-day:${today}`])) === 1, 'no day for today');

        const newest = await page.run(
          () => document.querySelector('.orbis-data-view .orbis-history-session .orbis-history-book-title')?.textContent
        );
        expect(/\d · 5 min$|M · 5 min$/.test(newest ?? ''), `the newest session's first line is: ${newest}`);

        // The newest session, of 5 minutes, goes: the .orbis file names it and the rollup leaves it out.
        expect(await page.run(removeAfterAsking, SESSION_REMOVE), 'there was no session to remove, or no dialog asked');
        const key = `${seeded.id}@${seeded.starts[1]}`;
        const after = (await page.run(
          jsonWhen,
          ORBIS,
          `(j.historyRemoved ?? []).includes(${JSON.stringify(key)})`,
          5000
        )) as {
          historyRemoved?: string[];
        } | null;
        expect(
          after?.historyRemoved?.includes(key) === true,
          `historyRemoved is ${JSON.stringify(after?.historyRemoved)}`
        );
        const rollupPath = `!orbis-data/sync/orbis-history.${seeded.id}.json`;
        const rollup = (await page.run(
          jsonWhen,
          rollupPath,
          `j.books[${JSON.stringify(BOOK)}]?.readSec === 600`,
          8000
        )) as {
          books?: Record<string, { readSec: number }>;
        } | null;
        expect(rollup?.books?.[BOOK]?.readSec === 600, `the rollup has ${JSON.stringify(rollup?.books?.[BOOK])}`);
        await sleep(2000);
        const redrawn = await page.run(readingDataText, 'Sessions by day', 5000);
        expect(!redrawn.includes('15 min'), `the reading data still counts the session: ${redrawn}`);
        // The redraw kept Reading sessions and the day open, with focus on the session left.
        const kept = await page.run(foldsAndFocus, 3000);
        expect(
          kept.open.includes('history') && kept.open.includes(`history-day:${today}`),
          `the folds open after the redraw: ${JSON.stringify(kept.open)}`
        );
        expect(
          kept.focus === `history:remove:${seeded.id}@${seeded.starts[0]}`,
          `focus after the redraw is on ${kept.focus}`
        );

        // The view's Finish by section works the goal out from the book's files, as the reading data does.
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        const view = await page.run(historyViewText, 'min a day to', 8000);
        const section = view.slice(view.indexOf('Finish by'));
        expect(/(\d+ min a day to |Gathering data…)/.test(section), `the Finish by section shows: ${section}`);
      } finally {
        for (let i = 0; i < 14 && chipWas; i++) {
          const now = await page.run(readerShows).catch(() => null);
          if (!now || now.chip === chipWas) break;
          await page.run(tapProgressChip);
        }
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'before any reading the view shows a goal at 0 and the Finish by section, which drops a date cleared',
    timeoutMs: 60_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      await page.run(setGoals, { 'minutes.day': 30 });
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(saveFinishBy, BOOK, 10);
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        const text = await page.run(historyViewText, 'annotation-workhorse', 8000);
        expect(text.includes('Nothing counted yet'), `the view counts reading already: ${text}`);
        expect(text.includes('Daily reading goal0 min of 30 min'), `no daily goal at 0: ${text}`);
        expect(
          /Finish byannotation-workhorse(\d+ min a day to |Finish by )/.test(text),
          `no book in the Finish by section: ${text}`
        );
        // Change beside the book opens the dialog at its date. A new date saved records today as the day it was set.
        const set = await page.run(saveFinishBy, BOOK, 10);
        expect((await page.run(changeInView, BOOK)) === set, 'Change did not open the dialog at the book’s date');
        const moved = await page.run(fillFinishBy, 20);
        const today = await page.run(todayKey);
        const saved = (await page.run(jsonWhen, ORBIS, `j.finishBy === ${JSON.stringify(moved)}`, 5000)) as {
          finishBy?: string;
          finishSet?: string;
        } | null;
        expect(saved?.finishSet === today, `the goal was set on ${saved?.finishSet}, not today`);

        await page.run(saveFinishBy, BOOK, null);
        let after = text;
        for (let i = 0; i < 20 && after.includes('annotation-workhorse'); i++) {
          await sleep(250);
          after = await page.run(historyViewText, '', 0);
        }
        expect(
          !after.includes('annotation-workhorse'),
          `the book is still listed after its date was cleared: ${after}`
        );
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'the Library shows a reading history widget while reading history is on, and keeps it current',
    timeoutMs: 90_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      const setupWas = await page.run(pluginSettingNow, 'librarySetupDone');
      await page.run(setPluginSetting, 'librarySetupDone', true);
      await page.run(setPluginSetting, 'libraryEnabled', true);
      await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 600);
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(historyWidget, true);
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-the-library'), 'the Library did not open');
        const first = await page.run(libraryHistory, 'Café sample', 10_000);
        expect(first !== null, 'the Library has no reading history widget');
        expect(first?.text.startsWith('Reading history') === true, `the widget's heading: ${first?.text}`);
        expect(first?.text.includes('10 min') === true, `the widget does not show 10 minutes: ${first?.text}`);

        // More reading synced in: the widget follows, without the page being drawn again.
        await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 900);
        const next = await page.run(libraryHistory, '15 min', 10_000);
        expect(next?.text.includes('15 min') === true, `the widget did not follow the totals: ${next?.text}`);
        expect(next?.same === true, 'the Library was drawn again for a change in the totals');

        // Off, and the widget goes with nothing in its place.
        await page.run(setHistoryEnabled, false);
        await sleep(1500);
        expect((await page.run(libraryHistory, '', 0)) === null, 'the widget is still there with reading history off');
      } finally {
        await page.run(historyWidget, false);
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(setPluginSetting, 'librarySetupDone', setupWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'a reading history widget shows only the parts chosen for it',
    timeoutMs: 90_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      await page.run(setPluginSetting, 'librarySetupDone', true);
      await page.run(setPluginSetting, 'libraryEnabled', true);
      await page.run(setPluginSetting, 'libraryDashboards', [
        {
          id: 'e2e-parts',
          name: 'Parts',
          widgets: [{ id: 'w', kind: 'history', collection: 'collection-all-titles', view: 'list', enabled: true }],
        },
      ]);
      await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 600);
      await page.run(setHistoryEnabled, true);
      const headings = async (want: string[], what: string) => {
        let shown = await page.run(libraryParts);
        for (let i = 0; i < 20 && shown.headings.join() !== want.join(); i++) {
          await sleep(250);
          shown = await page.run(libraryParts);
        }
        expect(shown.headings.join() === want.join(), `${what}: ${JSON.stringify(shown)}`);
        return shown;
      };
      try {
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-the-library'), 'the Library did not open');
        const all = ['Today', 'Streaks', 'Last 30 days', 'Recently read', 'Personal bests', 'Year in review'];
        await headings(all, 'a widget with nothing chosen does not show every part');

        const desc = await page.run(openWidgetParts, 'Parts');
        expect(desc === 'Reading history', `the widget's row: ${desc}`);
        const before = await page.run(partSwitches, []);
        expect(before.length === 10 && before.every((s) => s.on && !s.disabled), `at first: ${JSON.stringify(before)}`);
        // All but one off: the last one can't be switched off.
        const others = before.map((s) => s.name).filter((name) => name !== 'Streaks');
        const last = (await page.run(partSwitches, [...others, 'Streaks'])).filter((s) => s.on);
        expect(last.length === 1 && last[0].name === 'Streaks' && last[0].disabled, `left on: ${JSON.stringify(last)}`);
        await page.run(partSwitches, ['Year in review'], true);
        await page.run(closeSettings);
        await headings(['Streaks', 'Year in review'], 'the widget does not show the two parts chosen');

        // Parts with nothing to show leave a line, not an empty heading.
        const again = await page.run(openWidgetParts, 'Parts');
        expect(again === 'Reading history · 2 of 10 parts', `the widget's row: ${again}`);
        await page.run(partSwitches, ['Reading lists', 'Streaks', 'Year in review'], true);
        await page.run(closeSettings);
        const none = await headings([], 'the widget still shows a part');
        expect(none.empty.startsWith('Nothing to show yet'), `with nothing to show: ${JSON.stringify(none)}`);
      } finally {
        await page.run(closeSettings);
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'reading history adds up the week: a weekly goal in the indicator, its notice once, and the streaks and goal in the view',
    timeoutMs: 150_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      // No daily goal, so the indicator shows the week.
      await page.run(setGoals, { 'minutes.week': 30 });
      // 29 min 40 s read earlier today in another book: a few seconds more here meets the weekly goal.
      await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 29 * 60 + 40);
      await page.run(setHistoryEnabled, true);
      let chipWas = '';
      try {
        chipWas = await openBookChip(page);
        let chip = await chipToToday(page, chipWas);
        expect(/^⏱ 29 min of 30 min this week$/.test(chip), `the Today mode shows "${chip}"`);

        expect(await page.run(windowFocused), NO_FOCUS);
        expect(await page.run(noticeShown, 'Weekly reading goal met', 60_000), 'no notice when the goal was met');
        chip = (await page.run(readerShows)).chip;
        expect(/^⏱ 30 min of 30 min this week ✓$/.test(chip), `after the goal the Today mode shows "${chip}"`);

        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the command did not run');
        const text = await page.run(historyViewText, 'Weekly reading goal', 5000);
        expect(
          text.includes('Reading goals') && text.includes('Weekly reading goal'),
          `the view has no weekly goal: ${text}`
        );
        expect(text.includes('Weekly reading goal streak1 week'), `no weekly goal streak: ${text}`);
        // The streaks apart from goals: today is a day read, and the week has 1 of the 5 days its streak needs.
        expect(text.includes('Daily streak') && text.includes('1 day'), `no daily streak: ${text}`);
        expect(text.includes('Weekly streak') && text.includes('1 of 5 days this week'), `no weekly streak: ${text}`);
      } finally {
        await chipBack(page, chipWas);
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'with only a monthly goal the Today mode shows the month, and a weekly goal takes its place',
    timeoutMs: 90_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      await page.run(setGoals, { 'minutes.month': 120 });
      await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 29 * 60 + 40);
      await page.run(setHistoryEnabled, true);
      let chipWas = '';
      try {
        chipWas = await openBookChip(page);
        const chip = await chipToToday(page, chipWas);
        expect(/^⏱ 29 min of 2 h this month$/.test(chip), `with a monthly goal the Today mode shows "${chip}"`);
        await page.run(setGoals, { 'minutes.month': 120, 'minutes.week': 60 });
        await sleep(1500);
        const week = (await page.run(readerShows)).chip;
        expect(/^⏱ (29|30) min of 1 h this week$/.test(week), `with a weekly goal too it shows "${week}"`);
      } finally {
        await chipBack(page, chipWas);
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'marking a book finished adds the date, meets a books goal, lists it, and follows the Library both ways',
    timeoutMs: 150_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const noteWas = await page.run(fileText, NOTE);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      const setupWas = await page.run(pluginSettingNow, 'librarySetupDone');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setGoals, { 'books.week': 1 });
      await page.run(seedRollup, 'fixtures/cafe-and-co.epub', 'Café sample', 600);
      await page.run(setHistoryEnabled, true);
      const today = await page.run(todayKey);
      const finishedToday = `(j.finished ?? []).includes(${JSON.stringify(today)})`;
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);

        expect(await page.run(runCommand, 'orbis-reader:orbis-mark-finished'), 'the command did not run');
        expect(await page.run(noticeShown, 'Marked as finished today', 5000), 'no notice that it was marked');
        expect(await page.run(noticeShown, 'Weekly books goal met', 5000), 'no notice for the books goal');
        const orbis = (await page.run(jsonWhen, ORBIS, finishedToday, 5000)) as { finished?: string[] } | null;
        expect(orbis?.finished?.includes(today) === true, `the .orbis file has finished ${orbis?.finished}`);
        const id = await page.run(deviceIdNow);
        const rollup = (await page.run(
          jsonWhen,
          `!orbis-data/sync/orbis-history.${id}.json`,
          `(j.books[${JSON.stringify(BOOK)}]?.orbis?.finished ?? []).includes(${JSON.stringify(today)})`,
          8000
        )) as { books?: Record<string, unknown> } | null;
        expect(!!rollup?.books?.[BOOK], `the rollup has no entry for the book: ${JSON.stringify(rollup?.books)}`);
        expect(await page.run(runCommand, 'orbis-reader:orbis-mark-finished'), 'the command did not run again');
        expect(await page.run(noticeShown, 'marked as finished today already', 5000), 'marked twice in a day');

        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        const text = await page.run(historyViewText, 'Finished this year', 5000);
        expect(text.includes('Weekly books goal') && text.includes('1 of 1 book'), `no books goal: ${text}`);
        expect(text.includes('Finished this year'), `no books finished this year: ${text}`);

        // The reading data lists the date, and Remove takes it out of the .orbis file.
        await page.run(openBook, BOOK, 20000);
        expect(await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'), 'no reading data');
        const data = await page.run(readingDataText, 'Finished', 10000);
        expect(data.includes('Finished') && !data.includes('Not yet'), `no date listed: ${data}`);
        expect(await page.run(removeAfterAsking, FINISHED_REMOVE), 'there was no date to remove, or no dialog asked');
        const removed = (await page.run(jsonWhen, ORBIS, `!${finishedToday}`, 5000)) as { finished?: string[] } | null;
        expect(!removed?.finished?.includes(today), `the date is still there: ${removed?.finished}`);

        // With the Library on, marking it finished marks its title note read.
        await page.run(setPluginSetting, 'librarySetupDone', true);
        await page.run(setPluginSetting, 'libraryEnabled', true);
        await page.run(setNoteStatus, NOTE, 'reading');
        await page.run(openBook, BOOK, 20000);
        expect(
          await page.run(runCommand, 'orbis-reader:orbis-mark-finished'),
          'the command did not run with the Library'
        );
        expect(await page.run(fileContains, NOTE, 'reading_status: read', 5000), 'the title note was not marked read');

        // And marking it read in the Library marks the book finished.
        expect(await page.run(removeFinishedDate, BOOK, today), 'the date was not taken out');
        await page.run(jsonWhen, ORBIS, `!${finishedToday}`, 5000);
        await page.run(setNoteStatus, NOTE, 'reading');
        await sleep(500);
        expect(await page.run(runCommand, 'orbis-reader:orbis-set-reading-status'), 'the status command did not run');
        expect(await page.run(pickRow, 'Read'), 'the status dialog had no Read');
        const marked = (await page.run(jsonWhen, ORBIS, finishedToday, 5000)) as { finished?: string[] } | null;
        expect(marked?.finished?.includes(today) === true, `marking it read left finished ${marked?.finished}`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(restoreFile, NOTE, noteWas);
        await page.run(setGoals, {});
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(setPluginSetting, 'librarySetupDone', setupWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'reading to the end of a book offers Mark as finished, which adds the date',
    timeoutMs: 120_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setHistoryEnabled, true);
      const today = await page.run(todayKey);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        const last = await page.run(lastLocOf);
        expect(last !== null, 'the book has no locations');
        await page.run(goToLocation, String(last));
        // The last location can start on the page before the book's last, which this turns to if there is one.
        await page.run(nextPage);
        expect(await page.run(windowFocused), NO_FOCUS);
        // Long enough for the last page to count, then away from it, which is when a page counts.
        await sleep(15_000);
        await page.run(prevPage);
        expect(await page.run(noticeShown, 'You reached the end', 10_000), 'no offer at the end of the book');
        expect(await page.run(noticeButton, 'Mark as finished', 2000), 'the notice has no Mark as finished');
        const orbis = (await page.run(
          jsonWhen,
          ORBIS,
          `(j.finished ?? []).includes(${JSON.stringify(today)})`,
          5000
        )) as { finished?: string[] } | null;
        expect(orbis?.finished?.includes(today) === true, `the .orbis file has finished ${orbis?.finished}`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'the last page of a book read one day and left the next offers Mark as finished',
    timeoutMs: 120_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        await page.run(goToLocation, String(await page.run(lastLocOf)));
        await page.run(nextPage);
        expect(await page.run(windowFocused), NO_FOCUS);
        await sleep(15_000);
        // Put away with the last page read, which counts it but offers nothing yet.
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        expect(!(await page.run(noticeShown, 'You reached the end', 1500)), 'the offer came with the book put away');
        await page.run(clockOnADay, true);
        await page.run(showBook);
        await page.run(prevPage);
        expect(await page.run(noticeShown, 'You reached the end', 5000), 'no offer the next day');
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(clockOnADay, false);
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'a chapter counts when its last page is turned quickly, and the goal fits on a line in Focus mode',
    async run({ page }) {
      const stem = 'parts-and-chapters.epub';
      await page.run(clearHistory, stem);
      await page.run(setGoals, { 'chapters.day': 2 });
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, `fixtures/${stem}`, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        const lines = await page.run(focusIndicatorLines, '⏱ 13 of 20 min today');
        expect(lines === 1, `in Focus mode the indicator takes ${lines} lines`);
        expect(await page.run(windowFocused), NO_FOCUS);
        const counted = await page.run(readSections, 4, 6, true);
        const want = ['part-1-chapter-1.xhtml#ch', 'part-1-chapter-2.xhtml#ch'];
        expect(
          want.every((w) => counted.some((c) => c.endsWith(w))),
          `the chapters that counted are ${JSON.stringify(counted)}`
        );
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(clearHistory, stem);
      }
    },
  },
  {
    name: 'the minimum chapter length decides which sections count, and a short one counts only once it is read',
    timeoutMs: 90_000,
    async run({ page }) {
      const stem = 'parts-and-chapters.epub';
      const orbis = `fixtures/!orbis-data/${stem}.orbis`;
      const orbisWas = await page.run(fileText, orbis);
      const minWas = await page.run(pluginSettingNow, 'historyChapterMinWords');
      await page.run(clearHistory, stem);
      await page.run(setPluginSetting, 'historyChapterMinWords', 100);
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, `fixtures/${stem}`, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        expect(await page.run(windowFocused), NO_FOCUS);
        // The title page, the preface of 443 words and the PART I page of a few.
        const has = (list: string[], end: string) => list.some((href) => href.endsWith(end));
        const first = await page.run(readSections, 1, 4, false);
        expect(has(first, 'preface.xhtml#preface'), `the preface did not count: ${JSON.stringify(first)}`);
        expect(!has(first, 'part-1.xhtml#part'), 'PART I counted with a minimum of 100 words');

        expect(await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'), 'no reading data');
        const total = async () => {
          const text = await page.run(readingDataText, 'Chapters read', 10000);
          return Number(/Chapters read\d+ of (\d+)/.exec(text)?.[1] ?? 0);
        };
        const at100 = await total();
        expect(await page.run(openHistorySettings), 'there is no Reading streaks and goals row on the settings tab');
        expect((await page.run(chooseInRow, 'Minimum chapter length', '500')) === '500', 'no 500 words');
        await sleep(1000);
        const at500 = await total();
        expect((await page.run(chooseInRow, 'Minimum chapter length', '0')) === '0', 'no Any length');
        await sleep(1000);
        const any = await total();
        expect(at500 < at100 && at100 < any, `the totals are ${at500}, ${at100} and ${any}`);
        const saved = await page.run(pluginSettingNow, 'historyChapterMinWords');
        expect(saved === 0, `saved as ${JSON.stringify(saved)}`);
        await page.run(closeSettings);

        // Read before the change, PART I doesn't count until it's read again, and not from a glance.
        await page.run(showBook);
        const glanced = await page.run(readSections, 3, 4, true);
        expect(!has(glanced, 'part-1.xhtml#part'), 'PART I counted from a glance');
        const read = await page.run(readSections, 3, 4, false);
        expect(has(read, 'part-1.xhtml#part'), `PART I did not count: ${JSON.stringify(read)}`);
      } finally {
        await page.run(closeSettings);
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setPluginSetting, 'historyChapterMinWords', minWas);
        await page.run(restoreFile, orbis, orbisWas);
        await page.run(clearHistory, stem);
      }
    },
  },
  {
    name: 'a chapter counts when its end is read after most of it, on any device, and a jump to an end counts nothing',
    timeoutMs: 180_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setGoals, { 'chapters.day': 1 });
      await page.run(setHistoryEnabled, true);
      const read = 'text-0.xhtml#c2';
      const jumped = 'text-0.xhtml#c4';
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        const chapters = await page.run(chaptersNow);
        const span = chapters.find((c) => c.href.endsWith(read));
        const far = chapters.find((c) => c.href.endsWith(jumped));
        expect(span && far, `the book's chapters have no ${read} or ${jumped}: ${JSON.stringify(chapters)}`);
        if (!span || !far) return;
        // Another device read all of the chapter but its last location yesterday. It's read when the book opens.
        await page.run(closeEveryTab);
        const locs = Array.from({ length: span.last - span.first }, (_, i) => span.first + i);
        await page.run(seedOtherDevice, BOOK, locs);
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up again');
        expect(await page.run(windowFocused), NO_FOCUS);

        // A jump to the end of a chapter not read: its last page counts, the chapter doesn't.
        await page.run(goToLocation, String(far.last));
        await sleep(15_000);
        // Then the end of the chapter read on the other device. Leaving it is when it counts.
        await page.run(goToLocation, String(span.last));
        expect(!(await page.run(noticeShown, 'Daily chapters goal met', 1000)), 'a jump to an end met the goal');
        // It counts on leaving the page its text ends on, which may be after the page its last location starts on.
        let ended = false;
        for (let i = 0; i < 4 && !ended; i++) {
          ended = await page.run(headingShown, 'THE NIGHT FERRY');
          await sleep(15_000);
          await page.run(nextPage);
          const met = await page.run(noticeShown, 'Daily chapters goal met', ended ? 10_000 : 1500);
          ended ||= await page.run(headingShown, 'THE NIGHT FERRY', true);
          expect(met === ended, met ? 'the chapter counted before its text ended' : 'no notice when it ended');
        }
        expect(ended, 'the end of the chapter was never on screen');

        const found = await page.run(historyFound, STEM, 2, 5000);
        const own = found.files.find((f) => !f.path.endsWith('.e2eother.json'));
        const counted = Object.values(own?.days ?? {}).flatMap((d) => d.sessions.flatMap((x) => x.chapters ?? []));
        expect(counted.includes(span.href), `the history file has chapters ${JSON.stringify(counted)}`);
        expect(!counted.includes(far.href), `the chapter jumped to counted: ${JSON.stringify(counted)}`);

        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the command did not run');
        const text = await page.run(historyViewText, '1 of 1 chapter', 5000);
        expect(text.includes('Daily chapters goal') && text.includes('1 of 1 chapter'), `no chapters goal: ${text}`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'a chapter counts when its end is read before the rest, and a page counts when the book is put away',
    timeoutMs: 180_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setGoals, { 'chapters.day': 1 });
      await page.run(setHistoryEnabled, true);
      const own = async () => {
        const found = await page.run(historyFound, STEM, 1, 5000);
        const file = found.files.find((f) => !f.path.endsWith('.e2eother.json'));
        return Object.values(file?.days ?? {}).flatMap((d) => d.sessions);
      };
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        const span = (await page.run(chaptersNow)).find((c) => c.href.endsWith('text-0.xhtml#c2'));
        expect(span, 'the book has no second chapter');
        if (!span) return;

        // A page read counts when the book is put away, with the book still open.
        await page.run(goToLocation, String(span.last + 12));
        const here = await page.run(topLoc);
        await sleep(15_000);
        expect(await page.run(windowFocused), NO_FOCUS);
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        await sleep(2500);
        const kept = (await own()).flatMap((x) => x.locs);
        expect(here !== null && kept.includes(here), `the page put away (loc. ${here}) is not counted: ${kept}`);

        // Another device read the chapter but for its first quarter. The end is read here first, for a few seconds.
        await page.run(closeEveryTab);
        await sleep(12_000);
        const start = span.first + Math.ceil((span.last - span.first + 1) / 4) + 1;
        await page.run(
          seedOtherDevice,
          BOOK,
          Array.from({ length: span.last - start + 1 }, (_, i) => start + i)
        );
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up again');
        await page.run(goToLocation, String(span.last));
        for (let i = 0; i < 4 && !(await page.run(headingShown, 'THE NIGHT FERRY', true)); i++) {
          await sleep(3000);
          await page.run(nextPage);
        }
        expect(!(await page.run(noticeShown, 'Daily chapters goal met', 1500)), 'the end alone counted the chapter');
        await page.run(goToLocation, String(span.first));
        let met = false;
        for (let i = 0; i < 6 && !met; i++) {
          await sleep(12_000);
          await page.run(nextPage);
          met = await page.run(noticeShown, 'Daily chapters goal met', 1500);
        }
        expect(met, 'reading the rest after the end counted no chapter');
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
        await page.run(restoreFile, ORBIS, orbisWas);
      }
    },
  },
  {
    name: 'a chapter counts when it is listened to with its pages out of view',
    timeoutMs: 180_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setGoals, { 'chapters.day': 1 });
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        const span = (await page.run(chaptersNow)).find((c) => c.href.endsWith('text-0.xhtml#c2'));
        expect(span, 'the book has no second chapter');
        if (!span) return;

        // Another device read the chapter but for its last third. That is listened to, with another tab in front.
        await page.run(closeEveryTab);
        const from = span.last - Math.ceil((span.last - span.first + 1) / 3) + 1;
        await page.run(
          seedOtherDevice,
          BOOK,
          Array.from({ length: from - span.first }, (_, i) => span.first + i)
        );
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up again');
        await page.run(goToLocation, String(from));
        expect(await page.run(listenSilently), 'listening did not start');
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        const met = await page.run(noticeShown, 'Daily chapters goal met', 100_000);
        const found = await page.run(historyFound, STEM, 2, 5000);
        const own = found.files.find((f) => !f.path.endsWith('.e2eother.json'));
        const sessions = Object.values(own?.days ?? {}).flatMap((d) => d.sessions);
        const got = JSON.stringify(sessions);
        expect(met, `listening to the rest counted no chapter (locs. ${from} to ${span.last}): ${got}`);
        expect(
          sessions.some((x) => x.chapters?.includes(span.href)),
          `the chapter is not in the file: ${got}`
        );
        const locs = sessions.flatMap((x) => x.locs);
        for (let loc = from + 1; loc < span.last; loc++)
          expect(locs.includes(loc), `loc. ${loc} is not counted: ${got}`);
        expect(
          sessions.some((x) => x.listenSec > 0),
          `no listening time: ${got}`
        );
        const view = await page.run(historyViewText, "doesn't count toward reading time goals", 5000);
        expect(
          /TodayReading[^A-Z]*Listening[^A-Z]*doesn't count toward reading time goalsStreaks/.test(view),
          `Today doesn't say that the listening isn't counted: ${view}`
        );
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
        await page.run(restoreFile, ORBIS, orbisWas);
      }
    },
  },
  {
    name: 'listening to the end of a book with its pages out of view offers Mark as finished',
    timeoutMs: 120_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        await page.run(goToLocation, String(await page.run(lastLocOf)));
        expect(await page.run(listenSilently), 'listening did not start');
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        expect(await page.run(noticeShown, 'You reached the end', 60_000), 'no offer at the end of the book');
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'Mark chapter as read counts the chapter on screen, and running it again takes it back',
    timeoutMs: 90_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setGoals, { 'chapters.day': 1 });
      await page.run(setHistoryEnabled, true);
      const command = 'orbis-reader:orbis-mark-chapter-read';
      const notices = () => page.run(noticesNow);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        const span = (await page.run(chaptersNow)).find((c) => c.href.endsWith('text-0.xhtml#c2'));
        expect(span, 'the book has no second chapter');
        if (!span) return;
        await page.run(goToLocation, String(span.first + 2));
        expect(await page.run(runCommand, command), 'Mark chapter as read did not run');
        expect(await page.run(noticeShown, 'Marked as read: ', 5000), `no notice for the mark: ${await notices()}`);
        const found = await page.run(historyFound, STEM, 1, 5000);
        const marked = Object.values(found.files[0]?.days ?? {})
          .flatMap((d) => d.sessions)
          .filter((x) => (x as { marked?: boolean }).marked);
        expect(marked[0]?.chapters?.join() === span.href, `the file has ${JSON.stringify(marked)}`);
        // Taken off and put back with the book still open.
        await page.run(runCommand, command);
        const undone = await page.run(noticeShown, 'No longer marked as read: ', 5000);
        expect(undone, `the mark stayed with the book open: ${await notices()}`);
        await page.run(runCommand, command);
        await sleep(1000);
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        const one = await page.run(historyViewText, '1 of 1 chapter', 5000);
        expect(one.includes('1 of 1 chapter'), `the mark does not count: ${one}`);

        // The book opened again, so the mark is read from the file.
        await page.run(closeEveryTab);
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up again');
        await page.run(goToLocation, String(span.first + 2));
        for (let i = 0; i < 20 && (await notices()).includes('No longer marked'); i++) await sleep(500);
        expect(await page.run(runCommand, command), 'Mark chapter as read did not run again');
        const off = await page.run(noticeShown, 'No longer marked as read: ', 5000);
        expect(off, `no notice for taking the mark off: ${await notices()}`);
        await page.run(runCommand, 'orbis-reader:orbis-open-reading-history');
        const none = await page.run(historyViewText, '0 of 1 chapter', 8000);
        expect(none.includes('0 of 1 chapter'), `the mark still counts: ${none}`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setGoals, {});
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
        await page.run(restoreFile, ORBIS, orbisWas);
      }
    },
  },
  {
    name: 'on a phone the reading data, the reading history view and the Library scroll clear of the bar at the bottom',
    timeoutMs: 60_000,
    async run({ page }) {
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      const setupWas = await page.run(pluginSettingNow, 'librarySetupDone');
      await page.run(setPluginSetting, 'librarySetupDone', true);
      await page.run(setPluginSetting, 'libraryEnabled', true);
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'), 'no reading data');
        await page.run(readingDataText, 'Chapters read', 10000);
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-the-library'), 'the Library did not open');
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        await page.run(historyViewOpen, 5000);
        for (const type of ['orbis-history', 'orbis-data-view', 'orbis-library']) {
          const end = await page.run(endOfPageOnPhone, type);
          expect(end && end.bar > 0 && end.clear >= end.bar + 16, `${type} ends under the bar: ${JSON.stringify(end)}`);
        }
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(setPluginSetting, 'librarySetupDone', setupWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'Mark as finished marks chapters or the whole book for a past date, and Chapters read lists and removes them',
    timeoutMs: 120_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const noteWas = await page.run(fileText, NOTE);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      const setupWas = await page.run(pluginSettingNow, 'librarySetupDone');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        expect(await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'), 'no reading data');
        await page.run(closeReader);
        const before = await page.run(readingDataText, 'Chapters readNone yet.', 10000);
        expect(before.includes('Chapters readNone yet.'), `no Chapters read section: ${before}`);

        // With no device's location there is no table, and the heading is still above the two sections.
        await page.run(closeEveryTab);
        const locations = await page.run(openDataNeverOpened, ORBIS);
        try {
          await page.run(readingDataText, 'Linked vault notes', 10000);
          const order = (await page.run(dataOrder)).join(' ');
          expect(locations.length > 0, 'the book had no location file');
          expect(order.startsWith('heading chapters-read history line contents'), `never opened, it has: ${order}`);
        } finally {
          for (const [path, text] of locations) await page.run(restoreFile, path, text);
        }

        const bulk = await page.run(selectAllInDialog);
        expect(bulk && bulk.all > 2 && bulk.none === 0 && bulk.kept, `Select all and Clear: ${JSON.stringify(bulk)}`);

        // Two chapters, 40 days ago, with the book closed.
        const two = ['A QUARREL AT MARKET', 'THE SURVEYOR'];
        const marked = await page.run(markInDialog, 40, two, true);
        expect(marked, 'the dialog did not open');
        if (!marked) return;
        expect(await page.run(noticeShown, '2 chapters marked as read.', 5000), 'no notice for two chapters');
        const found = await page.run(historyFound, STEM, 1, 5000);
        const kept = found.files[0]?.days[marked.date]?.sessions ?? [];
        expect(kept.length === 2, `the history has ${JSON.stringify(found.files[0]?.days)}`);
        const row = await page.run(readingDataText, '2 of ', 5000);
        expect(/Chapters read2 of 2\d/.test(row), `the Chapters read section shows: ${row}`);
        for (const name of two) expect(row.includes(`Marked as read${name}`), `no mark for ${name}: ${row}`);

        // Within 7 days of that they can't be marked again, on either side of it.
        for (const days of [43, 37]) {
          const again = await page.run(markInDialog, days, [], false);
          const said = again?.counted ?? [];
          expect(said.length === 2, `${days} days ago can't be marked: ${JSON.stringify(said)}`);
          const year = marked.date.slice(0, 4);
          expect(
            said.every((n) => n.includes('Marked as read') && n.includes(year)),
            `the dialog doesn't say they were marked, with the year: ${JSON.stringify(said)}`
          );
        }
        const clear = await page.run(markInDialog, 50, [], false);
        expect(clear?.counted.length === 0, `50 days ago can't be marked: ${JSON.stringify(clear?.counted)}`);

        // The second one is also read, yesterday on another device. × takes the first one off.
        await page.run(seedOtherDevice, BOOK, [], kept[1]?.chapters ?? []);
        await sleep(500);
        expect(await page.run(removeAfterAsking, MARK_REMOVE), 'there was no mark to remove, or no dialog asked');
        const after = await page.run(readingDataText, 'Chapters read1 of ', 8000);
        expect(/Chapters read1 of 2\d/.test(after), `the Chapters read section still shows: ${after}`);
        expect(!after.includes(`Marked as read${two[0]}`), `the mark removed still shows: ${after}`);
        // Two devices, and each one's 30 days are all its time, which isn't said twice.
        expect(after.includes('Devices') && !after.includes('in the last 30 days'), `Devices shows: ${after}`);

        // The dialog says that one was read, not marked.
        const readToo = await page.run(markInDialog, 0, [], false);
        expect(
          readToo?.counted.length === 1 && /^THE SURVEYOR Read .*\d{4}$/.test(readToo.counted[0]),
          `the dialog doesn't say it was read: ${JSON.stringify(readToo?.counted)}`
        );

        // The whole book, for a past date, without and then with the Library.
        const first = await page.run(markInDialog, 100, null, true);
        await page.run(jsonWhen, ORBIS, `(j.finished ?? []).length === 1`, 5000);
        await page.run(setPluginSetting, 'librarySetupDone', true);
        await page.run(setPluginSetting, 'libraryEnabled', true);
        await page.run(restoreFile, NOTE, (noteWas ?? '').replace(/^date_read:.*$/m, 'date_read:'));
        await page.run(setNoteStatus, NOTE, 'reading');
        await sleep(500);
        // A book being read again keeps its status when an earlier time through is added.
        const earlier = await page.run(markInDialog, 300, null, true);
        await page.run(jsonWhen, ORBIS, `(j.finished ?? []).length === 2`, 5000);
        await sleep(1000);
        expect(await page.run(fileContains, NOTE, 'reading_status: reading\n', 1000), 'reading did not stay');
        await page.run(setNoteStatus, NOTE, 'interested');
        await sleep(500);
        const second = await page.run(markInDialog, 200, null, true);
        expect(
          await page.run(fileContains, NOTE, 'reading_status: read\n', 5000),
          'the title note was not marked read'
        );
        expect(
          await page.run(fileContains, NOTE, `date_read: ${second?.date}`, 5000),
          `date_read is not ${second?.date}: ${await page.run(fileText, NOTE)}`
        );
        await sleep(1000);
        const orbis = (await page.run(jsonWhen, ORBIS, 'true', 1000)) as { finished?: string[] } | null;
        const want = [earlier?.date, second?.date, first?.date].join();
        expect(orbis?.finished?.join() === want, `finished is ${orbis?.finished}, not ${want}`);

        // A book finished yesterday and marked today is read, not being read again.
        await page.run(setNoteStatus, NOTE, 'reading');
        await sleep(500);
        await page.run(markInDialog, 1, null, true);
        expect(
          await page.run(fileContains, NOTE, 'reading_status: read\n', 5000),
          'a book finished yesterday was not marked read'
        );
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(restoreFile, NOTE, noteWas);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(setPluginSetting, 'librarySetupDone', setupWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'a chapter marked in the reading data is known to the open book, and one marked there shows in the reading data',
    timeoutMs: 90_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setHistoryEnabled, true);
      const command = 'orbis-reader:orbis-mark-chapter-read';
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        const span = (await page.run(chaptersNow)).find((c) => c.href.endsWith('text-0.xhtml#c2'));
        expect(span, 'the book has no second chapter');
        await page.run(goToLocation, String((span?.first ?? 0) + 2));
        expect(await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'), 'no reading data');
        await page.run(readingDataText, 'Chapters readNone yet.', 10000);
        expect(await page.run(markInDialog, 0, ['THE FIRST LANTERN'], true), 'the dialog did not open');
        expect(await page.run(noticeShown, '1 chapter marked as read.', 5000), 'no notice for the chapter');

        // The open book knows, so its command takes the mark off, and the reading data follows.
        await page.run(showBook);
        expect(await page.run(runCommand, command), 'the command did not run');
        expect(
          await page.run(noticeShown, 'No longer marked as read: ', 5000),
          'the open book did not know of the mark'
        );
        const none = await page.run(readingDataText, 'Chapters readNone yet.', 5000);
        expect(none.includes('Chapters readNone yet.'), `the mark is still in the reading data: ${none}`);

        expect(await page.run(runCommand, command), 'the command did not run again');
        const one = await page.run(readingDataText, 'Marked as readTHE FIRST LANTERN', 8000);
        expect(/Chapters read1 of 2\d/.test(one), `the command's mark is not in the reading data: ${one}`);

        // Selecting the chapter's row opens the book there: the command, run again, takes that chapter's mark off.
        await page.run(goToLocation, String((span?.last ?? 0) + 30));
        expect(await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'), 'no reading data');
        await page.run(openFolds, ['chapters-read']);
        expect(await page.run(selectChapterRead), 'the row and its × are not both there to select');
        await sleep(1500);
        await page.run(() => document.querySelectorAll('.notice').forEach((n) => n.remove()));
        expect(await page.run(runCommand, command), 'the command did not run at the chapter');
        // It has failed about once in 40 runs with the cause unknown, so a failure says where the book was.
        const unmarked = await page.run(noticeShown, 'No longer marked as read: THE FIRST LANTERN', 5000);
        const state = unmarked ? '' : await page.run(chapterMarkState);
        expect(unmarked, `selecting the chapter did not open the book there: ${state}`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'a chapter counts in Scrolled mode, read by scrolling a few words at a time',
    timeoutMs: 120_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const flowWas = await page.run(getDisplay, 'orbis-flow');
      await page.run(setGoals, { 'chapters.day': 1 });
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        const span = (await page.run(chaptersNow)).find((c) => c.href.endsWith('text-0.xhtml#c2'));
        expect(span, 'the book has no second chapter');
        if (!span) return;
        // Another device read all but the chapter's last location, so only that is left to scroll through.
        await page.run(closeEveryTab);
        const locs = Array.from({ length: span.last - span.first }, (_, i) => span.first + i);
        await page.run(seedOtherDevice, BOOK, locs);
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up again');
        expect(await page.run(windowFocused), NO_FOCUS);
        await page.run(goToLocation, String(span.last));
        const read = await page.run(scrollReading, 'Daily chapters goal met', 8, 70);
        expect(read.px > 0, 'the book did not scroll');
        expect(read.took !== null, `scrolling ${Math.round(read.px)}px in small steps counted no chapter`);
        // 8 words a second is under the limit, but a chapter mustn't count the moment its end is in view.
        expect((read.took ?? 0) >= 3, `the chapter counted after ${read.took} s`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setDisplay, 'orbis-flow', flowWas ?? 'paginated');
        await page.run(setGoals, {});
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'reading history shows a milestone once, personal bests, and a year in review for any year',
    timeoutMs: 150_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setGoals, {});
      // 9 h 59 min 40 s in all, in another book: a few seconds more here reaches 10 hours.
      const lastYear = await page.run(seedTwoYears, 'fixtures/cafe-and-co.epub', 'Café sample', 34180, 1800);
      await page.run(setHistoryEnabled, true);
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        expect(await page.run(windowFocused), NO_FOCUS);
        expect(await page.run(noticeShown, 'read for 10 hours', 60_000), 'no notice at 10 hours');

        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the command did not run');
        const text = await page.run(historyViewText, 'Year in review', 5000);
        expect(text.includes('Personal bests') && text.includes('Best day'), `the view has no bests: ${text}`);
        expect(text.includes('Most-read book') && text.includes('Café sample'), `no most-read book: ${text}`);
        const cal = await page.run(calendarNow);
        expect(cal.squares === 365 || cal.squares === 366, `the calendar has ${cal.squares} squares`);
        expect((cal.levels['4'] ?? 0) === 1, `the calendar's levels are ${JSON.stringify(cal.levels)}`);
        expect(cal.years.includes(lastYear), `the years offered are ${cal.years}`);

        await page.run(chooseYear, lastYear);
        await sleep(300);
        const before = await page.run(calendarNow);
        expect(
          (before.levels['3'] ?? 0) === 1 && !before.levels.later,
          `last year shows ${JSON.stringify(before.levels)}`
        );
        const lastText = await page.run(historyViewText, 'Year in review', 1000);
        expect(
          /Days read\s*1(?!\d)/.test(lastText.slice(lastText.indexOf('Year in review'))),
          `last year: ${lastText}`
        );
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'a month of the year calendar opens in a dialog, shows a day’s time, marks it as a rest day and gives the keyboard back',
    timeoutMs: 60_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const pathWas = await page.run(restFilePath);
      const textWas = pathWas ? await page.run(fileText, pathWas) : null;
      if (pathWas) await page.run(restoreFile, pathWas, null);
      const lastYear = await page.run(seedTwoYears, 'fixtures/cafe-and-co.epub', 'Café sample', 1200, 1800);
      await page.run(setHistoryEnabled, true);
      try {
        await dismissDialogs(page);
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the command did not run');
        await page.run(historyViewText, 'Year in review', 5000);
        const today = await page.run(todayKey);
        const year = today.slice(0, 4);
        expect((await page.run(monthNow)) === null, 'a month was open before its row was selected');
        const key = await page.run(
          () => document.querySelector('.orbis-history-calendar + .orbis-history-key')?.textContent
        );
        expect(key?.includes('Daily streak rest day') === true, `the key under the year reads ${key}`);

        // This month opens on today, with days big enough to tap on a phone.
        await page.run(focusAndSelect, `[data-orbis-focus="month:${today.slice(0, 7)}"]`);
        await sleep(300);
        await page.run(phoneWideDialog);
        const now = await page.run(monthNow);
        expect(now?.selected === today, `opened, the month is ${JSON.stringify(now)}`);
        expect(now.detail.includes('20 min'), `today's row is ${now.detail}`);
        expect(now.size >= 40, `on a phone the smallest day is ${now.size}px`);

        // The keyboard starts on the day selected. The switch marks it, and stays under the keyboard.
        expect(
          (await page.run(focusedKey)) === `day:${today}`,
          `it opened with the keyboard on ${await page.run(focusedKey)}`
        );
        await page.run(focusAndSelect, '[data-orbis-focus="rest-day"]');
        await sleep(500);
        const marked = await page.run(monthNow);
        expect(
          marked?.marked.includes(today) === true && marked.rest,
          `marked, the month is ${JSON.stringify(marked)}`
        );
        // Obsidian's switch is two stops, its box and the input inside.
        const onSwitch = await page.run(focusedKey);
        expect(onSwitch?.startsWith('rest-day') === true, `after the switch, the keyboard is on ${onSwitch}`);
        await page.run(focusAndSelect, '[data-orbis-focus="rest-day"]');
        await sleep(500);
        const unmarked = await page.run(monthNow);
        expect(
          unmarked?.marked.length === 0 && unmarked.rest === false,
          `unmarked, the month is ${JSON.stringify(unmarked)}`
        );

        // Enter and Space on the day selected mark it and take the mark off. A click on it doesn't.
        await page.run(focusAndSelect, `[data-orbis-focus="day:${today}"]`);
        await sleep(300);
        expect((await page.run(monthNow))?.rest === false, 'a click on the day selected marked it');
        for (const [key, on] of [
          ['Enter', true],
          [' ', false],
          [' ', true],
          ['Enter', false],
        ] as const) {
          await page.press(key);
          await sleep(400);
          expect((await page.run(monthNow))?.rest === on, `"${key}" did not turn the rest day ${on ? 'on' : 'off'}`);
          expect((await page.run(focusedKey)) === `day:${today}`, `"${key}" moved the keyboard`);
        }

        // A rest day every week has its own mark, in the month and the year, and its switch can't be changed.
        await page.run(setGoals, { 'minutes.day': 600 }, 60);
        await page.run(restEveryWeekToday);
        await sleep(500);
        const weekly = await page.run(weeklyMarks);
        const all = JSON.stringify(weekly);
        expect(
          weekly.month >= 4 && weekly.year >= weekly.month && weekly.later >= weekly.toCome && weekly.locked === 1,
          `weekly: ${all}`
        );
        await page.press('Enter');
        await sleep(400);
        const locked = await page.run(monthNow);
        expect(
          locked?.rest === true && locked.marked.length === 0,
          `a weekly rest day after Enter: ${JSON.stringify(locked)}`
        );

        // Taken off in Settings from today, the days before it keep their marks, and one says it was a rest day then.
        const lastMonth = await page.run(restEveryWeekUntilToday);
        await sleep(500);
        await page.run(focusAndSelect, '[data-orbis-focus="month-previous"]');
        await page.run(focusAndSelect, `[data-date="${lastMonth}"]`);
        const past = await page.run(monthNow);
        expect(
          past?.rest === true && past.detail.includes('It was a daily streak'),
          `taken off: ${JSON.stringify(past)}`
        );

        // Closed, the keyboard is back on the month's name, though marking drew the panel again.
        await page.press('Escape');
        await sleep(400);
        expect((await page.run(monthNow)) === null, 'Escape did not close the month');
        const back = await page.run(focusedKey);
        expect(back === `month:${today.slice(0, 7)}`, `closed, the keyboard is on ${back}`);

        // From January, the button before it goes to last year. The arrow keys move between its days.
        await page.run(focusAndSelect, `[data-orbis-focus="month:${year}-01"]`);
        await sleep(300);
        await page.run(focusAndSelect, '[data-orbis-focus="month-previous"]');
        const december = await page.run(monthNow);
        expect(december?.title.includes(lastYear) === true, `before January is ${december?.title}`);
        expect((await page.run(focusedKey)) === 'month-previous', 'the keyboard left the button');
        // An arrow key selects the day it moves to, and goes on into the next month.
        await page.run(focusAndSelect, `[data-date="${lastYear}-12-30"]`);
        await page.press('ArrowRight');
        const moved = await page.run(monthNow);
        expect(moved?.selected === `${lastYear}-12-31`, `after the arrow key: ${JSON.stringify(moved)}`);
        await page.press('ArrowRight');
        const next = await page.run(monthNow);
        expect(next?.selected === `${year}-01-01`, `after the last day: ${JSON.stringify(next)}`);
        expect((await page.run(focusedKey)) === `day:${year}-01-01`, 'the keyboard did not follow into the next month');
        await page.press('ArrowDown');
        expect((await page.run(monthNow))?.selected === `${year}-01-08`, 'the down arrow did not move a week');
        await page.press('ArrowUp');
        expect((await page.run(monthNow))?.selected === `${year}-01-01`, 'the up arrow did not move a week back');

        // Tab moves the keyboard to the next day and leaves the selection, which has the same outline either way.
        const onIt = await page.run(selectedLook);
        await page.press('Tab');
        const offIt = await page.run(selectedLook);
        expect(
          onIt.outline === offIt.outline && onIt.ring !== 'none' && offIt.ring === 'none',
          `the day selected, with the keyboard on it and off it: ${JSON.stringify([onIt, offIt])}`
        );
        expect((await page.run(focusedKey)) === `day:${year}-01-02`, `Tab went to ${await page.run(focusedKey)}`);
        expect((await page.run(monthNow))?.selected === `${year}-01-01`, 'Tab changed the day selected');
      } finally {
        await dismissDialogs(page);
        await page.run(resetHistoryGoals);
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        const pathNow = await page.run(restFilePath);
        if (pathNow) await page.run(restoreFile, pathNow, null);
        if (pathWas) await page.run(restoreFile, pathWas, textWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'the daily-note line writes the day’s reading of a book under Reading when it closes, updates it in place, and makes no note',
    timeoutMs: 150_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const today = await page.run(todayKey);
      const notePath = `${today}.md`;
      const noteWas = await page.run(fileText, notePath);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setPluginSetting, 'historyDailyNote', true);
      // 15 minutes read earlier today on this device, so the line has a time of its own.
      await page.run(seedHistoryFile, BOOK);
      await page.run(setHistoryEnabled, true);
      try {
        // With no note for the day, none is made: another device may be making its own.
        await page.run(restoreFile, notePath, null);
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
        expect(await page.run(windowFocused), NO_FOCUS);
        await sleep(5000);
        await page.run(closeEveryTab);
        await sleep(3000);
        expect((await page.run(fileText, notePath)) === null, 'a daily note was made for the line');
        await page.run(putNote, notePath, '# Today\n');
        for (let pass = 0; pass < 2; pass++) {
          await page.run(openBook, BOOK, 20000);
          await dismissDialogs(page);
          expect(await page.run(locationIndexReady, 30000), 'the location index was not up');
          expect(await page.run(windowFocused), NO_FOCUS);
          await sleep(5000);
          await page.run(closeEveryTab);
          expect(await page.run(fileContains, notePath, 'Read 15 min in', 10_000), 'no line in the daily note');
        }
        const text = (await page.run(fileText, notePath)) ?? '';
        expect(text.includes('## Reading'), `the note has no Reading heading: ${text}`);
        const lines = text.split('\n').filter((l) => l.includes('annotation-workhorse.epub'));
        expect(lines.length === 1, `the note has ${lines.length} lines for the book: ${text}`);
        expect(/^- Read 15 min in /.test(lines[0] ?? ''), `the line reads "${lines[0]}"`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(setPluginSetting, 'historyDailyNote', false);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(restoreFile, notePath, noteWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
  {
    name: 'a reading list counts the books read between its dates, in the view and its widget, and notices when met',
    timeoutMs: 120_000,
    async run({ page }) {
      await page.run(clearHistory, STEM);
      const orbisWas = await page.run(fileText, ORBIS);
      const noteWas = await page.run(fileText, NOTE);
      const secondWas = await page.run(fileText, SECOND_NOTE);
      const libraryWas = await page.run(pluginSettingNow, 'libraryEnabled');
      const setupWas = await page.run(pluginSettingNow, 'librarySetupDone');
      await page.run(setPluginSetting, 'librarySetupDone', true);
      await page.run(setPluginSetting, 'libraryEnabled', true);
      const today = await page.run(todayKey);
      try {
        await page.run(setNoteFields, NOTE, { reading_status: 'reading', date_read: null, tags: ['e2e-list'] });
        await page.run(setNoteFields, SECOND_NOTE, { reading_status: 'read', date_read: today, tags: ['e2e-list'] });
        await page.run(readingList, today, await page.run(dayFromToday, 30));
        await page.run(setHistoryEnabled, true);
        await sleep(500);

        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open');
        const text = await page.run(historyViewText, '1 of 2 read', 10_000);
        expect(text.includes('Reading lists') && text.includes('E2E list'), `no reading list in the view: ${text}`);
        expect(text.includes('1 of 2 read · 1 left by'), `the list does not count 1 of 2: ${text}`);
        await page.run(closeEveryTab);

        expect(await page.run(runCommand, 'orbis-reader:orbis-open-the-library'), 'the Library did not open');
        const line = await page.run(libraryListLine, '1 of 2 read', 10_000);
        expect(line.startsWith('1 of 2 read · 1 left by'), `the collection's widget shows "${line}"`);
        await page.run(closeEveryTab);

        // Marking the other book read meets the list, with a notice.
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(await page.run(runCommand, 'orbis-reader:orbis-set-reading-status'), 'the status command did not run');
        expect(await page.run(pickRow, 'Read'), 'the status dialog had no Read');
        expect(
          await page.run(noticeShown, 'Reading list goal met. E2E list: 2 books read.', 8000),
          'no notice that the reading list was met'
        );
        await page.run(closeEveryTab);
        expect(await page.run(runCommand, 'orbis-reader:orbis-open-reading-history'), 'the view did not open again');
        const met = await page.run(historyViewText, '2 of 2 read', 10_000);
        expect(met.includes('2 of 2 read ✓ met'), `the list is not shown as met: ${met}`);
      } finally {
        await page.run(setHistoryEnabled, false);
        await page.run(closeEveryTab);
        await page.run(readingList, '', '');
        await page.run(restoreFile, ORBIS, orbisWas);
        await page.run(restoreFile, NOTE, noteWas);
        await page.run(restoreFile, SECOND_NOTE, secondWas);
        await page.run(setPluginSetting, 'libraryEnabled', libraryWas);
        await page.run(setPluginSetting, 'librarySetupDone', setupWas);
        await page.run(clearHistory, STEM);
      }
    },
  },
];
