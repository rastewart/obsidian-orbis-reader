// Build table of contents: the offer in the Contents tab, the dialog, the book after it and going back. See
// docs/design/build-table-of-contents.md.

import {
  jumpToContents,
  locationIndexReady,
  noteParagraph,
  noticeCount,
  noticesSince,
  openBook,
  orbisCommands,
  readingPos,
  runCommand,
  saveDialog,
  settledPlace,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect, type TestContext, until } from '../runner';

const BUILD = 'orbis-reader:orbis-build-table-of-contents';
const RESTORE = 'orbis-reader:orbis-restore-original-table-of-contents';

/** The Contents tab: its entries, and what is offered above or below them. */
function contentsTab(): { rows: string[]; line: string | null; button: string | null; above: boolean } {
  const pane = document.querySelector('#orbis-panel-pane-contents');
  const offer = pane?.querySelector('.orbis-toc-offer');
  return {
    rows: Array.from(pane?.querySelectorAll('.orbis-toc-label') ?? [], (el) => el.textContent ?? ''),
    line: offer?.querySelector('p')?.textContent ?? null,
    button: offer?.querySelector('button')?.textContent ?? null,
    above: !!offer && offer === pane?.firstElementChild,
  };
}

/** The open dialog's text and rows, once it has some. */
async function tocDialog(): Promise<{ text: string[]; rows: string[] }> {
  const rows = () => Array.from(document.querySelectorAll('.orbis-build-toc .orbis-checklist-label'));
  for (let wait = 0; !rows().length && wait < 50; wait++) await new Promise((r) => setTimeout(r, 200));
  return {
    text: Array.from(document.querySelectorAll('.orbis-build-toc p'), (el) => el.textContent ?? ''),
    rows: rows().map((el) => el.textContent ?? ''),
  };
}

/** Selects the button the Contents tab offers, and with `row` clears that row of the dialog it opens. */
function selectOffer(): void {
  document.querySelector<HTMLElement>('.orbis-toc-offer button')?.click();
}
function clearRow(label: string): void {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.orbis-build-toc .orbis-checklist-hit'));
  rows.find((el) => (el.textContent ?? '').includes(label))?.click();
}

/** Sets a finish-by date and end point for the open book, or with none says what it has, and where it records. */
async function finishAndFolder(href: string | null): Promise<{ by?: string; at?: string; folder: string | null }> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as unknown as {
    file: { path: string };
    recordedAudioDir(): string | null;
    plugin: {
      history: {
        saveGoal(file: unknown, patch: Record<string, unknown>): Promise<void>;
        loadGoal(path: string): Promise<{ finishBy?: string; finishAt?: { href: string } }>;
      };
    };
  };
  const { history } = view.plugin;
  if (href) await history.saveGoal(view.file, { finishBy: '2099-01-01', finishAt: { href, label: 'Start' } });
  const { finishBy, finishAt } = await history.loadGoal(view.file.path);
  return { by: finishBy, at: finishAt?.href, folder: view.recordedAudioDir() };
}

/** The chapter each of the open book's notes is in. */
function noteChapters(): (string | undefined)[] {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as unknown as {
    annot: { notes: { chapter?: string }[] };
  };
  return view.annot.notes.map((n) => n.chapter);
}

async function opened({ page }: TestContext, path: string) {
  await page.run(openBook, path, 30_000);
  await dismissDialogs(page);
  expect(await page.run(locationIndexReady, 20_000), `${path}: the location index was not ready`);
  await page.run(runCommand, 'orbis-reader:orbis-open-contents-tab');
  return page.run(contentsTab);
}

/** The Contents tab once the book is open again with `count` entries. */
async function reopened({ page }: TestContext, count: number) {
  const tab = await until(
    () => page.run(contentsTab),
    (t) => t.rows.length === count && t.button !== null,
    20_000,
    `the book did not open again with ${count} entries`
  );
  await page.run(locationIndexReady, 20_000);
  await page.run(settledPlace, 15_000);
  return tab;
}

const offered = async ({ page }: TestContext, id: string) => (await page.run(orbisCommands)).some((c) => c.id === id);

export const buildTocTests: E2eTest[] = [
  {
    name: 'Build table of contents finds numbered chapters, leaves out one cleared, and the original comes back',
    async run(context) {
      const { page } = context;
      const before = await opened(context, 'fixtures/hidden-chapters.epub');
      expect(before.rows.join() === 'Start', `the book's own contents: ${before.rows.join(', ')}`);
      expect(before.above && before.button === 'Build table of contents', `offered: ${JSON.stringify(before)}`);
      expect(before.line === "This table of contents doesn't lead to the chapters.", `the line: ${before.line}`);
      expect(!(await offered(context, RESTORE)), 'Restore was offered with nothing built');

      await page.run(noteParagraph, 20, 'A note', null);
      expect((await page.run(noteChapters)).join() === 'Start', 'the note was not in the one chapter there is');
      const set = await page.run(finishAndFolder, 'OEBPS/one.xhtml#start');
      expect(set.at === 'OEBPS/one.xhtml#start', `the end point was not set: ${JSON.stringify(set)}`);
      await page.run(turnTo, 1, 3);
      await page.run(settledPlace, 15_000);
      const place = await page.run(readingPos);

      await page.run(selectOffer);
      const dialog = await page.run(tocDialog);
      expect(dialog.rows.length === 10, `the dialog lists ${dialog.rows.join(', ')}`);
      expect(dialog.rows[2] === 'Chapter 3. A Borrowed Coat', `the third is ${dialog.rows[2]}`);
      expect(dialog.text[0] === "10 chapters found. Clear any that aren't chapters.", `it says ${dialog.text}`);
      await page.run(clearRow, 'Chapter 10.');
      await page.run(saveDialog, 10_000);

      const after = await reopened(context, 9);
      expect(after.rows[8] === 'Chapter 9. What the Miller Saw', `the last is ${after.rows[8]}`);
      expect(!after.above && after.button === 'Restore original table of contents', `then: ${JSON.stringify(after)}`);
      const now = await page.run(readingPos);
      expect(now.section === place.section && now.pos === place.pos, `it opened at ${now.section}:${now.pos}`);
      expect(now.chapter?.startsWith('Chapter ') === true, `the page's chapter is ${now.chapter}`);
      const filed = (c: (string | undefined)[]) => c.length === 1 && !!c[0]?.startsWith('Chapter ');
      await until(() => page.run(noteChapters), filed, 10_000, 'the note was not put in its chapter');

      const left = await page.run(finishAndFolder, null);
      expect(left.by === '2099-01-01' && !left.at, `the finish-by date and end point: ${JSON.stringify(left)}`);
      expect(left.folder?.startsWith(`${set.folder}/toc-`) === true, `its recordings go in ${left.folder}`);

      await page.run(jumpToContents, 6);
      await page.run(settledPlace, 15_000);
      const seventh = await page.run(readingPos);
      expect(seventh.chapter === 'Chapter 7. Rain at Night', `the seventh entry led to ${seventh.chapter}`);

      const again = await opened(context, 'fixtures/hidden-chapters.epub');
      expect(again.rows.length === 9, `opened again, it has ${again.rows.length} entries`);

      expect(await page.run(runCommand, RESTORE), 'Restore was not offered');
      const restored = await reopened(context, 1);
      expect(restored.rows.join() === 'Start' && restored.above, `restored: ${JSON.stringify(restored)}`);
      const folder = (await page.run(finishAndFolder, null)).folder;
      expect(folder === set.folder, `after restoring, its recordings go in ${folder}`);
      const back = (c: (string | undefined)[]) => c.join() === 'Start';
      await until(() => page.run(noteChapters), back, 10_000, 'the note did not go back to its chapter');
    },
  },
  {
    name: 'Build table of contents finds the chapters a book names, and offers nothing in a book that needs none',
    async run(context) {
      const { page } = context;
      const before = await opened(context, 'fixtures/broken-contents.epub');
      expect(before.rows.length === 8 && before.above, `the book's own: ${JSON.stringify(before)}`);
      expect(await page.run(runCommand, BUILD), 'Build table of contents was not offered');
      const dialog = await page.run(tocDialog);
      expect(dialog.rows.length === 7, `the dialog lists ${dialog.rows.join(', ')}`);
      const unplaced = "1 name in the original table of contents wasn't found.";
      expect(dialog.text.includes(unplaced), `it says ${dialog.text.join(' ')}`);
      await dismissDialogs(page);
      expect((await page.run(contentsTab)).rows.length === 8, 'closing the dialog changed the contents');

      const good = await opened(context, 'fixtures/parts-and-chapters.epub');
      expect(good.button === null, `a book with a good contents was offered ${good.button}`);

      await opened(context, 'fixtures/no-contents.epub');
      const from = await page.run(noticeCount);
      expect(await page.run(runCommand, BUILD), 'the command was not offered');
      const said = await page.run(noticesSince, from, 'No chapters found.', 10_000);
      expect(said.includes('No chapters found.'), `it said ${said.join(', ')}`);
    },
  },
];
