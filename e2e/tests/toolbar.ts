// The toolbar on a narrow screen: the buttons that do not fit beside the progress indicator move to the ⋯ menu, the
// same number on each side and nearest the indicator first, and the buttons hidden in settings are there too. See
// src/reader/ToolbarOverflow.ts and docs/design/toolbar-and-panels.md. And the order of the buttons, which is the
// reader's own.

import {
  closeSettings,
  goToBarState,
  openBook,
  pageNumbers,
  pressSettingsControl,
  pressToolbarButton,
  setDeviceValue,
  setMobileStyling,
  setReaderWidth,
  settingsRowNamesAt,
  toolbarShows,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/page-numbers.epub';
const LEFT = ['Navigator', 'Search in book', 'Bookmark this location', 'Listen'];
/** Every button, of which two are off the toolbar by default. */
const ALL = 10;
const OFF = 'Auto-scroll,Go to location';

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
      expect(wide.menu.join() === OFF, `wide, the ⋯ menu offered ${wide.menu.join(', ')}`);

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
      expect(back.menu.join() === OFF, `widened again, the ⋯ menu still offered ${back.menu.join(', ')}`);
    },
  },
  {
    name: 'a button hidden in settings is in the ⋯ menu',
    async run({ page }) {
      await page.run(setDeviceValue, 'showBookmarkButton', false);
      await open(page);
      const shows = await page.run(toolbarShows);
      expect(!shows.left.includes('Bookmark this location'), 'the hidden bookmark button was on the toolbar');
      expect(shows.menu.join() === `Bookmark this location,${OFF}`, `the ⋯ menu offered ${shows.menu.join(', ')}`);

      await page.run(setDeviceValue, 'showAutoScrollButton', true);
      await open(page);
      const on = await page.run(toolbarShows);
      expect(on.left.at(-1) === 'Auto-scroll', `turned on in settings, the left of the toolbar was ${on.left}`);
    },
  },
  {
    name: 'the toolbar follows the order in settings, at once, and what is above the indicator is on the left',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await open(page);
      const rows = await page.run(settingsRowNamesAt, ['Appearance', 'Toolbar']);
      expect(
        rows?.filter(Boolean).join() ===
          'Navigator,Search in book,Bookmark,Listen,Auto-scroll,Go to location,Reading progress indicator,' +
            'Note icons,Display style,AaAnnotation marks,Focus mode', // the marks button's glyph is drawn text
        `the Toolbar page listed ${rows}`
      );
      await page.run(pressSettingsControl, 'order-down:navigator');
      const moved = await page.run(toolbarShows);
      expect(
        moved.left.slice(0, 2).join() === 'Search in book,Navigator',
        `Navigator moved down, it was ${moved.left}`
      );
      // Past the indicator, it changes sides.
      await page.run(pressSettingsControl, 'order-up:note-icons');
      const crossed = await page.run(toolbarShows);
      expect(
        crossed.left.at(-1) === 'Toggle note icons' && crossed.right.length === 3 && !crossed.overlap,
        `Note icons moved above the indicator, it was ${crossed.left} | ${crossed.right}`
      );
      await page.run(closeSettings);

      // On a narrow screen the outer buttons stay, whichever they are, and the order is there after a restart.
      const order = ['focus', 'listen', 'note-icons', 'navigator', 'progress', 'search', 'bookmark', 'display-style'];
      await page.run(setDeviceValue, 'toolbarOrder', order);
      await open(page);
      const wide = await page.run(toolbarShows);
      expect(
        wide.left.join() === 'Focus mode,Listen,Toggle note icons,Navigator' &&
          wide.right.join() === 'Search in book,Bookmark this location,Display style,Annotation marks',
        `reopened, it was ${wide.left} | ${wide.right}`
      );
      await page.run(setReaderWidth, 300);
      try {
        const narrow = await page.run(toolbarShows);
        const { length } = narrow.left;
        expect(length > 0 && length < 4 && narrow.right.length === length, `narrow: ${narrow.left} | ${narrow.right}`);
        expect(
          narrow.left.join() === wide.left.slice(0, length).join() &&
            narrow.right.join() === wide.right.slice(-length).join(),
          `at 300px it kept ${narrow.left} | ${narrow.right}, not the outer buttons`
        );
        expect(narrow.menu.length === ALL - 2 * length, `at 300px the ⋯ menu offered ${narrow.menu.join(', ')}`);
      } finally {
        await page.run(setReaderWidth, null);
      }
    },
  },
  {
    name: 'the Go to location button opens and closes its bar',
    async run({ page }) {
      await page.run(setDeviceValue, 'showGoToButton', true);
      await open(page);
      for (const open of [true, false]) {
        await page.run(pressToolbarButton, 'Go to location');
        const state = await page.run(goToBarState);
        expect(state.open === open && state.active === open, `selected, the bar was ${JSON.stringify(state)}`);
      }
    },
  },
];
