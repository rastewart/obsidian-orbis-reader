// The commands that stand in for a menu or a settings page change what the book shows, as their controls do, and the
// selection commands act on the selection. See src/palette-commands.ts and docs/design/palette-commands.md.

import {
  autoScrollState,
  copiedText,
  getDisplay,
  goToSectionWith,
  marksBarUp,
  navigatorTabLines,
  noticeCount,
  noticesSince,
  openBook,
  pageBreaksShown,
  pageNumbers,
  popupShown,
  readingRuler,
  rulerHandle,
  runCommand,
  setDeviceValue,
  setDisplay,
  setRecallEnabled,
  settledPlace,
  styleOf,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const PAGES_BOOK = 'fixtures/page-numbers.epub';
const BOOK = 'fixtures/annotation-workhorse.epub';
const ID = (name: string) => `orbis-reader:orbis-${name}`;

type Page = Parameters<E2eTest['run']>[0]['page'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Clicks the first visible `selector` whose text is `text`. Says whether there was one. */
function clickText(selector: string, text: string): boolean {
  const el = Array.from(document.querySelectorAll<HTMLElement>(selector)).find(
    (e) => e.offsetParent !== null && (e.textContent ?? '').trim() === text
  );
  el?.click();
  return !!el;
}

/** Presses the button labeled `label` in the last `selector` on the page, the one in front. Says whether there was one. */
function pressLast(selector: string, label: string): boolean {
  const all = Array.from(document.querySelectorAll<HTMLElement>(selector));
  const button = Array.from(all[all.length - 1]?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
    (b) => (b.textContent ?? '').trim() === label
  );
  button?.click();
  return !!button;
}

/** Runs the first command that `text` finds in Obsidian's own palette, as a person does. */
async function fromPalette(page: Page, text: string): Promise<void> {
  await page.run(runCommand, 'command-palette:open');
  await sleep(500); // auto-scroll looks for what is over the book four times a second
  await page.send('Input.insertText', { text });
  await sleep(300);
  await page.press('Enter');
  await sleep(500);
}

/** Runs a command and answers the notices it showed. */
async function run(page: Page, name: string, waitFor = ''): Promise<string[]> {
  const from = await page.run(noticeCount);
  await page.run(runCommand, ID(name));
  return page.run(noticesSince, from, waitFor, waitFor ? 3000 : 600);
}

/** How many page breaks are on screen once `done` holds: a setting changed live reloads the sections. */
async function breaksWhen(page: Page, done: (n: number) => boolean): Promise<number> {
  let last = -1;
  for (let wait = 0; wait < 40; wait++) {
    try {
      last = (await page.run(pageBreaksShown)).marks.length;
      if (done(last)) return last;
    } catch {
      /* between sections while they reload */
    }
    await sleep(250);
  }
  throw new Error(`the page breaks did not settle: ${last} on screen`);
}

export const paletteCommandTests: E2eTest[] = [
  {
    name: 'the page-numbers commands turn page breaks on and cycle page numbers or locations',
    async run({ page }) {
      await page.run(setDeviceValue, 'pageNumbersOrLocations', 'pages');
      await page.run(openBook, PAGES_BOOK, 30_000);
      await dismissDialogs(page);
      await page.run(pageNumbers, 30_000);
      await page.run(turnTo, 'chapter-1.xhtml', 0);
      expect((await breaksWhen(page, () => true)) === 0, 'page breaks showed before the command turned them on');

      await run(page, 'toggle-page-breaks-in-the-text');
      await breaksWhen(page, (n) => n > 0);

      const said = await run(page, 'cycle-page-numbers-or-locations', 'Page numbers or locations');
      expect(said.includes('Page numbers or locations: Locations'), `the cycle said ${JSON.stringify(said)}`);
      await breaksWhen(page, (n) => n === 0);

      await run(page, 'cycle-page-numbers-or-locations', 'Page numbers or locations');
      await breaksWhen(page, (n) => n > 0);
    },
  },
  {
    name: 'the display commands change the book, and say what they changed when the page does not show it',
    async run({ page }) {
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      await page.run(goToSectionWith, 'MENDING THE NETS', 40);
      const stroke = async () => (await page.run(styleOf, 'p', '-webkit-text-stroke-width', 3))[0] ?? '';
      const before = await stroke();
      await run(page, 'toggle-bold-text');
      let after = before;
      for (let wait = 0; wait < 20 && after === before; wait++) {
        await sleep(200);
        after = await stroke();
      }
      expect(after !== before, `bold text left the text stroke at ${before}`);
      expect((await page.run(getDisplay, 'orbis-bold-text')) === 'on', 'bold text was not stored');

      const indent = await run(page, 'cycle-paragraph-indent', 'Paragraph indent');
      expect(indent.includes('Paragraph indent: None'), `paragraph indent said ${JSON.stringify(indent)}`);
      const hyphenation = await run(page, 'cycle-hyphenation', 'Hyphenation');
      expect(
        hyphenation.some((n) => n.startsWith('Hyphenation: On')),
        `hyphenation said ${JSON.stringify(hyphenation)}`
      );
      const turn = await run(page, 'toggle-page-turn-animation', 'Page turn');
      expect(turn.includes('Page turn: Slide'), `page turn said ${JSON.stringify(turn)}`);
      const speed = await run(page, 'increase-listening-speed', 'Listening speed');
      expect(
        speed.some((n) => /^Listening speed: \d/.test(n)),
        `listening speed said ${JSON.stringify(speed)}`
      );
    },
  },
  {
    name: 'the auto-scroll and reading ruler commands work with the bar closed, and change the open book',
    async run({ page }) {
      const LONG = 'fixtures/long-chapter.epub';
      await page.run(openBook, LONG, 30_000);
      await dismissDialogs(page);
      const paged = await run(page, 'play-or-pause-auto-scroll', 'Scrolled mode');
      expect(paged.join() === 'Auto-scroll is only available in Scrolled mode.', `in Paged mode: ${paged}`);
      await page.run(setDisplay, 'orbis-flow', 'scrolled');
      await page.run(settledPlace, 15_000);
      await page.run(turnTo, 2, 0);

      await run(page, 'play-or-pause-auto-scroll');
      const from = await page.run(autoScrollState);
      expect(from.open && from.playing, `with the bar closed, it left ${JSON.stringify(from)}`);
      // The speed changes while the text moves, and doesn't pause it.
      const faster = await run(page, 'increase-auto-scroll-speed', 'Auto-scroll speed');
      expect(faster.includes('Auto-scroll speed: 225 wpm'), `faster said ${JSON.stringify(faster)}`);
      await sleep(800);
      const now = await page.run(autoScrollState);
      expect(now.playing && now.speed === '225 wpm' && now.at > from.at, `then it was ${JSON.stringify(now)}`);
      const slower = await run(page, 'decrease-auto-scroll-speed', 'Auto-scroll speed: 200');
      expect(slower.includes('Auto-scroll speed: 200 wpm'), `slower said ${JSON.stringify(slower)}`);
      await run(page, 'play-or-pause-auto-scroll');
      const paused = await page.run(autoScrollState);
      expect(paused.open && !paused.playing, `run again, it left ${JSON.stringify(paused)}`);
      await run(page, 'toggle-auto-scroll');

      for (const [text, playing] of [
        ['Play or pause auto-scroll', true],
        ['Increase auto-scroll speed', true],
        ['Play or pause auto-scroll', false],
        ['Play or pause auto-scroll', true],
        ['Play or pause auto-scroll', false],
      ] as const) {
        await fromPalette(page, text);
        const after = await page.run(autoScrollState);
        expect(after.playing === playing, `${text} from the palette left ${JSON.stringify(after)}`);
      }
      await run(page, 'toggle-auto-scroll');

      await run(page, 'toggle-reading-ruler');
      const height = await run(page, 'cycle-reading-ruler-height', 'Reading ruler height');
      expect(height.includes('Reading ruler height: 5 lines'), `the height said ${JSON.stringify(height)}`);
      const dimming = await run(page, 'cycle-reading-ruler-dimming', 'Reading ruler dimming');
      expect(dimming.includes('Reading ruler dimming: Strong'), `the dimming said ${JSON.stringify(dimming)}`);
      await sleep(600); // it slides to its new height
      const ruler = await page.run(readingRuler);
      expect(ruler.clear.length === 5 && ruler.dimming === 0.8, `the ruler was ${JSON.stringify(ruler)}`);
      for (const [side, label] of [
        ['off', 'Off'],
        ['left', 'Left'],
        ['right', 'Right'],
      ]) {
        const said = await run(page, 'cycle-reading-ruler-handle', `Reading ruler handle: ${label}`);
        expect(said.includes(`Reading ruler handle: ${label}`), `the handle said ${JSON.stringify(said)}`);
        const handle = await page.run(rulerHandle);
        expect(handle.side === side, `the handle was ${handle.side}, not ${side}`);
      }
    },
  },
  {
    name: 'the selection commands copy, look up and add a note to the selection, and say when nothing is selected',
    async run({ page }) {
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      await page.run(goToSectionWith, 'MENDING THE NETS', 40);

      const nothing = await run(page, 'copy-selected-text', 'Select a passage first');
      expect(
        nothing.includes('Select a passage first.'),
        `with nothing selected, copy said ${JSON.stringify(nothing)}`
      );

      await page.run(runCommand, ID('select-sentence'));
      await sleep(500);
      await run(page, 'copy-selected-text');
      const copied = await page.run(copiedText);
      expect(!!copied && copied.trim().length > 3, `copy put ${JSON.stringify(copied)} on the clipboard`);
      // A copy leaves the bar up and the passage selected, from the command as from a tap.
      const after = await page.run(marksBarUp);
      expect(after.shown, 'Copy selected text closed the marks bar');
      expect(
        after.selected.trim() === copied.trim(),
        `Copy selected text left ${JSON.stringify(after.selected)} selected`
      );
      await run(page, 'copy-link-to-selection');
      expect((await page.run(copiedText)).includes('obsidian://orbis-nav'), 'Copy link to selection copied no link');
      expect((await page.run(marksBarUp)).shown, 'Copy link to selection closed the marks bar');

      await page.run(runCommand, ID('select-sentence'));
      await sleep(500);
      await page.run(runCommand, ID('look-up-selection'));
      const lookup = await page.run(popupShown, 3000);
      expect(
        !!lookup?.lines.some((l) => l.startsWith('Look up:')),
        `look up opened ${JSON.stringify(lookup?.lines[0] ?? null)}`
      );
      await dismissDialogs(page);

      await page.run(runCommand, ID('select-sentence'));
      await sleep(500);
      await page.run(runCommand, ID('add-note-to-selection'));
      const note = await page.run(popupShown, 3000);
      expect(!!note?.lines.includes('Add note'), `add note opened ${JSON.stringify(note?.lines[0] ?? null)}`);
      await dismissDialogs(page);

      // The recall list, turned on for this part: the command adds the sentence, and Look up on the same sentence then
      // offers its entry. This vault has no dictionaries, so the sentence is saved with no meaning and its editor opens
      // for one.
      await page.run(setRecallEnabled, true);
      await page.run(runCommand, ID('select-sentence'));
      await sleep(500);
      await page.run(runCommand, ID('add-selection-to-recall-list'));
      const editor = await page.run(popupShown, 3000);
      expect(
        !!editor?.lines.includes('Edit recall entry'),
        `add or edit recall entry for selection opened ${JSON.stringify(editor?.lines[0] ?? null)}`
      );
      await dismissDialogs(page);
      // Adding leaves the sentence selected, so Look up opens on the same one.
      await page.run(runCommand, ID('look-up-selection'));
      let buttons: string[] = [];
      for (let wait = 0; wait < 20 && !buttons.includes('Recall entry'); wait++) {
        buttons = (await page.run(popupShown, 3000))?.buttons ?? [];
        await sleep(150);
      }
      expect(buttons.includes('Recall entry'), `look up on an entry offered ${JSON.stringify(buttons)}`);

      // The entry view opens over Look up, and its × comes back to it. Edit puts the editor in its place, still over Look
      // up, and Cancel comes back to Look up too. Go to goes into the book, closing both.
      const popups = () => document.querySelectorAll('.orbis-popup').length;
      expect(await page.run(pressLast, '.orbis-popup', 'Recall entry'), 'no Recall entry in Look up');
      await sleep(300);
      expect((await page.run(popups)) === 2, 'the entry view did not open over Look up');
      expect(
        await page.run(() => {
          const all = document.querySelectorAll<HTMLElement>('.orbis-popup');
          const x = all[all.length - 1]?.querySelector<HTMLElement>('.orbis-popup-close-btn');
          x?.click();
          return !!x;
        }),
        'no × on the entry view'
      );
      await sleep(300);
      expect((await page.run(popups)) === 1, 'closing the entry view did not come back to Look up');
      expect(await page.run(pressLast, '.orbis-popup', 'Recall entry'), 'no Recall entry after closing the view');
      await sleep(300);
      expect(await page.run(pressLast, '.orbis-popup', 'Edit'), 'no Edit in the entry view');
      await sleep(300);
      expect((await page.run(popups)) === 2, 'Edit did not put the editor over Look up');
      expect(await page.run(pressLast, '.orbis-popup', 'Cancel'), 'no Cancel in the entry editor');
      await sleep(300);
      expect((await page.run(popups)) === 1, 'Cancel did not come back to Look up');
      expect(await page.run(pressLast, '.orbis-popup', 'Recall entry'), 'no Recall entry after Cancel');
      await sleep(300);
      expect(await page.run(pressLast, '.orbis-popup', 'Go to'), 'no Go to in the entry view');
      await sleep(300);
      expect((await page.run(popups)) === 0, 'Go to left Look up open');
      await dismissDialogs(page);

      // The Recall list tab lists it, and says the passage needs a question.
      await page.run(runCommand, ID('open-recall-list-tab'));
      const tab = await page.run(navigatorTabLines, 'recall', 'Leave the lantern', 3000);
      const at = tab.findIndex((l) => l.includes('Leave the lantern'));
      expect(
        at >= 0 && tab[at + 1] === 'Add a question or hide words to review this',
        `the recall list showed ${JSON.stringify(tab)}`
      );

      // What it lacks opens its editor, and the editor's Delete asks through the shared confirm before deleting it.
      expect(
        await page.run(clickText, '.orbis-recall-missing', 'Add a question or hide words to review this'),
        'no missing line'
      );
      const opened = await page.run(popupShown, 3000);
      expect(!!opened?.buttons.includes('Delete (red)'), `the entry editor offered ${JSON.stringify(opened?.buttons)}`);
      expect(await page.run(pressLast, '.orbis-popup', 'Delete'), 'no Delete in the editor');
      await sleep(300);
      expect(await page.run(pressLast, '.modal-container', 'Delete'), 'Delete did not ask first');
      const emptied = await page.run(navigatorTabLines, 'recall', 'Select a word', 3000);
      expect(
        !emptied.some((l) => l.includes('Leave the lantern')),
        `after deleting, the tab showed ${JSON.stringify(emptied)}`
      );
      await page.run(setRecallEnabled, false);
    },
  },
];
