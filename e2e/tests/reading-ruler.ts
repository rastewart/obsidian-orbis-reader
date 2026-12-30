// The reading ruler in Scrolled mode: which lines it leaves clear, that the page still works under it, and what it makes
// way for. The sums behind the band are in src/__tests__/ruler-place.test.ts. See docs/design/reading-ruler.md.

import {
  autoScrollState,
  chooseInSettings,
  closeSettings,
  marksBarUp,
  noticeCount,
  noticesSince,
  openBook,
  pressAutoScroll,
  readingRuler,
  runCommand,
  scrollBy,
  searchFor,
  setDeviceValue,
  setDisplay,
  settingsRowNamesAt,
  settledPlace,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

type Page = Parameters<E2eTest['run']>[0]['page'];

const LONG = 'fixtures/long-chapter.epub';
const TOGGLE = 'orbis-reader:orbis-toggle-reading-ruler';
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The long chapter's second section in Scrolled mode, from its start, with the ruler on. */
async function openWithRuler(page: Page): Promise<void> {
  await page.run(openBook, LONG, 30_000);
  await dismissDialogs(page);
  await page.run(setDisplay, 'orbis-flow', 'scrolled');
  await page.run(settledPlace, 15_000);
  await page.run(turnTo, 2, 0);
  await page.run(runCommand, TOGGLE);
  await pause(500);
}

/** Runs a test, then puts the ruler and the reading mode back as the other tests expect them. */
async function withRulerOffAfter(page: Page, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } finally {
    await page.run(closeSettings);
    await page.run(setDisplay, 'orbis-flow', 'paginated');
    await page.run(setDeviceValue, 'readingRulerLines', 3);
    await page.run(setDeviceValue, 'readingRulerDimming', 'medium');
    await page.run(setDeviceValue, 'readingRuler', false);
  }
}

export const readingRulerTests: E2eTest[] = [
  {
    name: 'the reading ruler leaves whole lines clear, from the first line of a section to the last',
    run: ({ page }) =>
      withRulerOffAfter(page, async () => {
        await openWithRuler(page);
        const start = await page.run(readingRuler);
        expect(start.shown && start.clear[0] === start.first, `at the start: ${JSON.stringify(start)}`);

        for (const by of [907, 331, 1213]) {
          await page.run(scrollBy, by);
          await pause(700);
          const mid = await page.run(readingRuler);
          expect(mid.clear.length === 3 && mid.cut === 0, `${by}px on: ${JSON.stringify(mid)}`);
          expect(Math.abs(mid.middle - 1 / 3) < 0.05, `${by}px on, the band was ${mid.middle} of the way down`);
        }

        await page.run(scrollBy, 1e6);
        await pause(700);
        const end = await page.run(readingRuler);
        expect(end.clear.at(-1) === end.last && end.cut === 0, `at the end: ${JSON.stringify(end)}`);
        expect(!end.buttonDimmed, 'the Next section button was dimmed');
      }),
  },
  {
    name: 'the page still works under the reading ruler, and its settings apply to the open book',
    run: ({ page }) =>
      withRulerOffAfter(page, async () => {
        await openWithRuler(page);
        await page.run(scrollBy, 900);
        await pause(700);
        const { dimmed } = await page.run(readingRuler);
        const { x, y } = dimmed;
        const before = (await page.run(autoScrollState)).at;
        await page.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 200 });
        await pause(900);
        const moved = (await page.run(autoScrollState)).at - before;
        expect(moved > 100, `a wheel over the dimmed text moved it ${Math.round(moved)}px`);

        // A word in the dimmed text, selected with two clicks as a mouse makes them.
        const word = (await page.run(readingRuler)).dimmed;
        for (const clickCount of [1, 2])
          for (const type of ['mousePressed', 'mouseReleased'])
            await page.send('Input.dispatchMouseEvent', { type, x: word.x, y: word.y, button: 'left', clickCount });
        await pause(500);
        const { selected } = await page.run(marksBarUp);
        expect(/^\S+\s?$/.test(selected), `two clicks selected "${selected}", over ${word.reaches}`);

        await page.run(settingsRowNamesAt, ['Reading behavior']);
        for (const [lines, dimming, opacity] of [
          ['1', 'light', 0.4],
          ['5', 'strong', 0.8],
        ] as const) {
          await page.run(chooseInSettings, 'Height', lines);
          await page.run(chooseInSettings, 'Dimming', dimming);
          await pause(500);
          const now = await page.run(readingRuler);
          expect(
            now.clear.length === Number(lines) && now.dimming === opacity,
            `with ${lines} and ${dimming}: ${JSON.stringify(now)}`
          );
        }
      }),
  },
  {
    name: 'with auto-scroll the reading ruler stays still while the text moves, and has whole lines once it pauses',
    run: ({ page }) =>
      withRulerOffAfter(page, async () => {
        await openWithRuler(page);
        await page.run(runCommand, 'orbis-reader:orbis-toggle-auto-scroll');
        await pause(300);
        for (let i = 0; i < 8; i++) await page.run(pressAutoScroll, 'Faster');
        // From the first line, the band goes down the page as the text goes up.
        const { top } = await page.run(readingRuler);
        await page.run(pressAutoScroll, 'Play');
        await pause(2000);
        const { top: lower } = await page.run(readingRuler);
        expect(lower > top + 0.01, `at the start the band went from ${top} to ${lower}`);
        await page.run(pressAutoScroll, 'Pause');

        await page.run(scrollBy, 1500);
        await pause(700);
        await page.run(pressAutoScroll, 'Play');
        await pause(400);
        const from = { at: (await page.run(autoScrollState)).at, top: (await page.run(readingRuler)).top };
        await pause(1500);
        const to = { at: (await page.run(autoScrollState)).at, top: (await page.run(readingRuler)).top };
        expect(to.at - from.at > 20, `the text moved ${to.at - from.at}px`);
        expect(Math.abs(to.top - from.top) < 0.001, `the band went from ${from.top} to ${to.top}`);
        await page.run(pressAutoScroll, 'Pause');
        await pause(700);
        const still = await page.run(readingRuler);
        expect(still.clear.length === 3 && still.cut === 0, `after a pause: ${JSON.stringify(still)}`);
        await page.run(pressAutoScroll, 'Close auto-scroll');
      }),
  },
  {
    name: 'the reading ruler is only for Scrolled mode, and makes way for a search',
    run: ({ page }) =>
      withRulerOffAfter(page, async () => {
        await page.run(openBook, LONG, 30_000);
        await dismissDialogs(page);
        const from = await page.run(noticeCount);
        await page.run(runCommand, TOGGLE);
        const notices = await page.run(noticesSince, from, 'Scrolled mode');
        expect(
          notices.includes('The reading ruler is only available in Scrolled mode.'),
          `in Paged mode it said ${JSON.stringify(notices)}`
        );
        expect(!(await page.run(readingRuler)).shown, 'it showed in Paged mode');

        await openWithRuler(page);
        expect((await page.run(readingRuler)).shown, 'it did not show in Scrolled mode');
        await page.run(setDisplay, 'orbis-flow', 'paginated');
        await pause(700);
        expect(!(await page.run(readingRuler)).shown, 'it stayed in Paged mode');
        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        await pause(700);
        expect((await page.run(readingRuler)).shown, 'it did not come back in Scrolled mode');

        // In Focus mode the search bar is in another place.
        for (const mode of ['', ' in Focus mode']) {
          if (mode) await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
          await page.run(searchFor, 'lantern', 15_000);
          await pause(300);
          expect(!(await page.run(readingRuler)).shown, `it dimmed the page during a search${mode}`);
          await page.press('Escape');
          await pause(700);
          expect((await page.run(readingRuler)).shown, `it did not come back after the search${mode}`);
        }
        await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
      }),
  },
  {
    name: 'in Scrolled mode a new theme leaves the whole section, and the place in it',
    run: ({ page }) =>
      withRulerOffAfter(page, async () => {
        await page.run(openBook, LONG, 30_000);
        await dismissDialogs(page);
        await page.run(setDisplay, 'orbis-flow', 'scrolled');
        await page.run(settledPlace, 15_000);
        await page.run(turnTo, 2, 0);
        await page.run(scrollBy, 900);
        await pause(500);
        const before = await page.run(autoScrollState);
        try {
          await page.run(setDisplay, 'orbis-theme', 'sepia');
          await pause(900);
          const after = await page.run(autoScrollState);
          expect(Math.abs(after.end - before.end) < 2, `its last screen went from ${before.end}px to ${after.end}px`);
          expect(Math.abs(after.at - before.at) < 40, `the place went from ${before.at}px to ${after.at}px`);
        } finally {
          await page.run(setDisplay, 'orbis-theme', 'auto');
        }
      }),
  },
];
