// The toolbar: the buttons that do not fit beside the progress indicator move to the ⋯ menu, from the middle of the
// list, and the buttons that are off are there too, unless they are taken out of it. The order of the buttons and the
// place of the indicator are the reader's own, and settings has a preview. See src/reader/ToolbarOverflow.ts,
// src/settings-toolbar.ts and docs/design/toolbar-and-panels.md.

import {
  chooseInSettings,
  closeSettings,
  dragInSettings,
  focusIndicator,
  followToolbarPageLink,
  gapInButtons,
  goToBarState,
  indicatorArea,
  noticeCount,
  noticesSince,
  openBook,
  pageNumbers,
  pressSettingsControl,
  pressToolbarButton,
  previewStays,
  readingMode,
  runCommand,
  selectInFocusMode,
  selectUntilBlank,
  setDeviceValue,
  setDisplay,
  setMobileStyling,
  setReaderWidth,
  settingsRowNamesAt,
  settledPlace,
  swipeIgnored,
  toolbarList,
  toolbarPageTitleShows,
  toolbarPreview,
  toolbarShows,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/page-numbers.epub';
const LEFT = ['Navigator', 'Search in book', 'Bookmark this location', 'Listen'];
/** Every button, of which four are off the toolbar by default. */
const ALL = 12;
const OFF = 'Auto-scroll,Reading ruler,Go to location,Scrolled mode';

type Page = Parameters<E2eTest['run']>[0]['page'];

/** The preview in settings has what the toolbar has, in the same places, and what the ⋯ menu has. */
async function previewMatches(page: Page, when: string): Promise<void> {
  const preview = await page.run(toolbarPreview);
  const shows = await page.run(toolbarShows);
  // Two buttons' names say what selecting them does.
  const short = (names: string) => names.replace('Bookmark this location', 'Bookmark').replace('Toggle n', 'N');
  expect(preview.bar === short(shows.across), `${when}, the preview had ${preview.bar}, the toolbar ${shows.across}`);
  expect(preview.menu === short(shows.menu.join()), `${when}, its menu had ${preview.menu}, the ⋯ menu ${shows.menu}`);
}

async function open(page: Page): Promise<void> {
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
    name: 'the toolbar and its preview follow the list in settings, at once and after a restart',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await open(page);
      const rows = await page.run(settingsRowNamesAt, ['Appearance', 'Toolbar']);
      expect(
        rows?.filter(Boolean).join() ===
          'Navigator,Search in book,Bookmark,Listen,Auto-scroll,Reading ruler,Go to location,Note icons,Scrolled mode,' +
            `Display style,AaAnnotation marks,Focus mode,In the More options menu,${OFF}`, // the glyph is text
        `the Toolbar page listed ${rows}`
      );
      await previewMatches(page, 'to begin with');
      const stays = await page.run(previewStays);
      expect(
        stays.scrolled > 0 && Math.abs(stays.top - stays.titleBottom) < 2,
        `scrolled, the preview was not just under the page's title: ${JSON.stringify(stays)}`
      );
      await page.run(pressSettingsControl, 'order-down:navigator');
      const moved = await page.run(toolbarShows);
      expect(
        moved.left.join() === 'Search in book,Navigator,Bookmark this location,Listen',
        `Navigator moved down, the left was ${moved.left}`
      );
      await previewMatches(page, 'Navigator moved down');

      // Off, it is in the ⋯ menu, and off in the second list it is in neither. The others share the sides again.
      await page.run(pressSettingsControl, 'enabled:bookmark');
      const off = await page.run(toolbarShows);
      expect(off.left.length === 4 && off.right.length === 3, `Bookmark off, it was ${off.left} | ${off.right}`);
      expect(off.menu.join() === `Bookmark this location,${OFF}`, `Bookmark off, the ⋯ menu had ${off.menu}`);
      await previewMatches(page, 'Bookmark off');
      await page.run(pressSettingsControl, 'enabled:menu-bookmark');
      const gone = await page.run(toolbarShows);
      expect(gone.menu.join() === OFF, `taken out of the ⋯ menu, it had ${gone.menu}`);
      await previewMatches(page, 'Bookmark taken out of the menu');
      const linked = await page.run(followToolbarPageLink);
      expect(linked.includes('On the toolbar'), `the link led to ${linked}`);
      await page.run(closeSettings);

      // On a narrow screen both ends of the list stay, whatever they are, and the order is there after a restart.
      // The buttons that are off follow it too, in the ⋯ menu: Go to location is before Auto-scroll.
      const order = ['go-to', 'focus', 'listen', 'note-icons', 'navigator', 'search', 'bookmark', 'display-style'];
      await page.run(setDeviceValue, 'toolbarOrder', order);
      await open(page);
      const wide = await page.run(toolbarShows);
      expect(
        wide.across === 'Focus mode,Listen,Toggle note icons,Navigator,*,Search in book,Display style,Annotation marks',
        `reopened, it was ${wide.across}`
      );
      const others = 'Go to location,Auto-scroll,Reading ruler,Scrolled mode';
      expect(wide.menu.join() === others, `reopened, the ⋯ menu had ${wide.menu}`);
      await page.run(setReaderWidth, 300);
      try {
        const narrow = await page.run(toolbarShows);
        const { length } = narrow.left;
        expect(length > 0 && length < 4 && narrow.right.length <= length, `narrow: ${narrow.across}`);
        expect(
          narrow.left.join() === wide.left.slice(0, length).join() &&
            narrow.right.join() === wide.right.slice(-narrow.right.length).join(),
          `at 300px it kept ${narrow.across}, not the ends of the list`
        );
        await page.run(settingsRowNamesAt, ['Appearance', 'Toolbar']);
        await previewMatches(page, 'at 300px');
        await page.run(closeSettings);
      } finally {
        await page.run(setReaderWidth, null);
      }
    },
  },
  {
    name: 'the progress indicator is on the left, in the center, on the right or off, with the buttons away from it',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await open(page);
      const buttons = (await page.run(toolbarShows)).across.split(',').filter((name) => name !== '*');
      await page.run(settingsRowNamesAt, ['Reading behavior']);
      const half = buttons.length / 2;
      const expected: Record<string, string[]> = {
        left: ['*', ...buttons],
        right: [...buttons, '*'],
        off: buttons,
        center: [...buttons.slice(0, half), '*', ...buttons.slice(half)],
      };
      for (const [place, across] of Object.entries(expected)) {
        await page.run(chooseInSettings, 'On the toolbar', place);
        const wide = await page.run(toolbarShows);
        expect(wide.across === across.join(), `${place}, the toolbar was ${wide.across}`);
        expect(wide.tabOrder === wide.across, `${place}, the arrow keys went ${wide.tabOrder}`);
        expect(!wide.overlap, `${place}, the indicator overlapped a button`);
        await page.run(setReaderWidth, 300);
        const narrow = await page.run(toolbarShows);
        await page.run(setReaderWidth, null);
        const kept = narrow.left.length + narrow.right.length;
        expect(kept === narrow.room?.room && kept < buttons.length, `${place}, at 300px it kept ${narrow.across}`);
        expect(
          narrow.across.startsWith(place === 'left' ? '*,Navigator' : 'Navigator') &&
            narrow.across.endsWith(place === 'right' ? 'Focus mode,*' : 'Focus mode') &&
            !narrow.overlap,
          `${place}, at 300px it was ${narrow.across}`
        );
      }
      await page.run(closeSettings);
    },
  },
  {
    name: 'the list in settings names the buttons that do not fit, and has a line at the middle',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await open(page);
      await page.run(setReaderWidth, 300);
      const off = OFF.split(',');
      try {
        for (const place of ['center', 'left', 'right', 'off']) {
          await page.run(settingsRowNamesAt, ['Reading behavior']);
          await page.run(chooseInSettings, 'On the toolbar', place);
          await page.run(settingsRowNamesAt, ['Appearance', 'Toolbar']);
          const check = async (when: string) => {
            const { rows, text } = await page.run(toolbarList);
            const { menu } = await page.run(toolbarPreview);
            const listed = rows.split(',');
            const marked = listed.filter((row) => row.endsWith('!')).map((row) => row.slice(0, -1));
            const missing = menu.split(',').filter((name) => !off.includes(name));
            expect(
              marked.join() === missing.join(),
              `${when}, ${marked} did not fit, and the preview's menu had ${menu}`
            );
            // Of the buttons that are on, as many before the line as after it, or one more.
            const on = listed.filter((row) => !off.includes(row));
            const at = on.indexOf('*');
            expect(at === Math.ceil((on.length - 1) / 2), `${when}, the list was ${rows}`);
            // The ones that did not fit are the closest to the line: together, on both sides of it or next to it.
            const buttons = on.filter((row) => row !== '*');
            const first = buttons.findIndex((row) => row.endsWith('!'));
            const after = buttons.findLastIndex((row) => row.endsWith('!')) + 1;
            const closest = !marked.length || (after - first === marked.length && first <= at && at <= after);
            expect(closest, `${when}, the ones that did not fit were not the closest to the line: ${rows}`);
            expect(text.endsWith('closest to the middle.'), `${when}, the text over the list was "${text}"`);
            return marked;
          };
          const marked = await check(place);
          // With the indicator off there is room for the buttons that are on by default.
          expect(marked.length > 0 === (place !== 'off'), `${place}, at 300px these did not fit: ${marked}`);
          if (place !== 'center') continue;
          // Moved past the line, a button changes places with one on the other side of it.
          for (let i = 0; i < 4; i++) await page.run(pressSettingsControl, 'order-down:listen');
          await check('Listen moved down');
          await page.run(dragInSettings, 'order-up:display-style', 'order-down:navigator');
          await check('Display style dragged to the top');
          const { rows } = await page.run(toolbarList);
          expect(rows.startsWith('Display style,Navigator,'), `dragged to the top, Display style was not: ${rows}`);
          await page.run(pressSettingsControl, 'enabled:navigator');
          off.push('Navigator');
          await check('Navigator off');
        }
        const shows = await page.run(toolbarPageTitleShows);
        expect(shows.every(Boolean), `the page's title was covered: at the top and scrolled, it showed ${shows}`);
      } finally {
        await page.run(setReaderWidth, null);
        await page.run(closeSettings);
      }
    },
  },
  {
    name: 'with the progress indicator off, a phone has room for ten buttons, and the preview has the same gap',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await open(page);
      await page.run(settingsRowNamesAt, ['Appearance', 'Toolbar']);
      for (const id of ['auto-scroll', 'go-to']) await page.run(pressSettingsControl, `enabled:${id}`);
      await page.run(settingsRowNamesAt, ['Reading behavior']);
      await page.run(chooseInSettings, 'On the toolbar', 'off');
      await page.run(setMobileStyling, true);
      try {
        // At 340px one of them doesn't fit, and the gap must not look as if it did.
        for (const [width, fit] of [
          [412, 10],
          [384, 10],
          [340, 8],
        ]) {
          await page.run(setReaderWidth, width);
          const shows = await page.run(toolbarShows);
          const count = shows.left.length + shows.right.length;
          expect(count === fit, `at ${width}px it had ${count}: ${shows.across}, ${JSON.stringify(shows.room)}`);
          await page.run(settingsRowNamesAt, ['Appearance', 'Toolbar']);
          await previewMatches(page, `at ${width}px`);
          const [real, drawn] = [await page.run(gapInButtons, 'toolbar'), await page.run(gapInButtons, 'preview')];
          expect(Math.abs(real - drawn) < 0.5, `at ${width}px the gap was ${real} buttons, the preview's ${drawn}`);
          if (fit < 10) expect(drawn < 2, `at ${width}px the preview had room for another button: ${drawn}`);
        }
      } finally {
        await page.run(setMobileStyling, false);
        await page.run(setReaderWidth, null);
        await page.run(closeSettings); // its window would keep the focus from the tests after this one
      }
    },
  },
  {
    name: 'in Focus mode the progress indicator has a place of its own, and each command changes one of the two',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await open(page);
      const toolbar = async () => ((await page.run(toolbarShows)).across.includes('*') ? 'on' : 'off');
      const command = async (id: string) => {
        const from = await page.run(noticeCount);
        await page.run(runCommand, `orbis-reader:orbis-${id}`);
        return (await page.run(noticesSince, from, 'progress indicator', 500)).join();
      };
      const TOOLBAR = 'toggle-reading-progress-indicator';
      const FOCUS = 'toggle-focus-mode-progress-indicator';
      const FOCUS_MODE = 'orbis-reader:orbis-toggle-focus-mode';

      // With the book in Focus mode, a choice in settings shows at once, and an edge stays an edge on a phone's width.
      await page.run(runCommand, FOCUS_MODE);
      await page.run(settingsRowNamesAt, ['Reading behavior']);
      for (const place of ['left', 'center', 'off', 'right']) {
        await page.run(chooseInSettings, 'In Focus mode', place);
        for (const width of [null, 360]) {
          await page.run(setReaderWidth, width);
          const is = await page.run(focusIndicator);
          expect(is.place === place && is.inside, `${place}, ${width ?? 'wide'}: it was ${JSON.stringify(is)}`);
        }
        await page.run(setReaderWidth, null);
      }
      await page.run(closeSettings);

      // The one on screen changes without a notice. The other one says what changed.
      const quiet = await command(FOCUS);
      const hidden = await page.run(focusIndicator);
      expect(hidden.place === 'off' && !quiet, `turned off, it was ${hidden.place}, with the notice "${quiet}"`);
      await command(FOCUS);
      const said = await command(TOOLBAR);
      expect(said === 'Toolbar progress indicator: off', `the toolbar's, in Focus mode, said "${said}"`);
      const back = await page.run(focusIndicator);
      expect(back.place === 'right', `turned on again, it was ${back.place}`);

      await page.run(runCommand, FOCUS_MODE);
      expect((await toolbar()) === 'off', 'out of Focus mode, the indicator was still on the toolbar');
      const again = await command(TOOLBAR);
      expect((await toolbar()) === 'on' && !again, `turned on again, it was off, or a notice said "${again}"`);
      const other = await command(FOCUS);
      expect(other === 'Focus mode progress indicator: off', `Focus mode's, out of Focus mode, said "${other}"`);
      expect((await toolbar()) === 'on', "Focus mode's command took the indicator off the toolbar");
    },
  },
  {
    name: "the progress indicator is easy to select when it is blank, and a swipe on it is not one of Obsidian's",
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-percent');
      await open(page);
      await page.run(setMobileStyling, true);
      await page.run(setReaderWidth, 412);
      try {
        // As wide blank as with text, at least a finger's height, and never over a button.
        for (const place of ['center', 'left', 'right']) {
          await page.run(settingsRowNamesAt, ['Reading behavior']);
          await page.run(chooseInSettings, 'On the toolbar', place);
          await page.run(closeSettings);
          const buttons = (await page.run(toolbarShows)).across;
          await page.run(selectUntilBlank, 'toolbar');
          const blank = await page.run(indicatorArea, 'toolbar');
          await page.run(runCommand, 'orbis-reader:orbis-cycle-reading-progress-display');
          const shown = await page.run(indicatorArea, 'toolbar');
          for (const is of [blank, shown]) {
            const good = is.across >= 100 && is.down >= 40 && !is.covers.length;
            expect(good, `on the toolbar, ${place}, "${is.text}": ${JSON.stringify(is)}`);
          }
          expect(!blank.text && !!shown.text, `it was "${blank.text}", then "${shown.text}"`);
          const after = (await page.run(toolbarShows)).across;
          expect(after === buttons, `${place}, the buttons went from ${buttons} to ${after}`);
        }

        // In Focus mode, the whole width while it is blank, and only around the text otherwise.
        await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
        await page.run(settledPlace, 15_000); // the page is laid out twice, which can change the percentage by one
        const name = await page.run(selectUntilBlank, 'focus');
        expect(name === 'Select to cycle progress mode', `blank, a screen reader called it "${name}"`);
        const blank = await page.run(indicatorArea, 'focus');
        expect(blank.across >= blank.page - 2 && blank.down >= 44, `blank in Focus mode: ${JSON.stringify(blank)}`);
        await page.run(selectInFocusMode, 12, 12);
        const shown = await page.run(indicatorArea, 'focus');
        const around = shown.across >= 118 && shown.across < shown.page / 2 && shown.down >= 40;
        expect(!!shown.text && around, `selected at the corner, in Focus mode: ${JSON.stringify(shown)}`);
        await page.run(selectInFocusMode, 12, 12);
        const still = await page.run(indicatorArea, 'focus');
        expect(still.text === shown.text, `the corner changed it from "${shown.text}" to "${still.text}"`);

        const ignored = await page.run(swipeIgnored, ['.orbis-loc-label', '.orbis-focus-progress']);
        expect(Object.values(ignored).every(Boolean), `Obsidian's swipe was on: ${JSON.stringify(ignored)}`);
        await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
      } finally {
        await page.run(setMobileStyling, false);
        await page.run(setReaderWidth, null);
      }
    },
  },
  {
    name: 'the Scrolled mode button changes the mode and back at the same place, and a comic has no such mode',
    async run({ page }) {
      await page.run(setDeviceValue, 'showScrolledModeButton', true);
      await open(page);
      await page.run(turnTo, 3, 1);
      const before = await page.run(readingMode);
      const starts = before.text.slice(0, 30);
      expect(starts.length === 30, `the page had only "${before.text}"`);
      expect(!before.scrolled && !before.active, `in Paged mode: ${JSON.stringify(before)}`);
      try {
        for (const scrolled of [true, false, true, false]) {
          await page.run(pressToolbarButton, 'Scrolled mode');
          await page.run(settledPlace, 15_000);
          const now = await page.run(readingMode);
          expect(now.scrolled === scrolled && now.active === scrolled, `selected, it was ${JSON.stringify(now)}`);
          // In Scrolled mode the page's first line can be a fraction of a pixel over the edge, as on a screen scaled to
          // 125%. foliate then says that the page starts on the line after it.
          const at = now.text ? before.text.indexOf(now.text.slice(0, 30)) : -1;
          const most = scrolled ? before.text.length / 10 : 0;
          expect(at >= 0 && at <= most, `the page started at "${now.text.slice(0, 30)}", not "${starts}"`);
        }
        await page.run(openBook, 'fixtures/sample-comic.cbz', 30_000);
        await dismissDialogs(page);
        const from = await page.run(noticeCount);
        await page.run(pressToolbarButton, 'Scrolled mode');
        const said = await page.run(noticesSince, from, 'Scrolled mode');
        expect(said.includes("Scrolled mode isn't available for this book."), `a comic said ${JSON.stringify(said)}`);
        expect((await page.run(readingMode)).saved === 'paginated', 'in a comic the button changed the mode');
      } finally {
        await page.run(setDisplay, 'orbis-flow', 'paginated');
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
