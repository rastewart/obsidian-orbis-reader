// Fix table of contents: the offer in the Contents tab, the dialog, the book after it and going back. See
// docs/design/table-of-contents-repair.md.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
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
  searchFor,
  setSettingLive,
  settledPlace,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect, type TestContext, until } from '../runner';

const FIX = 'orbis-reader:orbis-fix-table-of-contents';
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
  const rows = () => Array.from(document.querySelectorAll('.orbis-fix-toc .orbis-checklist-label'));
  for (let wait = 0; !rows().length && wait < 50; wait++) await new Promise((r) => setTimeout(r, 200));
  return {
    text: Array.from(document.querySelectorAll('.orbis-fix-toc p'), (el) => el.textContent ?? ''),
    rows: rows().map((el) => el.textContent ?? ''),
  };
}

/** Selects the button the Contents tab offers, and with `row` clears that row of the dialog it opens. */
function selectOffer(): void {
  document.querySelector<HTMLElement>('.orbis-toc-offer button')?.click();
}
function clearRow(label: string): void {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.orbis-fix-toc .orbis-checklist-hit'));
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

/** Starts a recording that stops before any audio, and says where it was registered and whether a run is left. */
async function recordingRegisteredIn(): Promise<{ folder: string | null; registered: boolean; left: string | null }> {
  type Run = { startRecording(chapters: number[], run: object): Promise<void>; buildRecordingSynth?: unknown };
  const { app } = window as unknown as {
    app: {
      workspace: { getLeavesOfType(t: string): { view: unknown }[] };
      vault: { adapter: { exists(path: string): Promise<boolean> } };
    };
  };
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as unknown as {
    recordingRun: Run;
    recordedAudioDir(): string | null;
    activeRunKey(): string | null;
  };
  view.recordingRun.buildRecordingSynth = () => Promise.reject(new Error('stopped by the test'));
  await view.recordingRun.startRecording([1], { voice: 'e2e', method: 'server' });
  delete view.recordingRun.buildRecordingSynth;
  const folder = view.recordedAudioDir();
  return { folder, registered: await app.vault.adapter.exists(`${folder}/editions.json`), left: view.activeRunKey() };
}

/** Makes the open book look like one being recorded, or not. */
function setRecording(key: string | null): void {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as unknown as {
    recordingRun: { recordingRunKey: string | null };
  };
  view.recordingRun.recordingRunKey = key;
}

/** Turns focus mode on or off for the open book when `on` is given, and says whether it is on. */
function focusMode(on: boolean | null): boolean {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as unknown as {
    focusMode: boolean;
    focus: { toggle(): void };
  };
  if (on !== null && view.focusMode !== on) view.focus.toggle();
  return view.focusMode;
}

/** Opens the full player for the open book when `open` is given, and says whether it is showing. */
function fullPlayer(open: boolean): boolean {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as unknown as {
    startListening(): boolean;
    tts: { isFullPlayerShowing(): boolean };
  };
  if (open) view.startListening();
  return view.tts.isFullPlayerShowing();
}

/** The open book's tracks, which are what the recording dialog lists. */
function trackNames(): string[] {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as unknown as {
    chapterParts(): { label: string }[];
  };
  return view.chapterParts().map((part) => part.label);
}

/** The rows of the list a new recording is chosen from: each name, and whether it says it isn't in the contents. */
async function recordingRows(): Promise<string[]> {
  const wait = async <T>(find: () => T | null | undefined): Promise<T | null> => {
    for (let n = 0; n < 50; n++) {
      const found = find();
      if (found) return found;
      await new Promise((r) => setTimeout(r, 200));
    }
    return null;
  };
  const buttons = () => Array.from(document.querySelectorAll<HTMLElement>('button'));
  (await wait(() => buttons().find((b) => b.textContent === 'Add recording')))?.click();
  await wait(() => document.querySelector('.orbis-recording-row .orbis-recording-row-detail'));
  return Array.from(document.querySelectorAll('.orbis-recording-row'), (row) => {
    const text = (cls: string) => row.querySelector(`.orbis-recording-row-${cls}`)?.textContent ?? '';
    return text('label') + (text('detail').endsWith(' · not in contents') ? ' (not in contents)' : '');
  });
}

/** The chapter each of the open book's notes is in. */
function noteChapters(): (string | undefined)[] {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as unknown as {
    annot: { notes: { chapter?: string }[] };
  };
  return view.annot.notes.map((n) => n.chapter);
}

/** Waits until the open book has been searched for chapters, if it needs to be. What the search said, once it has. */
async function searchedForChapters(timeoutMs: number): Promise<boolean | undefined> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const [leaf] = app.workspace.getLeavesOfType('orbis-reader');
  const toc = (leaf.view as { bookContents: { canRestore: boolean; mayMissChapters(): boolean; misses?: boolean } })
    .bookContents;
  if (toc.canRestore || !toc.mayMissChapters()) return undefined;
  for (const start = Date.now(); toc.misses === undefined; ) {
    if (Date.now() - start > timeoutMs) throw new Error('the book was not searched for chapters');
    await new Promise((r) => setTimeout(r, 50));
  }
  return toc.misses;
}

async function opened({ page }: TestContext, path: string) {
  await page.run(openBook, path, 30_000);
  await dismissDialogs(page);
  expect(await page.run(locationIndexReady, 20_000), `${path}: the location index was not ready`);
  await page.run(searchedForChapters, 20_000);
  await page.run(runCommand, 'orbis-reader:orbis-open-contents-tab');
  return page.run(contentsTab);
}

/** The dialog as a phone draws it, scrolled to its end: whether its rows and buttons are where they should be. */
async function phoneDialog(): Promise<Record<string, boolean>> {
  const phone = ['is-mobile', 'is-phone'];
  document.body.addClasses(phone);
  const modal = document.querySelector('.orbis-fix-toc') as HTMLElement;
  modal.addClass('orbis-fullscreen-modal'); // as `OrbisModal` does when a dialog opens on a phone
  modal.closest('.modal-container')?.addClass('orbis-modal-fill');
  await new Promise((r) => setTimeout(r, 300));
  const at = (selector: string) => {
    const el = Array.from(document.querySelectorAll(`.orbis-fix-toc ${selector}`)).pop();
    if (!el) throw new Error(`the dialog has no ${selector}`);
    return el.getBoundingClientRect();
  };
  const content = document.querySelector('.orbis-fix-toc .modal-content') as HTMLElement;
  content.scrollTop = content.scrollHeight;
  await new Promise((r) => setTimeout(r, 100));
  const [box, header, label, note, footer] = [
    content.getBoundingClientRect(),
    at('.orbis-chapter-list-header'),
    at('.orbis-checklist-label'),
    at('.orbis-checklist-note'),
    at('.orbis-dialog-footer'),
  ];
  const found = {
    scrolls: content.scrollTop > 0,
    fillsTheScreen: Math.abs(footer.bottom - window.innerHeight) < 2 && Math.abs(box.bottom - footer.top) < 2,
    lastRowShows: note.bottom <= box.bottom && label.top >= header.bottom,
    headerStays: Math.abs(header.top - box.top) < 2,
    sideMargins: header.left >= 12 && window.innerWidth - header.right >= 12,
    placeUnderName: Math.abs(note.left - label.left) < 2 && note.top >= label.bottom - 1,
  };
  document.body.removeClasses(phone);
  return found;
}

/** Whether the button for going back has a ring when the keyboard is on it. */
function restoreShowsFocus(): boolean {
  const button = document.querySelector<HTMLElement>('.orbis-toc-restore');
  button?.focus({ focusVisible: true } as FocusOptions);
  return !!button?.matches(':focus-visible') && getComputedStyle(button).outlineStyle === 'solid';
}

/** Selects Fix, and says what the dialog's buttons showed and how many entries the tab had as the dialog closed. */
async function fixAndWatch(timeoutMs: number): Promise<{ buttons: string[]; rows: number }> {
  const dialog = () => document.querySelector('.orbis-fix-toc');
  dialog()?.querySelector<HTMLElement>('button.mod-cta')?.click();
  const buttons = new Set<string>();
  for (const start = Date.now(); dialog(); await new Promise((r) => setTimeout(r, 10))) {
    if (Date.now() - start > timeoutMs) throw new Error(`the dialog did not close within ${timeoutMs} ms`);
    const shown = Array.from(dialog()?.querySelectorAll<HTMLButtonElement>('.orbis-dialog-footer button') ?? []);
    buttons.add(shown.map((b) => `${b.textContent}${b.disabled ? ' off' : ''}`).join(', '));
  }
  return {
    buttons: [...buttons],
    rows: document.querySelectorAll('#orbis-panel-pane-contents .orbis-toc-item').length,
  };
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

/** Which part of `hidden-chapters.epub` a chapter is in. */
const partOf = (chapter: string) => (Number(/\d+/.exec(chapter)) < 5 ? 'One' : 'Two');

const offered = async ({ page }: TestContext, id: string) => (await page.run(orbisCommands)).some((c) => c.id === id);

export const fixTocTests: E2eTest[] = [
  {
    name: 'Fix table of contents finds numbered chapters, leaves out one cleared, and the original comes back',
    async run(context) {
      const { page } = context;
      const before = await opened(context, 'fixtures/hidden-chapters.epub');
      expect(before.rows.join() === 'Start', `the book's own contents: ${before.rows.join(', ')}`);
      expect(before.above && before.button === 'Fix table of contents', `offered: ${JSON.stringify(before)}`);
      expect(before.line === "This book's table of contents doesn't link to its chapters.", `the line: ${before.line}`);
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
      expect(dialog.rows.length === 12, `the dialog lists ${dialog.rows.join(', ')}`);
      expect(dialog.rows[3] === 'Chapter 3. A Borrowed Coat', `the fourth is ${dialog.rows[3]}`);
      const says = "12 entries found. The original has 1. Clear any you don't want.";
      expect(dialog.text[0] === says, `it says ${dialog.text}`);
      await page.run(clearRow, 'Chapter 10.');
      const fixed = await page.run(fixAndWatch, 15_000);
      expect(fixed.buttons.join(' | ') === 'Cancel off, Fixing…', `the buttons were ${fixed.buttons.join(' | ')}`);
      expect(fixed.rows === 11, `the dialog closed with ${fixed.rows} entries in the Contents tab`);

      const after = await reopened(context, 11);
      expect(after.rows[10] === 'Chapter 9. What the Miller Saw', `the last is ${after.rows[10]}`);
      const tracks = await page.run(trackNames);
      // A track for each chapter, though each part is one file. Chapter 4 ends in the second file, so it has two.
      const named = after.rows.map((row) => (row.startsWith('Part') ? row : `Part ${partOf(row)} – ${row}`));
      const expected = named
        .flatMap((name) => (name.includes('Chapter 4.') ? [`${name} 1 of 2`, `${name} 2 of 2`] : [name]))
        .filter((name) => name !== 'Part Two'); // one with its first chapter
      expect(tracks.join(' | ') === expected.join(' | '), `the tracks are ${tracks.join(' | ')}`);
      expect(!after.above && after.button === 'Restore original', `then: ${JSON.stringify(after)}`);
      expect(await page.run(restoreShowsFocus), 'the button for going back shows no keyboard focus');
      const now = await page.run(readingPos);
      expect(now.section === place.section && now.pos === place.pos, `it opened at ${now.section}:${now.pos}`);
      expect(now.chapter?.startsWith('Chapter ') === true, `the page's chapter is ${now.chapter}`);
      const filed = (c: (string | undefined)[]) => c.length === 1 && !!c[0]?.startsWith('Chapter ');
      await until(() => page.run(noteChapters), filed, 10_000, 'the note was not put in its chapter');

      const left = await page.run(finishAndFolder, null);
      expect(left.by === '2099-01-01' && !left.at, `the finish-by date and end point: ${JSON.stringify(left)}`);
      expect(left.folder?.startsWith(`${set.folder}/toc-`) === true, `its recordings go in ${left.folder}`);

      await page.run(jumpToContents, 8);
      await page.run(settledPlace, 15_000);
      const ninth = await page.run(readingPos);
      expect(ninth.chapter === 'Chapter 7. Rain at Night', `the ninth entry led to ${ninth.chapter}`);

      const again = await opened(context, 'fixtures/hidden-chapters.epub');
      expect(again.rows.length === 11, `opened again, it has ${again.rows.length} entries`);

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
    name: 'Fix table of contents keeps the reading mode, records in its own folder, and waits for a recording',
    async run(context) {
      const { page } = context;
      await opened(context, 'fixtures/hidden-chapters.epub');
      const wait = 'This book is being recorded. Change its table of contents after the recording finishes.';
      const refuses = async (id: string) => {
        const from = await page.run(noticeCount);
        await page.run(setRecording, 'e2e');
        await page.run(runCommand, id);
        const said = await page.run(noticesSince, from, wait, 10_000);
        await page.run(setRecording, null);
        expect(said.includes(wait), `${id} during a recording said ${said.join(', ')}`);
      };
      await refuses(FIX);

      // In focus mode, with books set to open in the standard view.
      await page.run(focusMode, true);
      await page.run(runCommand, FIX);
      await page.run(tocDialog);
      await page.run(saveDialog, 10_000);
      await reopened(context, 12);
      await until(() => page.run(focusMode, null), Boolean, 10_000, 'fixing it left focus mode');

      const recording = await page.run(recordingRegisteredIn);
      expect(recording.folder?.includes('/toc-') === true, `it records in ${recording.folder}`);
      expect(recording.registered, `the recording is not in ${recording.folder}`);
      expect(recording.left === null, 'a recording that failed to start still counts as one');
      await refuses(RESTORE);
      expect((await page.run(contentsTab)).rows.length === 12, 'it was restored during a recording');

      // The other way round.
      await page.run(focusMode, false);
      await page.run(setSettingLive, 'openBookMode', 'focus');
      try {
        await page.run(runCommand, RESTORE);
        await reopened(context, 1);
        expect(!(await page.run(focusMode, null)), 'restoring it went into focus mode');
      } finally {
        await page.run(setSettingLive, 'openBookMode', 'standard');
      }

      // And in the full player. With no voice on the device, opening it asks for one.
      await page.run(fullPlayer, true);
      await until(() => page.run(fullPlayer, false), Boolean, 10_000, 'the player did not open');
      await dismissDialogs(page);
      for (const [id, count] of [
        [FIX, 12],
        [RESTORE, 1],
      ] as const) {
        await page.run(runCommand, id);
        if (id === FIX) {
          await page.run(tocDialog);
          await page.run(fixAndWatch, 15_000); // not `saveDialog`, since the player asks for a voice before it closes
        }
        await reopened(context, count);
        await until(() => page.run(fullPlayer, false), Boolean, 10_000, `${id} closed the player`);
        await dismissDialogs(page);
      }
    },
  },
  {
    name: 'Fix table of contents finds the chapters a book names, and offers nothing in a book that needs none',
    async run(context) {
      const { page } = context;
      const before = await opened(context, 'fixtures/broken-contents.epub');
      expect(before.rows.length === 9 && before.above, `the book's own: ${JSON.stringify(before)}`);
      expect(await page.run(runCommand, FIX), 'Fix table of contents was not offered');
      const dialog = await page.run(tocDialog);
      // Its own link works, though its name isn't in the text.
      expect(dialog.rows.length === 8, `the dialog lists ${dialog.rows.join(', ')}`);
      expect(dialog.rows[7] === 'Acknowledgments', `the last is ${dialog.rows[7]}`);
      const unplaced = "1 name in the original table of contents wasn't found.";
      expect(dialog.text.includes(unplaced), `it says ${dialog.text.join(' ')}`);
      await dismissDialogs(page);
      expect((await page.run(contentsTab)).rows.length === 9, 'closing the dialog changed the contents');

      await page.run(selectOffer);
      await page.run(tocDialog);
      const size = { width: 360, height: 560, deviceScaleFactor: 1, mobile: false };
      await page.send('Emulation.setDeviceMetricsOverride', size);
      const phone = await page.run(phoneDialog).finally(() => page.send('Emulation.clearDeviceMetricsOverride', {}));
      expect(Object.values(phone).every(Boolean), `on a phone: ${JSON.stringify(phone)}`);
      await page.run(saveDialog, 10_000);
      const { rows } = await reopened(context, 8);
      // The last chapter carries on into a file with no heading. Every file has one title, which names none of them.
      const chapters = rows.flatMap((row) => (row === 'Morning' ? ['Morning 1 of 2', 'Morning 2 of 2'] : [row]));
      const expected = ['Broken Contents (not in contents)', ...chapters, 'About the Author (not in contents)'];
      await page.run(runCommand, 'orbis-reader:orbis-manage-recordings-and-mixes');
      const listed = await page.run(recordingRows);
      expect(listed.join(' | ') === expected.join(' | '), `the recording list has ${listed.join(' | ')}`);
      await dismissDialogs(page);
      const [hit] = await page.run(searchFor, 'harbormaster waved', 10_000);
      expect(hit?.chapter === 'Morning', `text in the second file is in ${hit?.chapter}`);

      const good = await opened(context, 'fixtures/parts-and-chapters.epub');
      expect(good.button === null, `a book with a good contents was offered ${good.button}`);
      const already = "This book's table of contents already links to its chapters.";
      const since = await page.run(noticeCount);
      expect(await page.run(runCommand, FIX), 'the command was not offered in a book with a good contents');
      const told = await page.run(noticesSince, since, already, 10_000);
      expect(told.includes(already), `with a good contents it said ${told.join(', ')}`);
      expect(await page.run(() => !document.querySelector('.orbis-fix-toc')), 'the dialog opened for a good contents');

      // Most of this one has no entry, so it's searched, once. There's nothing to find.
      const plain = await opened(context, 'fixtures/long-chapter.epub');
      expect((await page.run(searchedForChapters, 0)) === false, 'a book with no chapters was not searched');
      expect(plain.button === null, `a book with no chapters to find was offered ${plain.button}`);
      const cache = join(context.vault, 'fixtures', '!orbis-data', 'long-chapter.epub.pages.json');
      await until(
        async () => JSON.parse(readFileSync(cache, 'utf8')).missesChapters,
        (kept) => kept === false,
        10_000,
        'what the search said was not kept'
      );

      await opened(context, 'fixtures/no-contents.epub');
      const from = await page.run(noticeCount);
      expect(await page.run(runCommand, FIX), 'the command was not offered');
      const said = await page.run(noticesSince, from, 'No chapters found.', 10_000);
      expect(said.includes('No chapters found.'), `it said ${said.join(', ')}`);
    },
  },
];
