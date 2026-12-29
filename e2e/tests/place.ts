// A book keeps the reader's place: closed and reopened, through Orbis reloading, behind another tab, and at its cover.

import {
  closeBooks,
  countReportsWithoutText,
  linesInView,
  openBook,
  openInNewTab,
  type Place,
  reloadOrbis,
  reportsWithoutText,
  runCommand,
  savedPlace,
  scrollBy,
  setDisplay,
  settledPlace,
  showBook,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/parts-and-chapters.epub';

function expectSamePlace(now: Place, was: Place, when: string): void {
  expect(
    now.section === was.section && now.loc === was.loc,
    `${when} the book was at section ${now.section}, location ${now.loc}, not section ${was.section}, location ${was.loc}`
  );
  expect(now.onPage, `${when} the page was shifted sideways, off a page boundary`);
}

export const placeTests: E2eTest[] = [
  {
    name: 'a book reopens where the reader left it',
    async run({ page }) {
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      const was = await page.run(turnTo, 5, 1);
      await page.run(closeBooks);
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      expectSamePlace(await page.run(settledPlace, 15_000), was, 'reopened,');
    },
  },
  {
    name: 'a book opened again and again without moving keeps its place, in both modes',
    // Opening reports the start of the file before the place itself. The start was what got saved, so the second time
    // the book opened there.
    async run({ page }) {
      const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
      try {
        for (const flow of ['paginated', 'scrolled']) {
          await page.run(openBook, BOOK, 30_000);
          await dismissDialogs(page);
          await page.run(setDisplay, 'orbis-flow', flow);
          await page.run(settledPlace, 15_000);
          const was = await page.run(turnTo, 5, 1);
          await pause(1500); // the place is saved a second after the page stops
          for (const time of ['first', 'second', 'third']) {
            await page.run(closeBooks);
            await page.run(openBook, BOOK, 30_000);
            await dismissDialogs(page);
            const now = await page.run(settledPlace, 15_000);
            expect(
              now.section === was.section && now.loc === was.loc,
              `${flow}, opened a ${time} time: section ${now.section}, location ${now.loc}, not ${was.section}, ${was.loc}`
            );
            await pause(1500);
            const saved = await page.run(savedPlace, BOOK);
            expect(saved === now.cfi, `${flow}, opened a ${time} time, it saved ${saved}, not ${now.cfi}`);
          }
        }
      } finally {
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'in Scrolled mode, a scroll after the page was resized is saved, and the next resize keeps it',
    // As a phone's keyboard resizes the page, for the command palette. Without foliate patch 45 the scroll after it was
    // never reported, so it wasn't saved, and the next resize went back to where the reader was before it.
    async run({ page }) {
      const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const book = 'fixtures/long-chapter.epub';
      const resize = async (height: number) => {
        await page.send('Emulation.setDeviceMetricsOverride', {
          width: 800,
          height,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await pause(500);
      };
      const keyboard = async () => {
        await resize(500);
        await resize(800);
      };
      try {
        await resize(800);
        await page.run(openBook, book, 30_000);
        await dismissDialogs(page);
        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        await page.run(settledPlace, 15_000);
        await page.run(turnTo, 2, 1);
        for (const time of ['first', 'second']) {
          await keyboard();
          const before = await page.run(savedPlace, book);
          const from = await page.run(scrollBy, 900);
          await pause(1800); // reported once it stops, then saved a second later
          const { cfi } = await page.run(settledPlace, 15_000);
          const at = await page.run(scrollBy, 0);
          expect(at - from > 800, `the ${time} scroll went ${at - from}px, so this shows nothing`);
          const saved = await page.run(savedPlace, book);
          expect(saved === cfi && saved !== before, `the ${time} scroll after a resize left ${saved} saved, at ${cfi}`);
          await keyboard();
          const after = await page.run(scrollBy, 0);
          expect(
            Math.abs(after - at) < 60,
            `resized after the ${time} scroll, the page moved ${Math.round(after - at)}px`
          );
        }
      } finally {
        await page.send('Emulation.clearDeviceMetricsOverride', {});
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'a page too short to show text, as with the keyboard up, keeps the place, also through a reload',
    // The command palette on a phone. foliate named the whole section, which was saved, and *Reload app without saving*
    // then opened the book at its start.
    async run({ page }) {
      const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const book = 'fixtures/long-chapter.epub';
      const resize = async (height: number) => {
        await page.send('Emulation.setDeviceMetricsOverride', {
          width: 800,
          height,
          deviceScaleFactor: 1,
          mobile: false,
        });
        await pause(450);
      };
      try {
        await resize(800);
        await page.run(openBook, book, 30_000);
        await dismissDialogs(page);
        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        await page.run(settledPlace, 15_000);
        await page.run(turnTo, 2, 1);
        await page.run(scrollBy, 2000);
        await page.run(countReportsWithoutText);
        // Whether text is in view depends on what is in the middle of the page: a line, or the space between two.
        for (let i = 0; i < 20 && !(await page.run(reportsWithoutText)); i++) {
          await resize(800);
          await page.run(scrollBy, 37);
          await pause(400);
          await resize(160);
        }
        expect((await page.run(reportsWithoutText)) > 0, 'text was in view every time, so this shows nothing');
        await pause(1500);
        const saved = await page.run(savedPlace, book);
        expect(!!saved && /!\/4.*\/\d+/.test(saved), `with the page too short it saved ${saved}`);
        const at = await page.run(scrollBy, 0);

        expect(await page.run(reloadOrbis, 30_000), 'the book was not shown again after Orbis reloaded');
        await resize(800);
        await dismissDialogs(page);
        await page.run(settledPlace, 15_000);
        const after = await page.run(scrollBy, 0);
        expect(Math.abs(after - at) < 100, `reloaded, it was at ${Math.round(after)}px, not ${Math.round(at)}px`);
      } finally {
        await page.send('Emulation.clearDeviceMetricsOverride', {});
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'in Scrolled mode, Space and Page Down keep the last lines in view, and Space held goes once',
    async run({ page }) {
      const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
      try {
        await page.run(openBook, 'fixtures/long-chapter.epub', 30_000);
        await dismissDialogs(page);
        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        await page.run(settledPlace, 15_000);
        await page.run(turnTo, 2, 1);
        await pause(500);
        for (const [key, held, bar] of [
          [' ', 0, false],
          ['PageDown', 0, false],
          [' ', 6, false],
          ['PageDown', 0, true],
        ] as const) {
          const name = `${key === ' ' ? 'Space' : key}${held ? ', held' : ''}${bar ? ', with the search bar open' : ''}`;
          if (bar) await page.run(runCommand, 'orbis-reader:orbis-open-search');
          if (bar) await pause(400);
          const before = await page.run(linesInView);
          await page.press(key, held);
          await pause(120);
          const midway = (await page.run(linesInView)).at;
          await pause(700);
          const after = await page.run(linesInView);
          const moved = after.at - before.at;
          expect(
            moved > before.size * 0.7 && moved < before.size - 20,
            `${name} moved ${Math.round(moved)}px of a ${Math.round(before.size)}px screen`
          );
          expect(before.last !== '' && after.whole.includes(before.last), `${name} left "${before.last}" cut off`);
          if (!held)
            expect(midway < after.at, `${name} jumped: it was at ${midway} of ${after.at} before the slide's end`);
        }
        const from = await page.run(linesInView);
        await page.press('PageUp');
        await pause(800);
        const back = await page.run(linesInView);
        expect(back.at < from.at - from.size * 0.7, `Page Up went from ${from.at} to ${back.at}`);
      } finally {
        await page.run(setDisplay, 'orbis-flow', 'paginated');
      }
    },
  },
  {
    name: 'a book keeps its place when Orbis reloads',
    async run({ page }) {
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      const was = await page.run(turnTo, 7, 1);
      expect(await page.run(reloadOrbis, 30_000), 'the book was not shown again after Orbis reloaded');
      await dismissDialogs(page);
      expectSamePlace(await page.run(settledPlace, 15_000), was, 'after the reload');
    },
  },
  {
    name: 'a book keeps its place behind another tab',
    // A freeze shows as a test that never finishes, so it is called sooner than the default.
    timeoutMs: 30_000,
    async run({ page }) {
      await page.run(openBook, 'fixtures/technical-book.epub', 30_000);
      await dismissDialogs(page);
      // The chapter with a bordered table. Hiding a book's tab shrinks its pane to nothing, and laying out a bordered
      // table at that size once froze Obsidian (foliate patch 8).
      const was = await page.run(turnTo, 'text/part0002_split_002.html', 0);
      await page.run(openInNewTab, 'fixtures/README.md');
      await new Promise((r) => setTimeout(r, 1500));
      await page.run(showBook);
      expectSamePlace(await page.run(settledPlace, 15_000), was, 'shown again,');
    },
  },
  {
    name: 'a book left at its cover reopens on the cover page',
    async run({ page }) {
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      // Away and back, so the cover is saved as the place rather than being where the book happened to open.
      await page.run(turnTo, 3, 0);
      const was = await page.run(turnTo, 0, 0);
      await page.run(closeBooks);
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      // A cover's saved place holds no text, and once left the page shifted when the pane settled (foliate patch 39).
      expectSamePlace(await page.run(settledPlace, 15_000), was, 'reopened at the cover,');
    },
  },
];
