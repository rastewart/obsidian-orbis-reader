// Auto-scroll: the bar, the text moving by itself in Scrolled mode, and what pauses it. The speed rules and how the text
// gives way to a finger or another scroll are in src/__tests__/auto-scroll-speed.test.ts and text-mover.test.ts. See
// docs/design/auto-scroll.md.

import {
  autoScrollState,
  markParagraphs,
  marksBarUp,
  noticeCount,
  noticesSince,
  openBook,
  paragraphOnScreen,
  pressAutoScroll,
  runCommand,
  savedPlace,
  scrollBy,
  setDisplay,
  settledPlace,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

type Page = Parameters<E2eTest['run']>[0]['page'];

const LONG = 'fixtures/long-chapter.epub';
const TOGGLE = 'orbis-reader:orbis-toggle-auto-scroll';
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** `book` in Scrolled mode at `section`, with the bar open. */
async function openBar(page: Page, book: string, section: number): Promise<void> {
  await page.run(openBook, book, 30_000);
  await dismissDialogs(page);
  await page.run(setDisplay, 'orbis-flow', 'scrolled');
  await page.run(settledPlace, 15_000);
  await page.run(turnTo, section, 0);
  await page.run(runCommand, TOGGLE);
  await pause(300);
}

/** How far the text moves in `ms`, in px. */
async function moves(page: Page, ms: number): Promise<number> {
  const from = (await page.run(autoScrollState)).at;
  await pause(ms);
  return (await page.run(autoScrollState)).at - from;
}

async function expectPlaying(page: Page, playing: boolean, when: string): Promise<void> {
  const state = await page.run(autoScrollState);
  expect(state.playing === playing, `${when}, auto-scroll was ${state.playing ? 'playing' : 'paused'}`);
}

async function untilPaused(page: Page, timeoutMs: number): Promise<void> {
  for (const started = Date.now(); Date.now() - started < timeoutMs; await pause(100))
    if (!(await page.run(autoScrollState)).playing) return;
}

async function inPagedModeAfter(page: Page, run: () => Promise<void>): Promise<void> {
  try {
    await run();
  } finally {
    await page.run(setDisplay, 'orbis-flow', 'paginated');
  }
}

export const autoScrollTests: E2eTest[] = [
  {
    name: 'auto-scroll opens paused, and moves the text at the speed on its bar',
    run: ({ page }) =>
      inPagedModeAfter(page, async () => {
        await page.run(openBook, LONG, 30_000);
        await dismissDialogs(page);
        const from = await page.run(noticeCount);
        await page.run(runCommand, TOGGLE);
        const notices = await page.run(noticesSince, from, 'Scrolled mode');
        expect(notices.join() === 'Auto-scroll is only available in Scrolled mode.', `in Paged mode: ${notices}`);
        expect(!(await page.run(autoScrollState)).open, 'the bar opened in Paged mode');

        await openBar(page, LONG, 2);
        const opened = await page.run(autoScrollState);
        expect(opened.open && opened.speed === '200 wpm', `it opened as ${JSON.stringify(opened)}`);
        expect((await moves(page, 700)) === 0, 'the text moved before Play');

        await page.run(pressAutoScroll, 'Play');
        await pause(300);
        const started = Date.now();
        const moved = await moves(page, 4000);
        const speed = moved / ((Date.now() - started) / 1000);
        expect(
          Math.abs(speed / opened.expected - 1) < 0.1,
          `at 200 wpm it went ${speed.toFixed(1)}px a second, not ${opened.expected.toFixed(1)}`
        );
        for (let i = 0; i < 8; i++) await page.run(pressAutoScroll, 'Faster');
        expect((await page.run(autoScrollState)).speed === '400 wpm', 'eight presses of + were not 400 wpm');
        const faster = (await moves(page, 2000)) / 2;
        expect(faster > opened.expected * 1.7, `at 400 wpm it went ${faster.toFixed(1)}px a second`);

        await page.run(pressAutoScroll, 'Pause');
        expect((await moves(page, 700)) === 0, 'the text moved after Pause');
        // Space with the keyboard on the book, once however long it's pressed. It turns no page while the bar is open.
        await page.run(() => document.querySelector<HTMLElement>('.orbis-auto-scroll-bar button')?.blur());
        await page.press(' ', 4);
        await expectPlaying(page, true, 'after Space');
        await page.press(' ');
        await expectPlaying(page, false, 'after Space again');
        await page.press('Escape');
        expect(!(await page.run(autoScrollState)).open, 'Escape left the bar open');

        await page.run(runCommand, TOGGLE);
        const again = await page.run(autoScrollState);
        expect(again.open && !again.playing && again.speed === '400 wpm', `reopened: ${JSON.stringify(again)}`);
      }),
  },
  {
    name: 'a tap or a click only pauses auto-scroll, and a drag moves the text',
    run: ({ page }) =>
      inPagedModeAfter(page, async () => {
        await page.run(openBook, LONG, 30_000);
        await dismissDialogs(page);
        await page.run(markParagraphs, [0, 1], 300, 1);
        const { section } = await page.run(autoScrollState);
        await openBar(page, LONG, section);
        const barUp = async () => {
          await pause(500);
          return (await page.run(marksBarUp)).shown;
        };
        const play = async () => {
          await page.run(pressAutoScroll, 'Play');
          await pause(300);
        };
        // On a highlight, which the same click opens while the text is still.
        for (const [how, act] of [
          ['a click', (x: number, y: number) => page.click(x, y)],
          ['a tap', (x: number, y: number) => page.touch(x, y)],
        ] as const) {
          await play();
          const at = await page.run(paragraphOnScreen, 1);
          await act(at.x, at.y);
          await expectPlaying(page, false, `after ${how}`);
          expect(!(await barUp()), `${how} that paused it also opened the highlight`);
        }
        await play();
        const beside = await page.run(paragraphOnScreen, 1);
        await page.touch(beside.margin, beside.y);
        await expectPlaying(page, false, 'after a tap in the margin');

        await play();
        const { at: before } = await page.run(autoScrollState);
        const line = await page.run(paragraphOnScreen, 2);
        await page.touch(line.x, line.y, 150, 600);
        const { at: after } = await page.run(autoScrollState);
        expect(after - before > 100, `a drag of 150px moved the text ${Math.round(after - before)}px`);
        await pause(800);
        await expectPlaying(page, true, 'after a drag');
        expect((await moves(page, 1000)) > 0, 'the text did not go on after a drag');

        await page.run(pressAutoScroll, 'Pause');
        await page.run(scrollBy, -400);
        await pause(400);
        const still = await page.run(paragraphOnScreen, 1);
        await page.click(still.x, still.y);
        expect(await barUp(), 'a click on the highlight did not open it with the text still, so this shows nothing');
        await page.press('Escape');
      }),
  },
  {
    name: 'auto-scroll pauses for selected words and for a dialog, and closes for another bar and for Paged mode',
    run: ({ page }) =>
      inPagedModeAfter(page, async () => {
        await openBar(page, LONG, 2);
        const play = async () => {
          await page.run(pressAutoScroll, 'Play');
          await pause(300);
        };
        await play();
        await page.run(() => {
          const view = (
            window as unknown as {
              app: { workspace: { getLeavesOfType(t: string): { view: { currentSectionDoc(): Document } }[] } };
            }
          ).app.workspace.getLeavesOfType('orbis-reader')[0].view;
          const doc = view.currentSectionDoc();
          const words = doc.querySelectorAll('p')[1].firstChild as Text;
          doc.getSelection()?.setBaseAndExtent(words, 0, words, 12);
        });
        await pause(200);
        await expectPlaying(page, false, 'with words selected');

        await play();
        await expectPlaying(page, true, 'after Play, which lets go of a selection');
        await page.run(runCommand, 'command-palette:open');
        await pause(500);
        await expectPlaying(page, false, 'with the command palette open');
        await page.press('Escape');
        await pause(300);
        expect((await page.run(autoScrollState)).open, 'the command palette closed the bar');

        // In Focus mode the bar stays, and so does the text's place.
        await play();
        await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
        await pause(800);
        const focused = await page.run(autoScrollState);
        expect(focused.open && focused.playing, `in Focus mode: ${JSON.stringify(focused)}`);
        await page.run(runCommand, 'orbis-reader:orbis-toggle-focus-mode');
        await pause(600);

        // Listen closes it the same way, and isn't opened here because it asks for a voice first.
        for (const [bar, command] of [
          ['search', 'orbis-reader:orbis-open-search'],
          ['Go to location', 'orbis-reader:orbis-go-to-location'],
        ]) {
          await page.run(runCommand, command);
          await pause(400);
          const other = await page.run(autoScrollState);
          expect(!other.open && !other.playing, `with the ${bar} bar open: ${JSON.stringify(other)}`);
          await page.run(runCommand, TOGGLE);
          await play();
          await expectPlaying(page, true, `opened again after the ${bar} bar`);
        }
        await page.run(setDisplay, 'orbis-flow', 'paginated');
        await pause(600);
        const paged = await page.run(autoScrollState);
        expect(!paged.open && !paged.playing, `in Paged mode: ${JSON.stringify(paged)}`);
      }),
  },
  {
    name: 'auto-scroll pauses once a file has been read to its end, and Play goes on into the next',
    run: ({ page }) =>
      inPagedModeAfter(page, async () => {
        await openBar(page, LONG, 2);
        for (let i = 0; i < 24; i++) await page.run(pressAutoScroll, 'Faster');
        const { at, end, expected } = await page.run(autoScrollState);
        await page.run(scrollBy, end - at - 20);
        await pause(500);
        await page.run(pressAutoScroll, 'Play');
        await pause(2500);
        const last = await page.run(autoScrollState);
        expect(last.playing && last.section === 2, `on the last screen: ${JSON.stringify(last)}`);
        // Paused before the screen had its time, Play stays on it.
        await page.run(pressAutoScroll, 'Pause');
        await pause(600);
        await page.run(pressAutoScroll, 'Play');
        await pause(1000);
        const again = await page.run(autoScrollState);
        expect(again.playing && again.section === 2, `Play again on the last screen: ${JSON.stringify(again)}`);
        const { size } = await page.run(() => {
          const el = document.querySelector('foliate-view') as unknown as { renderer: { size: number } };
          return { size: el.renderer.size };
        });
        await untilPaused(page, (size / expected) * 1000 + 3000);
        const paused = await page.run(autoScrollState);
        expect(!paused.playing && paused.open, `past the end of the file: ${JSON.stringify(paused)}`);
        expect(paused.section === 2, `it went on into section ${paused.section} by itself`);

        await page.run(pressAutoScroll, 'Play');
        await pause(1500);
        const next = await page.run(autoScrollState);
        expect(next.section === 3 && next.playing && next.at > 0, `Play at the end: ${JSON.stringify(next)}`);
      }),
  },
  {
    name: 'the place auto-scroll reaches is reported while it moves, kept when the page is laid out again, and saved',
    run: ({ page }) =>
      inPagedModeAfter(page, async () => {
        const paceSamples = () => {
          const view = (
            window as unknown as {
              app: {
                workspace: { getLeavesOfType(t: string): { view: { stats: { wpmSamples: number[] } } }[] };
              };
            }
          ).app.workspace.getLeavesOfType('orbis-reader')[0].view;
          return view.stats.wpmSamples.length;
        };
        const resize = async (height: number, width = 800) => {
          await page.send('Emulation.setDeviceMetricsOverride', {
            width,
            height,
            deviceScaleFactor: 1,
            mobile: false,
          });
          await pause(600);
        };
        try {
          await resize(800);
          await openBar(page, LONG, 2);
          for (let i = 0; i < 24; i++) await page.run(pressAutoScroll, 'Faster');
          await pause(1500);
          const before = await page.run(settledPlace, 15_000);
          const samples = await page.run(paceSamples);
          await page.run(pressAutoScroll, 'Play');
          await pause(7000);
          const { lastCfi } = await page.run(() => {
            const view = (
              window as unknown as {
                app: { workspace: { getLeavesOfType(t: string): { view: { lastCfi: string } }[] } };
              }
            ).app.workspace.getLeavesOfType('orbis-reader')[0].view;
            return { lastCfi: view.lastCfi };
          });
          expect(lastCfi !== before.cfi, 'the place was not reported while the text moved');

          for (const [change, make] of [
            ['a lower window', () => resize(500)],
            ['a narrower window', () => resize(500, 620)],
            ['larger text', () => page.run(setDisplay, 'orbis-font-size', '150')],
          ] as const) {
            await pause(3500);
            const was = await page.run(autoScrollState);
            await make();
            await pause(600);
            const now = await page.run(autoScrollState);
            expect(now.playing, `${change} paused it`);
            expect(Math.abs(now.end - was.end) > 100, `${change} didn't lay the page out again, so this shows nothing`);
            // By words, since the lines are new. Back at most to the place last reported, a few seconds of reading ago.
            const words = now.wordsAbove - was.wordsAbove;
            expect(Math.abs(words) < (800 / 60) * 4 + 15, `${change} moved the text by ${Math.round(words)} words`);
          }

          // Put away, it pauses and saves the place at once.
          await pause(3500);
          const away = await page.run(() => {
            const view = (
              window as unknown as {
                app: {
                  workspace: { getLeavesOfType(t: string): { view: { lastCfi: string; place: { saved: string } } }[] };
                };
              }
            ).app.workspace.getLeavesOfType('orbis-reader')[0].view;
            document.dispatchEvent(new Event('visibilitychange'));
            return { last: view.lastCfi, saved: view.place.saved };
          });
          expect(away.saved === away.last, `put away at ${away.last}, the place saved was ${away.saved}`);
          await expectPlaying(page, false, 'with the app put away');

          await page.run(pressAutoScroll, 'Play');
          await pause(1000);
          await page.run(pressAutoScroll, 'Pause');
          await pause(2000); // reported once the text is still, then saved a second later
          const { cfi } = await page.run(settledPlace, 15_000);
          expect((await page.run(savedPlace, LONG)) === cfi, 'the place it paused at was not saved');
          expect((await page.run(paceSamples)) === samples, 'auto-scroll was measured as reading speed');
        } finally {
          await page.send('Emulation.clearDeviceMetricsOverride', {});
        }
      }),
  },
];
