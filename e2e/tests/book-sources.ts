// The book sources page, against a small OPDS feed served on this computer.
//
// The feed counts what it is asked for, since the page may send one request for each thing a person selects and none on
// its own, and it can hold a book back so a test can look at a download while it runs. A source on `127.0.0.1` may reach
// itself (`mayReach`), as a Calibre server on the same machine does.

import { readFileSync } from 'node:fs';
import { createServer, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import type { Page } from '../cdp';
import {
  closeBooks,
  deleteVaultFolder,
  heldAnnotations,
  markParagraphs,
  noteParagraph,
  noticeCount,
  noticesSince,
  renameVaultPath,
  runCommand,
  setDeviceValue,
  setDisplay,
  setHistoryEnabled,
  setPluginSetting,
  settledPlace,
  trashInVault,
  turnTo,
} from '../in-page';
import { ROOT } from '../launch';
import { type E2eTest, expect, until } from '../runner';

const FOLDER = 'E2e downloads';
const COMMAND = 'orbis-reader:orbis-browse-book-sources';
const BOOK_BYTES = join(ROOT, 'test-vault/fixtures/contrast-checks.epub');
/** The shelf's first page is long enough to scroll. */
const BOOKS = 40;

interface Feed {
  url: string;
  /** Every address asked for, in order. */
  asked: string[];
  /** Hold every book back until `release`. */
  hold(): void;
  release(): void;
  close(): Promise<void>;
}

const feedXml = (title: string, entries: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><id>${title}</id><title>${title}</title>` +
  `<link rel="search" type="application/atom+xml" href="/search?q={searchTerms}"/>${entries}</feed>`;

const bookEntry = (n: number): string =>
  `<entry><id>book-${n}</id><title>Sample ${n}</title><author><name>Jane Doe</name></author>` +
  `<link rel="http://opds-spec.org/acquisition" type="application/epub+zip" href="/book/${n}.epub"/></entry>`;

async function serveFeed(): Promise<Feed> {
  const asked: string[] = [];
  const book = readFileSync(BOOK_BYTES);
  let held: ServerResponse[] | null = null;
  const sendBook = (res: ServerResponse): void => {
    res.writeHead(200, { 'content-type': 'application/epub+zip' }).end(book);
  };
  const shelf =
    '<entry><id>shelf</id><title>Shelf</title><link type="application/atom+xml;profile=opds-catalog" href="/shelf"/></entry>';
  const books = Array.from({ length: BOOKS }, (_, i) => bookEntry(i + 1)).join('');
  const pages: Record<string, string> = {
    opds: feedXml('Local feed', shelf),
    shelf: feedXml('Shelf', books),
    search: feedXml('Results', bookEntry(7)),
  };
  const server = createServer((req, res) => {
    const path = String(req.url);
    asked.push(path);
    const page = pages[path.split(/[/?]/)[1]];
    if (page) res.writeHead(200, { 'content-type': 'application/atom+xml' }).end(page);
    else if (held) held.push(res);
    else sendBook(res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/opds`,
    asked,
    hold: () => {
      held = [];
    },
    release: () => {
      const waiting = held ?? [];
      held = null;
      for (const res of waiting) sendBook(res);
    },
    close: () =>
      new Promise((resolve) => {
        server.closeAllConnections();
        server.close(() => resolve());
      }),
  };
}

interface Shown {
  tabs: number;
  inFront: boolean;
  heading: string;
  rows: string[];
  ticked: string[];
  footer: string;
  text: string;
  query: string;
  scroll: number;
}

/** What the book sources page shows, whether or not its tab is in front. */
function shown(): Shown {
  const { workspace } = (
    window as unknown as {
      app: {
        workspace: { getLeavesOfType(t: string): { view: { contentEl: HTMLElement } }[]; activeLeaf?: unknown };
      };
    }
  ).app;
  const leaves = workspace.getLeavesOfType('orbis-sources');
  const el = leaves[0]?.view.contentEl ?? document.createElement('div');
  const all = (selector: string) => [...el.querySelectorAll<HTMLElement>(selector)];
  const texts = (selector: string) => all(selector).map((e) => String(e.textContent));
  return {
    tabs: leaves.length,
    inFront: leaves.includes(workspace.activeLeaf as (typeof leaves)[number]),
    heading: texts('.orbis-sources-header .orbis-library-title').join(),
    rows: texts('.orbis-pick-row .orbis-widget-name'),
    ticked: texts('.orbis-pick-row.is-current .orbis-widget-name'),
    footer: texts('.orbis-sources-footer').join(),
    text: String(el.textContent),
    query: [...el.querySelectorAll<HTMLInputElement>('input[type="search"]')].map((box) => box.value).join(),
    scroll: Math.max(0, ...all('.orbis-sources-body').map((body) => body.scrollTop)),
  };
}

/** Selects the row or button on the page with this text, or the back button for "back". */
function select(text: string): void {
  const el = document.querySelector('.orbis-sources');
  const target =
    text === 'back'
      ? el?.querySelector<HTMLElement>('.orbis-library-back')
      : [...(el?.querySelectorAll<HTMLElement>('.orbis-pick-row, button') ?? [])].find(
          (e) => (e.querySelector('.orbis-widget-name') ?? e).textContent === text
        );
  if (!target) throw new Error(`nothing on the page says "${text}"`);
  target.click();
}

/** Selects **Open** beside this book in the report. */
function openBeside(title: string): void {
  const rows = [...document.querySelectorAll('.orbis-sources .orbis-pick-row')];
  const row = rows.find((r) => r.querySelector('.orbis-widget-name')?.textContent === title);
  const button = row?.querySelector('button');
  if (button?.textContent !== 'Open') throw new Error(`the report has no Open beside "${title}"`);
  button.click();
}

/** The files open in the reader, and how many tabs the main area has. */
function openedBooks(): { books: string[]; tabs: number } {
  const { workspace } = (
    window as unknown as {
      app: {
        workspace: {
          getLeavesOfType(t: string): { getViewState(): { state?: { file?: string } } }[];
          iterateRootLeaves(cb: () => void): void;
        };
      };
    }
  ).app;
  let tabs = 0;
  workspace.iterateRootLeaves(() => {
    tabs++;
  });
  return { books: workspace.getLeavesOfType('orbis-reader').map((l) => l.getViewState().state?.file ?? ''), tabs };
}

function searchPage(words: string): void {
  const box = document.querySelector<HTMLInputElement>('.orbis-sources input[type="search"]');
  if (!box) throw new Error('the page has no search box');
  box.value = words;
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
}

/** How far the buttons are below the page's content, and whether they are held at the bottom edge under a long list. */
function buttonsPlace(): { below: number; pinned: boolean } {
  const page = document.querySelector('.orbis-sources-body .orbis-sources-page');
  const footer = document.querySelector('.orbis-sources-footer');
  if (!page || !footer) throw new Error('the page has no footer');
  return {
    below: footer.getBoundingClientRect().top - page.getBoundingClientRect().bottom,
    pinned: footer.classList.contains('is-pinned'),
  };
}

function scrollPage(top: number): void {
  const body = document.querySelector('.orbis-sources-body');
  if (body) body.scrollTop = top;
}

/** A new empty tab in front, which hides the page. */
async function newTab(): Promise<void> {
  const { workspace } = (
    window as unknown as {
      app: { workspace: { getLeaf(k: string): { setViewState(s: unknown): Promise<void> } } };
    }
  ).app;
  await workspace.getLeaf('tab').setViewState({ type: 'empty', active: true });
}

function closePage(): void {
  const { workspace } = (
    window as unknown as { app: { workspace: { getLeavesOfType(t: string): { detach(): void }[] } } }
  ).app;
  for (const leaf of workspace.getLeavesOfType('orbis-sources')) leaf.detach();
}

/** Changes the feeds or the switch as the settings page does, with the plugin told, and no restart. */
async function changeInSettings(change: { feeds?: unknown[]; on?: boolean }): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        plugins: {
          plugins: Record<
            string,
            { settings: Record<string, unknown>; saveSettings(): Promise<void>; applyBookSourcesEnabled(): void }
          >;
        };
        setting: {
          open(): void;
          close(): void;
          openTabById(id: string): void;
          pluginTabs: { id: string; chooseSourcesOn?(next: boolean, undo: () => void): void }[];
        };
      };
    }
  ).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  if (change.feeds) {
    plugin.settings.bookSources = change.feeds;
    await plugin.saveSettings();
    plugin.applyBookSourcesEnabled();
  }
  if (change.on !== undefined) {
    app.setting.pluginTabs.find((t) => t.id === 'orbis-reader')?.chooseSourcesOn?.(change.on, () => {});
  }
}

const localFeed = (url: string, over: Record<string, unknown> = {}) => ({
  id: 'catalog-e2e',
  name: 'Local feed',
  url,
  enabled: true,
  builtin: false,
  ...over,
});

const downloaded = (): string[] =>
  (window as unknown as { app: { vault: { getFiles(): { path: string }[] } } }).app.vault
    .getFiles()
    .map((f) => f.path)
    .filter((p) => p.startsWith('E2e downloads/'))
    .sort();

/** This device's download history as text, or null, for a test to put back: the vault may hold a person's own. */
async function downloadHistory(put?: string | null): Promise<string | null> {
  const { adapter } = (
    window as unknown as {
      app: {
        vault: {
          getFiles(): { path: string; name: string }[];
          adapter: {
            exists(p: string): Promise<boolean>;
            read(p: string): Promise<string>;
            write(p: string, text: string): Promise<void>;
            remove(p: string): Promise<void>;
            mkdir(p: string): Promise<void>;
          };
        };
      };
    }
  ).app.vault;
  const app = (window as unknown as { app: { loadLocalStorage(k: string): string } }).app;
  const path = `!orbis-data/sync/orbis-downloads.${app.loadLocalStorage('orbis-device-id')}.json`;
  const held = (await adapter.exists(path)) ? await adapter.read(path) : null;
  if (typeof put === 'string') {
    // Nothing else may have made the folder yet, when a test runs alone.
    const folder = path.slice(0, path.lastIndexOf('/'));
    if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
    await adapter.write(path, put);
  } else if (put === null && held !== null) await adapter.remove(path);
  return held;
}

/** The download history's rows: each book's title, where it is, and whether it has **Open**. */
function historyRows(): { title: string; state: string; open: boolean }[] {
  return [...document.querySelectorAll('.orbis-sources .orbis-downloads-row')].map((row) => ({
    title: row.querySelector('.orbis-widget-name')?.textContent ?? '',
    state: row.querySelector('.orbis-downloads-cells > :last-child')?.textContent ?? '',
    open: row.querySelector('button')?.textContent === 'Open',
  }));
}

/** Checks a book in the download history, and returns the buttons that offers. */
function checkInHistory(title: string): string[] {
  const row = [...document.querySelectorAll('.orbis-sources .orbis-downloads-row')].find(
    (r) => r.querySelector('.orbis-widget-name')?.textContent === title
  );
  const box = row?.querySelector('input');
  if (!box) throw new Error(`the download history has no "${title}"`);
  if (!box.checked) box.click();
  return [...document.querySelectorAll('.orbis-sources-footer button')].map((b) => String(b.textContent));
}

/** Unchecks a book in the download history. */
function uncheckInHistory(title: string): void {
  const boxes = document.querySelectorAll<HTMLInputElement>('.orbis-sources .orbis-downloads-row input:checked');
  [...boxes].find((box) => box.getAttribute('aria-label') === title)?.click();
}

/** Types in the download history's search box, or chooses from one of its dropdowns, and returns the titles left. */
function findInHistory(control: 'search' | 'Source' | 'Sort by', value: string): string[] {
  const page = document.querySelector('.orbis-sources');
  const el = page?.querySelector<HTMLInputElement | HTMLSelectElement>(
    control === 'search' ? '.orbis-downloads-search' : `.orbis-downloads-controls select[aria-label="${control}"]`
  );
  if (!el) throw new Error(`the download history has no ${control}`);
  el.value = value;
  el.dispatchEvent(new Event(control === 'search' ? 'input' : 'change', { bubbles: true }));
  return [...(page?.querySelectorAll('.orbis-downloads-row .orbis-widget-name') ?? [])].map((e) =>
    String(e.textContent)
  );
}

/** Reverses the download history's order, after checking what its arrow says the order is. */
function reverseHistory(says: string): void {
  const arrow = document.querySelector<HTMLElement>('.orbis-sources .orbis-downloads-order button');
  const label = String(arrow?.getAttribute('aria-label'));
  if (!arrow || !label.startsWith(says)) throw new Error(`the arrow says ${label}, not ${says}`);
  arrow.click();
}

/** Selects a button in the open dialog, once it is there, and returns what the dialog said. */
async function answerDialog(label: string): Promise<string> {
  for (let wait = 0; wait < 25; wait++) {
    const buttons = [...document.querySelectorAll<HTMLElement>('.modal-container button')];
    const button = buttons.find((b) => b.textContent === label);
    if (button) {
      const said = String(button.closest('.modal')?.textContent);
      button.click();
      return said;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no dialog offers "${label}"`);
}

/** What the vault has about a downloaded book: its data files, the title notes naming it, and its reading time. */
async function tracesOf(path: string): Promise<{ data: string[]; notes: string[]; readSec: number | null }> {
  const { app } = window as unknown as {
    app: {
      loadLocalStorage(k: string): string;
      vault: {
        getMarkdownFiles(): { path: string }[];
        adapter: {
          exists(p: string): Promise<boolean>;
          read(p: string): Promise<string>;
          list(p: string): Promise<{ files: string[] }>;
        };
      };
    };
  };
  const { adapter } = app.vault;
  const [folder, name] = path.split('/');
  const dir = `${folder}/!orbis-data`;
  const listed = (await adapter.exists(dir)) ? (await adapter.list(dir)).files : [];
  const notes = [];
  for (const { path: note } of app.vault.getMarkdownFiles()) {
    if (note.startsWith(`${folder}/`) && (await adapter.read(note)).includes(name)) notes.push(note);
  }
  const rollup = `!orbis-data/sync/orbis-history.${app.loadLocalStorage('orbis-device-id')}.json`;
  const books = (await adapter.exists(rollup)) ? JSON.parse(await adapter.read(rollup)).books : {};
  return {
    data: listed.filter((f) => f.startsWith(`${dir}/${name}.`)),
    notes,
    readSec: books[path]?.readSec ?? null,
  };
}

/** Gives a book ten minutes read on a day long past, as this device's history file has it. */
async function readTenMinutes(path: string): Promise<void> {
  const { app } = window as unknown as {
    app: {
      loadLocalStorage(k: string): string;
      vault: {
        adapter: {
          exists(p: string): Promise<boolean>;
          mkdir(p: string): Promise<void>;
          write(p: string, t: string): Promise<void>;
        };
      };
    };
  };
  const [folder, name] = path.split('/');
  const deviceId = app.loadLocalStorage('orbis-device-id');
  const start = new Date(2020, 0, 2, 12).getTime();
  const session = {
    start,
    end: start + 600_000,
    lastInput: start + 600_000,
    cutoffSec: 120,
    readSec: 600,
    listenSec: 0,
    words: 0,
    locs: [],
    chapters: [],
  };
  const file = { version: 1, deviceId, deviceName: '', days: { '2020-01-02': { sessions: [session] } } };
  if (!(await app.vault.adapter.exists(`${folder}/!orbis-data`)))
    await app.vault.adapter.mkdir(`${folder}/!orbis-data`);
  await app.vault.adapter.write(`${folder}/!orbis-data/${name}.history.${deviceId}.json`, JSON.stringify(file));
}

/** Turns book sources on with the local feed alone, runs the test, and puts the vault back. */
async function withFeed(page: Page, run: (feed: Feed) => Promise<void>): Promise<void> {
  const feed = await serveFeed();
  const history = await page.run(downloadHistory);
  try {
    await page.run(downloadHistory, null);
    // The switch first, as it restarts Orbis: the copy just unloaded would otherwise hear of the settings saved here,
    // with its own switch still off, and close the page.
    await page.run(setDeviceValue, 'bookSourcesEnabled', true);
    await page.run(setPluginSetting, 'bookSourcesFolder', FOLDER);
    await page.run(setPluginSetting, 'bookSources', [localFeed(feed.url)]);
    await run(feed);
  } finally {
    feed.release();
    await page.run(closePage);
    await page.run(setDeviceValue, 'bookSourcesEnabled', false);
    await page.run(deleteVaultFolder, FOLDER);
    await page.run(downloadHistory, history);
    await feed.close();
  }
}

const showing = (page: Page, what: string, ok: (s: Shown) => boolean): Promise<Shown> =>
  until(() => page.run(shown), ok, 10_000, what);

/** Opens the page and goes to the shelf. */
async function openShelf(page: Page): Promise<void> {
  await page.run(runCommand, COMMAND);
  await showing(page, 'the list of feeds', (s) => s.rows.includes('Local feed'));
  await page.run(select, 'Local feed');
  await showing(page, 'the feed', (s) => s.rows.includes('Shelf'));
  await page.run(select, 'Shelf');
  await showing(page, 'the shelf', (s) => s.rows.length === BOOKS);
}

/** On the shelf, selects these books and starts their download, with the feed holding the first. */
async function startDownload(page: Page, feed: Feed, books: string[]): Promise<void> {
  for (const book of books) await page.run(select, book);
  await page.run(select, 'Download');
  await showing(page, 'the review', (s) => s.heading === 'Review downloads');
  feed.hold();
  await page.run(select, `Download ${books.length}`);
  await until(
    async () => feed.asked.filter((p) => p.startsWith('/book/')).length,
    (n) => n === 1,
    10_000,
    'one book asked for'
  );
}

/** Downloads these books from the shelf, with the Library cataloging them and reading history on, back to the list. */
async function downloadCataloged(page: Page, books: string[]): Promise<void> {
  await page.run(setPluginSetting, 'libraryRecordsFolder', `${FOLDER}/Notes`);
  await page.run(setPluginSetting, 'libraryExtractCovers', false);
  await page.run(setPluginSetting, 'libraryEnabled', true);
  await page.run(setHistoryEnabled, true);
  await openShelf(page);
  for (const book of books) await page.run(select, book);
  await page.run(select, 'Download');
  await showing(page, 'the review', (s) => s.heading === 'Review downloads');
  await page.run(select, `Download ${books.length}`);
  await showing(page, 'the report', (s) => s.heading === 'Downloads finished');
}

const pathOf = (book: string): string => `${FOLDER}/${book} - Jane Doe.epub`;
/** Longer than a deleted book waits to be found elsewhere, after which its data goes. */
const pastTheMove = () => new Promise((resolve) => setTimeout(resolve, 7000));
const listed = (page: Page, title: string, state: string) =>
  until(
    () => page.run(historyRows),
    (rows) => rows.some((row) => row.title === title && row.state === state),
    15_000,
    `"${title}" listed as "${state}"`
  );

export const bookSourcesTests: E2eTest[] = [
  {
    name: 'book sources open in one tab, and browsing sends one request for each page',
    async run({ page }) {
      await withFeed(page, async (feed) => {
        await page.run(runCommand, COMMAND);
        const list = await showing(page, 'the page', (s) => s.inFront);
        expect(list.heading === 'Browse book sources' && list.rows.length > 0, `it opened on ${JSON.stringify(list)}`);
        await page.run(newTab);
        await page.run(runCommand, COMMAND);
        const again = await showing(page, 'the page in front again', (s) => s.inFront);
        expect(again.tabs === 1, `opening it again left ${again.tabs} tabs`);
        expect(feed.asked.length === 0, `opening the page asked for ${feed.asked.join()}`);

        await openShelf(page);
        expect(feed.asked.join() === '/opds,/shelf', `browsing asked for ${feed.asked.join()}`);
        await page.run(scrollPage, 400);
        await page.run(searchPage, 'whale');
        const found = await showing(page, 'the results', (s) => s.heading.includes('whale'));
        expect(found.rows.join() === 'Sample 7' && found.query === 'whale', `the results are ${JSON.stringify(found)}`);
        await page.run(select, 'back');
        const back = await showing(page, 'the shelf again', (s) => s.heading === 'Shelf');
        expect(back.scroll === 400 && back.query === '', `going back showed ${JSON.stringify({ ...back, text: '' })}`);
        await page.run(select, 'back');
        await page.run(select, 'back');
        await showing(page, 'the list again', (s) => s.heading === 'Browse book sources');
        expect(feed.asked.join() === '/opds,/shelf,/search?q=whale', `in all it asked for ${feed.asked.join()}`);
      });
    },
  },
  {
    name: 'book sources keep the place and the selected books, and download while another tab is in front',
    async run({ page }) {
      await withFeed(page, async (feed) => {
        await openShelf(page);
        await page.run(select, 'Sample 2');
        await page.run(scrollPage, 300);
        await page.run(newTab);
        await page.run(runCommand, COMMAND);
        const kept = await showing(page, 'the page in front again', (s) => s.inFront);
        expect(
          kept.heading === 'Shelf' && kept.ticked.join() === 'Sample 2' && kept.scroll === 300,
          `it came back as ${JSON.stringify({ ...kept, rows: [], text: '' })}`
        );
        await page.run(select, 'Sample 2');

        await startDownload(page, feed, ['Sample 1', 'Sample 3']);
        await page.run(newTab);
        const from = await page.run(noticeCount);
        feed.release();
        const notices = await page.run(noticesSince, from, 'Downloads finished', 15_000);
        expect(notices.includes('Downloads finished. 2 saved.'), `the notices were ${JSON.stringify(notices)}`);
        const files = await page.run(downloaded);
        const want = `${FOLDER}/Sample 1 - Jane Doe.epub,${FOLDER}/Sample 3 - Jane Doe.epub`;
        expect(files.join() === want, `the vault has ${files.join()}`);
        const report = await page.run(shown);
        expect(report.text.includes('Saved to'), `the tab shows ${report.text.slice(0, 200)}`);
        expect(report.heading === 'Downloads finished', `the report's heading is ${report.heading}`);

        // From the report itself, a book opens in a tab of its own and the report stays.
        await page.run(runCommand, COMMAND);
        await showing(page, 'the report in front', (s) => s.inFront);
        const { tabs } = await page.run(openedBooks);
        await page.run(openBeside, 'Sample 1');
        const opened = await until(
          () => page.run(openedBooks),
          (o) => o.books.length > 0,
          10_000,
          'the book open'
        );
        expect(opened.books.join() === files[0] && opened.tabs === tabs + 1, `it opened ${JSON.stringify(opened)}`);
        // Closed while it is still opening, it would look for its data in the folder the test deletes at the end.
        await page.run(settledPlace, 10_000);
        const stays = await page.run(shown);
        expect(stays.heading === 'Downloads finished' && stays.rows.length === 2, `the report became ${stays.heading}`);
        await page.run(renameVaultPath, files[1], `${FOLDER}/Moved.epub`);
        const since = await page.run(noticeCount);
        await page.run(openBeside, 'Sample 3');
        const said = await page.run(noticesSince, since, 'Book not found');
        expect(said.includes(`Book not found: ${files[1]}`), `for a moved book, it said ${JSON.stringify(said)}`);
        await page.run(closeBooks);
      });
    },
  },
  {
    name: 'closing the book sources tab stops a download after the current book',
    async run({ page }) {
      await withFeed(page, async (feed) => {
        await openShelf(page);
        await startDownload(page, feed, ['Sample 1', 'Sample 2', 'Sample 3']);
        const from = await page.run(noticeCount);
        await page.run(closePage);

        // A new download waits for the book still arriving.
        await openShelf(page);
        await page.run(select, 'Sample 5');
        await until(
          () => page.run(buttonsPlace),
          (p) => p.pinned,
          5000,
          'the buttons held under a long list'
        );
        await page.run(select, 'Download');
        await showing(page, 'the review', (s) => s.heading === 'Review downloads');
        await until(
          () => page.run(buttonsPlace),
          (p) => !p.pinned && p.below >= 0 && p.below < 30,
          5000,
          'the buttons right under a short list'
        );
        await page.run(select, 'Download 1');
        await new Promise((r) => setTimeout(r, 500));
        const books = () => feed.asked.filter((p) => p.startsWith('/book/')).join();
        expect(books() === '/book/1.epub', `while the first book was held, it asked for ${books()}`);

        feed.release();
        const notices = await page.run(noticesSince, from, 'Downloads stopped', 15_000);
        expect(
          notices.includes('Downloads stopped. 1 saved, 2 not downloaded.'),
          `the notices were ${JSON.stringify(notices)}`
        );
        await showing(page, 'the report of the second download', (s) => s.text.includes('Saved to'));
        expect(books() === '/book/1.epub,/book/5.epub', `in all it asked for ${books()}`);
      });
    },
  },
  {
    name: 'the book sources tab follows its settings, and asks for nothing when it is restored',
    async run({ page }) {
      await withFeed(page, async (feed) => {
        await openShelf(page);
        await page.run(changeInSettings, { feeds: [localFeed(feed.url, { name: 'Renamed' })] });
        const renamed = await showing(page, 'the new name', (s) => s.text.includes('Renamed'));
        expect(renamed.heading === 'Shelf', `a new name moved the page to "${renamed.heading}"`);
        await page.run(changeInSettings, { feeds: [localFeed(feed.url, { enabled: false })] });
        const gone = await showing(page, 'the list of feeds', (s) => s.heading === 'Browse book sources');
        expect(gone.text.includes('was deleted, disabled'), `it shows ${gone.text}`);

        await page.run(changeInSettings, { feeds: [localFeed(feed.url)] });
        await openShelf(page);
        const asked = feed.asked.length;
        // Turns Orbis off and on, which builds the tab again as a restart does.
        await page.run(setDeviceValue, 'bookSourcesEnabled', true);
        const restored = await showing(page, 'the tab restored', (s) => s.rows.includes('Local feed'));
        expect(restored.tabs === 1 && feed.asked.length === asked, `restored, it asked for ${feed.asked.slice(asked)}`);

        await page.run(changeInSettings, { on: false });
        await showing(page, 'the tab closed', (s) => s.tabs === 0);
        await page.run(runCommand, COMMAND);
        expect((await page.run(shown)).tabs === 0, 'the command opened the page with book sources off');
      });
    },
  },
  {
    name: 'a removed download keeps its data, and downloading it again brings back its marks and place',
    async run({ page }) {
      await withFeed(page, async (feed) => {
        const path = pathOf('Sample 1');
        await downloadCataloged(page, ['Sample 1']);
        await page.run(readTenMinutes, path);
        await page.run(openBeside, 'Sample 1');
        await page.run(settledPlace, 10_000);
        await page.run(markParagraphs, [0], 0);
        await page.run(noteParagraph, 1, 'Kept with the book', null);
        await page.run(turnTo, 1, 0);
        const place = await page.run(settledPlace, 10_000);
        const held = await page.run(heldAnnotations);
        await page.run(turnTo, 1, 0);

        await page.run(runCommand, COMMAND);
        await page.run(select, 'Continue');
        await page.run(select, 'back');
        await page.run(select, 'back');
        const [row] = await listed(page, 'Sample 1', 'In your vault');
        expect(row.open, 'a book in the vault has no Open');
        const offered = await page.run(checkInHistory, 'Sample 1');
        expect(offered.join() === 'Remove download (1)', `for a book in the vault it offers ${offered.join()}`);
        await page.run(select, 'Remove download (1)');
        await page.run(answerDialog, 'Remove download');
        await listed(page, 'Sample 1', 'Removed');
        await pastTheMove();
        expect((await page.run(openedBooks)).books.length === 0, 'the removed book is still open');
        expect(
          (await page.run(downloaded)).every((f) => f !== path),
          'the book is still in the vault'
        );
        const kept = await page.run(tracesOf, path);
        expect(
          kept.data.some((f) => f.endsWith('.orbis')),
          `its data is ${kept.data.join()}`
        );
        expect(kept.notes.length === 1, `its title notes are ${kept.notes.join()}`);
        expect((kept.readSec ?? 0) >= 600, `its reading time is ${kept.readSec}`);

        // Restarted, Orbis checks its totals, which leave out books that are gone.
        await page.run(setDeviceValue, 'bookSourcesEnabled', true);
        await listed(page, 'Sample 1', 'Removed');
        await new Promise((resolve) => setTimeout(resolve, 1500));
        const after = await page.run(tracesOf, path);
        expect((after.readSec ?? 0) >= 600, `after a restart its reading time is ${after.readSec}`);

        const again = await page.run(checkInHistory, 'Sample 1');
        expect(again.join() === 'Remove from history (1),Download again (1)', `once removed it offers ${again.join()}`);
        await page.run(select, 'Download again (1)');
        await showing(page, 'the report', (s) => s.text.includes(`Saved to ${path}`));
        expect(
          feed.asked.filter((p) => p.startsWith('/book/')).join() === '/book/1.epub,/book/1.epub',
          `in all it asked for ${feed.asked.join()}`
        );
        const back = await page.run(tracesOf, path);
        expect(back.notes.join() === kept.notes.join(), `its title notes became ${back.notes.join()}`);
        await page.run(openBeside, 'Sample 1');
        const now = await page.run(settledPlace, 10_000);
        expect(now.section === place.section, `it opened at ${JSON.stringify(now)}, not ${JSON.stringify(place)}`);
        const marks = await page.run(heldAnnotations);
        expect(
          held.length === 2 && JSON.stringify(marks) === JSON.stringify(held),
          `its marks and notes became ${JSON.stringify(marks)}`
        );
        await page.run(closeBooks);
      });
    },
  },
  {
    name: "a book's data goes with its record, or when the book is deleted in the file list",
    async run({ page }) {
      await withFeed(page, async () => {
        const [first, second] = [pathOf('Sample 1'), pathOf('Sample 2')];
        await downloadCataloged(page, ['Sample 1', 'Sample 2', 'Sample 3']);
        for (const path of [first, second]) await page.run(readTenMinutes, path);
        await page.run(setHistoryEnabled, true);
        await page.run(select, 'Continue');
        await page.run(select, 'back');
        await page.run(select, 'back');
        await listed(page, 'Sample 1', 'In your vault');

        // Two at once, of which only one was read: the dialog says which.
        await page.run(checkInHistory, 'Sample 1');
        await page.run(checkInHistory, 'Sample 3');
        // The devices whose older version would delete the notes are named, as a sentence names them.
        const today = new Date().toISOString().slice(0, 10);
        for (const key of ['orbis-multi-device', 'orbis-sync-enabled']) await page.run(setDisplay, key, 'true');
        await page.run(setPluginSetting, 'syncDevices', [
          { id: 'oldphone0001', name: 'Old phone', lastSeen: today },
          { id: 'oldtablet001', name: 'Old tablet', lastSeen: today },
        ]);
        try {
          await page.run(select, 'Remove download (2)');
          const older = await page.run(answerDialog, 'Cancel');
          expect(older.includes('update Orbis Reader on Old phone and Old tablet first.'), `it said ${older}`);
        } finally {
          await page.run(setPluginSetting, 'syncDevices', []);
          for (const key of ['orbis-multi-device', 'orbis-sync-enabled']) await page.run(setDisplay, key, '');
        }
        await page.run(select, 'Remove download (2)');
        await page.run(answerDialog, 'Remove download');
        await listed(page, 'Sample 1', 'Removed');
        await listed(page, 'Sample 3', 'Removed');
        await page.run(checkInHistory, 'Sample 1');
        await page.run(checkInHistory, 'Sample 3');
        await page.run(select, 'Remove from history (2)');
        const both = await page.run(answerDialog, 'Cancel');
        expect(both.includes('reading history for “Sample 1” will be removed'), `for two books it asked ${both}`);

        // Never opened, so its title note is all there is, and that isn't removed without asking.
        await page.run(uncheckInHistory, 'Sample 1');
        await page.run(checkInHistory, 'Sample 3');
        await page.run(select, 'Remove from history (1)');
        const asked = await page.run(answerDialog, 'Remove from history');
        expect(
          asked.includes('The title note will be removed too.') && !asked.includes('Your notes'),
          `for a book never opened it asked ${asked}`
        );
        await until(
          () => page.run(tracesOf, pathOf('Sample 3')),
          (t) => !t.notes.length,
          10_000,
          'the title note of a book never opened gone'
        );

        await page.run(checkInHistory, 'Sample 1');
        await page.run(select, 'Remove from history (1)');
        const said = await page.run(answerDialog, 'Remove from history');
        expect(
          said.includes('Your notes, marks and reading history will be removed from your vault.'),
          `it asked ${said}`
        );
        const left = await until(
          () => page.run(historyRows),
          (rows) => rows.length === 1,
          10_000,
          'the record gone'
        );
        expect(left[0].title === 'Sample 2', `the history has ${JSON.stringify(left)}`);
        expect(said.includes('The title note will be removed too.'), `it asked ${said}`);
        const gone = await page.run(tracesOf, first);
        expect(
          !gone.data.length && !gone.notes.length && gone.readSec === null,
          `without its record it has ${JSON.stringify(gone)}`
        );

        await page.run(trashInVault, second);
        await listed(page, 'Sample 2', 'Not in your vault');
        const deleted = await until(
          () => page.run(tracesOf, second),
          (t) => !t.data.length && !t.notes.length,
          15_000,
          'the data of a book deleted in the file list gone'
        );
        expect(deleted.readSec === null, `its reading time is ${deleted.readSec}`);
        const offered = await page.run(checkInHistory, 'Sample 2');
        expect(offered.includes('Download again (1)'), `a deleted book offers ${offered.join()}`);
      });
    },
  },
  {
    name: 'the download history is searched, shown for one source and sorted, and acts only on the books showing',
    async run({ page }) {
      await withFeed(page, async (feed) => {
        const book = (n: number, title: string, author: string, feedId = 'catalog-e2e') => ({
          at: n,
          record: {
            title,
            authors: [author],
            feedId,
            feedName: feedId === 'catalog-e2e' ? 'Local feed' : 'Old feed',
            url: `${new URL(feed.url).origin}/book/${n}.epub`,
            ext: 'epub',
            size: 1,
            downloaded: n * 86_400_000,
            path: `${FOLDER}/${title}.epub`,
          },
        });
        const records = {
          a: book(1, 'The Yard', 'Jane Doe'),
          b: book(2, 'Zebra', 'Adams, Zed'),
          c: book(3, 'Boat', 'Moss, Ann', 'gone'),
        };
        await page.run(downloadHistory, JSON.stringify({ version: 1, deviceId: 'e2e', records }));
        await page.run(runCommand, COMMAND);
        await listed(page, 'Boat', 'Not in your vault. Its feed was deleted or disabled');
        const find = async (control: 'search' | 'Source' | 'Sort by', value: string, want: string) => {
          const got = (await page.run(findInHistory, control, value)).join();
          expect(got === want, `${control} "${value}" shows ${got}, not ${want}`);
        };
        await find('Sort by', 'author', 'Zebra,The Yard,Boat');
        await find('Sort by', 'title', 'Boat,The Yard,Zebra');
        await find('Sort by', 'source', 'Zebra,The Yard,Boat');
        await find('Sort by', 'date', 'Boat,Zebra,The Yard');
        await page.run(reverseHistory, 'Newest first');
        await find('search', '', 'The Yard,Zebra,Boat');
        await page.run(reverseHistory, 'Oldest first');
        await find('Sort by', 'title', 'Boat,The Yard,Zebra');
        await page.run(reverseHistory, 'A to Z');
        await find('search', '', 'Zebra,The Yard,Boat');
        // Choosing a sort starts it the way round it is first wanted.
        await find('Sort by', 'date', 'Boat,Zebra,The Yard');
        await find('Source', 'catalog-e2e', 'Zebra,The Yard');
        await page.run(checkInHistory, 'Zebra');
        const both = await page.run(checkInHistory, 'The Yard');
        expect(both.includes('Download again (2)'), `with two checked it offers ${both.join()}`);
        await find('search', 'doe yard', 'The Yard');
        const one = await page.run(checkInHistory, 'The Yard');
        expect(one.includes('Download again (1)'), `with one of them hidden it offers ${one.join()}`);
        await page.run(select, 'Remove from history (1)');
        // The search stays on, and nothing matches it now.
        await showing(page, 'nothing matching', (s) => s.text.includes('No books match'));
        await find('search', '', 'Zebra');
        await find('Source', '', 'Boat,Zebra');
      });
    },
  },
];
