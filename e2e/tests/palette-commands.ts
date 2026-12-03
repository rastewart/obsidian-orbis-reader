// The commands that stand in for a menu or a settings page change what the book shows, as their controls do, and the
// selection commands act on the selection. See src/palette-commands.ts and docs/design/palette-commands.md.

import {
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
  runCommand,
  setDeviceValue,
  styleOf,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const PAGES_BOOK = 'fixtures/page-numbers.epub';
const BOOK = 'fixtures/annotation-workhorse.epub';
const ID = (name: string) => `orbis-reader:orbis-${name}`;

type Page = Parameters<E2eTest['run']>[0]['page'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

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

      // The recall list: the command adds the sentence, and Look up on the same sentence then offers its entry. This
      // vault has no dictionaries, so the sentence is saved with no meaning and its editor opens for one.
      await page.run(runCommand, ID('select-sentence'));
      await sleep(500);
      await page.run(runCommand, ID('add-selection-to-recall-list'));
      const editor = await page.run(popupShown, 3000);
      expect(
        !!editor?.lines.includes('Edit recall entry'),
        `add selection to recall list opened ${JSON.stringify(editor?.lines[0] ?? null)}`
      );
      await dismissDialogs(page);
      // Adding leaves the sentence selected, so Look up opens on the same one.
      await page.run(runCommand, ID('look-up-selection'));
      let buttons: string[] = [];
      for (let wait = 0; wait < 20 && !buttons.includes('Edit recall entry'); wait++) {
        buttons = (await page.run(popupShown, 3000))?.buttons ?? [];
        await sleep(150);
      }
      expect(buttons.includes('Edit recall entry'), `look up on an entry offered ${JSON.stringify(buttons)}`);
      await dismissDialogs(page);

      // The Recall list tab lists it, and says the passage needs a question.
      await page.run(runCommand, ID('open-recall-list-tab'));
      const tab = await page.run(navigatorTabLines, 'recall', 'Leave the lantern', 3000);
      const at = tab.findIndex((l) => l.includes('Leave the lantern'));
      expect(
        at >= 0 && tab[at + 1] === 'Add a question to review this',
        `the recall list showed ${JSON.stringify(tab)}`
      );
    },
  },
];
