// The toolbar on a narrow screen: the buttons that do not fit beside the progress indicator move to the ⋯ menu, the
// same number on each side and nearest the indicator first, and the buttons hidden in settings are there too. See
// src/reader/ToolbarOverflow.ts and docs/design/toolbar-and-panels.md.

import { openBook, pageNumbers, setDeviceValue, setMobileStyling, setReaderWidth, toolbarShows } from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/page-numbers.epub';
const LEFT = ['Navigator', 'Search in book', 'Bookmark this location', 'Listen'];
/** Every button, of which Auto-scroll is off the toolbar by default. */
const ALL = 9;

async function open(page: Parameters<E2eTest['run']>[0]['page']): Promise<void> {
  await page.run(openBook, BOOK, 30_000);
  await dismissDialogs(page);
  await page.run(pageNumbers, 30_000);
}

export const toolbarTests: E2eTest[] = [
  {
    name: 'on a narrow screen the toolbar keeps the outer buttons, the same number on each side, and the ⋯ menu has the rest',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await open(page);
      const wide = await page.run(toolbarShows);
      expect(
        wide.left.length === 4 && wide.right.length === 4,
        `wide, the toolbar showed ${wide.left} | ${wide.right}`
      );
      expect(wide.menu.join() === 'Auto-scroll', `wide, the ⋯ menu offered ${wide.menu.join(', ')}`);

      await page.run(setReaderWidth, 300);
      const narrow = await page.run(toolbarShows);
      // Room for the book's own widest label, not the stand-in used before its locations are counted.
      expect(
        !!narrow.room && !narrow.room.labels.some((l) => l.includes('9,999')),
        `the toolbar kept room for ${JSON.stringify(narrow.room?.labels)}`
      );
      expect(narrow.left.length < 4, `at 300px the toolbar still showed all of ${narrow.left}`);
      expect(narrow.left.length === narrow.right.length, `at 300px the sides were ${narrow.left} | ${narrow.right}`);
      expect(
        narrow.left.join() === LEFT.slice(0, narrow.left.length).join(),
        `at 300px the left kept ${narrow.left}, not its outer buttons`
      );
      expect(narrow.right.includes('Focus mode'), `at 300px the right lost its outer button: ${narrow.right}`);
      expect(!narrow.overlap, 'at 300px the progress indicator overlapped a button');
      expect(narrow.menu.includes('Listen'), `at 300px the ⋯ menu offered ${narrow.menu.join(', ')}`);
      expect(
        narrow.menu.length === ALL - narrow.left.length - narrow.right.length,
        `at 300px the ⋯ menu offered ${narrow.menu.join(', ')}`
      );

      // With a phone's styling, whose own rules give the buttons a display: the moved ones still leave the toolbar.
      await page.run(setMobileStyling, true);
      try {
        const phone = await page.run(toolbarShows);
        expect(
          phone.left.join() === narrow.left.join() && phone.right.join() === narrow.right.join(),
          `with mobile styling the toolbar showed ${phone.left} | ${phone.right}, not ${narrow.left} | ${narrow.right}`
        );
        expect(
          phone.menu.length === ALL - phone.left.length - phone.right.length,
          `with mobile styling the ⋯ menu offered ${phone.menu.join(', ')}, some of them still on the toolbar`
        );
      } finally {
        await page.run(setMobileStyling, false);
      }

      await page.run(setReaderWidth, null);
      const back = await page.run(toolbarShows);
      expect(back.menu.join() === 'Auto-scroll', `widened again, the ⋯ menu still offered ${back.menu.join(', ')}`);
    },
  },
  {
    name: 'a button hidden in settings is in the ⋯ menu',
    async run({ page }) {
      await page.run(setDeviceValue, 'showBookmarkButton', false);
      await open(page);
      const shows = await page.run(toolbarShows);
      expect(!shows.left.includes('Bookmark this location'), 'the hidden bookmark button was on the toolbar');
      expect(shows.menu.join() === 'Bookmark this location,Auto-scroll', `the ⋯ menu offered ${shows.menu.join(', ')}`);

      await page.run(setDeviceValue, 'showAutoScrollButton', true);
      await open(page);
      const on = await page.run(toolbarShows);
      expect(on.left.at(-1) === 'Auto-scroll', `turned on in settings, the left of the toolbar was ${on.left}`);
    },
  },
];
