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
  noticeCount,
  noticesSince,
  renameVaultPath,
  runCommand,
  setDeviceValue,
  setPluginSetting,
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

/** Turns book sources on with the local feed alone, runs the test, and puts the vault back. */
async function withFeed(page: Page, run: (feed: Feed) => Promise<void>): Promise<void> {
  const feed = await serveFeed();
  try {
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
];
