// The recall list beyond the selection commands, which `palette-commands.ts` covers: what the Recall list tab shows.
// See docs/design/look-up-recall-list.md.

import { closeEveryTab, navigatorTabLines, openBook, popupShown, runCommand } from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/annotation-workhorse.epub';
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Writes a file into the vault, making its folder first: a fresh vault has no `!orbis-data` until a book writes one. */
async function seed(folder: string, path: string, text: string): Promise<void> {
  const adapter = (
    window as unknown as {
      app: {
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            mkdir(p: string): Promise<void>;
            write(p: string, t: string): Promise<void>;
          };
        };
      };
    }
  ).app.vault.adapter;
  if (!(await adapter.exists(folder))) await adapter.mkdir(folder);
  await adapter.write(path, text);
}

/** Presses the pencil on the Recall list tab's row for `text`, which opens its entry. Says whether there was one. */
function openRow(text: string): boolean {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('#orbis-panel-pane-recall .orbis-saved-item'));
  const row = rows.find((r) => r.offsetParent !== null && (r.innerText ?? '').startsWith(text));
  const pencil = row?.querySelector<HTMLElement>('button[aria-label="Edit recall entry"]');
  pencil?.click();
  return !!pencil;
}

/** Selects the Recall list tab's row for `text`, as a tap would. Says whether there was one. */
function tapRow(text: string): boolean {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('#orbis-panel-pane-recall .orbis-saved-item'));
  const row = rows.find((r) => r.offsetParent !== null && (r.innerText ?? '').startsWith(text));
  row?.click();
  return !!row;
}

/** Is the Navigator showing? */
function navigatorOpen(): boolean {
  return Array.from(document.querySelectorAll<HTMLElement>('#orbis-panel-pane-recall')).some(
    (el) => el.offsetParent !== null
  );
}

/** Presses the button labeled `text` in the dialog on top. Says whether there was one. */
function pressInDialog(text: string): boolean {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const button = Array.from(popups[popups.length - 1]?.querySelectorAll('button') ?? []).find(
    (b) => (b.textContent ?? '').trim() === text
  );
  button?.click();
  return !!button;
}

/** The dialog on top's text box, a word's own definition when it has no question. Set to `value` when one is given. */
function ownDefinition(value?: string): string | null {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const box = popups[popups.length - 1]?.querySelector('textarea');
  if (!box) return null;
  if (value !== undefined) {
    box.value = value;
    box.dispatchEvent(new Event('input', { bubbles: true }));
  }
  return box.value;
}

/** The lines of the dialog on top, once one matches `pattern`, or after `timeoutMs`. */
async function dialogLinesUntil(pattern: string, timeoutMs: number): Promise<string[]> {
  const re = new RegExp(pattern);
  const started = Date.now();
  let lines: string[] = [];
  while (Date.now() - started < timeoutMs) {
    const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
    lines = (popups[popups.length - 1]?.innerText ?? '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.some((l) => re.test(l))) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return lines;
}

/** The search bar's count, such as `1 / 113`, once it is not empty, or after `timeoutMs`. */
async function searchCount(timeoutMs: number): Promise<string> {
  const started = Date.now();
  let text = '';
  while (Date.now() - started < timeoutMs) {
    const el = Array.from(document.querySelectorAll<HTMLElement>('.orbis-search-count')).find(
      (e) => e.offsetParent !== null
    );
    text = (el?.textContent ?? '').trim();
    if (text) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  return text;
}

/** The search bar's kind indicator's label, as a screen reader and a hover read it. */
function searchKind(): string {
  const el = Array.from(document.querySelectorAll<HTMLElement>('.orbis-search-kind-icon')).find(
    (e) => e.offsetParent !== null
  );
  return el?.getAttribute('aria-label') ?? '';
}

/** The keys and place counts in this device's index files for the book, once one is there, or after `timeoutMs`. */
async function indexed(folder: string, stem: string, timeoutMs: number): Promise<Record<string, number>> {
  const adapter = (
    window as unknown as {
      app: { vault: { adapter: { list(p: string): Promise<{ files: string[] }>; read(p: string): Promise<string> } } };
    }
  ).app.vault.adapter;
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const files = (await adapter.list(folder)).files.filter((f) => f.includes(`${stem}.recall-index.`));
    if (files.length) {
      const out: Record<string, number> = {};
      for (const f of files) {
        const data = JSON.parse(await adapter.read(f)) as { results: { key: string; places: unknown[] }[] };
        for (const r of data.results) out[r.key] = r.places.length;
      }
      return out;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return {};
}

/** An entry for a name no dictionary knows, as another device would have written it. */
function anotherDevicesEntry(): string {
  const device = 'e2eother';
  const item = {
    id: 'e2e-marrowgate',
    text: 'Marrowgate',
    kind: 'term',
    source: {
      cfiRange: 'epubcfi(/6/4!/4/8,/1:10,/1:20)',
      selectedText: 'Marrowgate',
      sentence: 'Nobody in Marrowgate could say why the weathered lantern had been left so distant.',
    },
    senses: [],
    createdAt: 1,
  };
  const record = {
    id: item.id,
    type: 'recall',
    device,
    version: { clock: 0, at: '2026-12-01T00:00:00.000Z' },
    deleted: false,
    item,
  };
  return JSON.stringify({ version: 1, device, records: [record] });
}

export const recallTests: E2eTest[] = [
  {
    name: 'the recall list tab and the entry editor say how many times an entry appears, once the book has been searched for it',
    run: async ({ page }) => {
      await page.run(
        seed,
        'fixtures/!orbis-data',
        'fixtures/!orbis-data/annotation-workhorse.epub.recall.e2eother.json',
        anotherDevicesEntry()
      );
      await page.run(openBook, BOOK, 20000);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');

      // An editor opened before the search ends says it is searching, then shows the count without being reopened.
      // The search waits a few seconds after the book opens, then reads one section at a time while the page is idle.
      await page.run(navigatorTabLines, 'recall', 'Marrowgate', 5000);
      expect(await page.run(openRow, 'Marrowgate'), 'no Marrowgate row to open');
      const early = await page.run(popupShown, 3000);
      expect(!!early?.lines.includes('Searching the book…'), `the entry editor first showed ${JSON.stringify(early)}`);
      const later = await page.run(dialogLinesUntil, '^Appears \\d+ times in this book$', 30000);
      const count = Number(/(\d+) times/.exec(later.find((l) => l.startsWith('Appears ')) ?? '')?.[1]);
      expect(count > 1, `the open entry editor went on to show ${JSON.stringify(later)}`);
      // Cancel, not Escape, which can close the Navigator behind it too.
      expect(await page.run(pressInDialog, 'Cancel'), 'no Cancel button');

      // The tab says the same.
      const lines = await page.run(navigatorTabLines, 'recall', 'times', 5000);
      const row = lines.find((l) => l.startsWith('Marrowgate'));
      expect(!!row?.includes(`${count} times`), `the recall list tab showed ${JSON.stringify(lines)}`);
      // In its own section, with the passages' section after it, empty: the Annotations tab's shape.
      const words = lines.findIndex((l) => l.startsWith('Words and phrases'));
      const passages = lines.findIndex((l) => l.startsWith('Passages'));
      expect(
        words >= 0 && words < lines.indexOf(row ?? '') && passages > words && lines[passages + 1] === 'None yet',
        `the recall list tab's sections were ${JSON.stringify(lines)}`
      );

      // Tapping the row goes to where the entry was saved, as the Annotations tab's rows do, and closes the Navigator.
      expect(await page.run(tapRow, 'Marrowgate'), 'no Marrowgate row to tap');
      await sleep(400);
      expect(!(await page.run(navigatorOpen)), 'tapping the row left the Navigator open');
      expect(!(await page.run(popupShown, 300)), 'tapping the row opened a dialog');
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'Marrowgate', 5000);

      // An editor opened after the search has the count and its buttons at once.
      expect(await page.run(openRow, 'Marrowgate'), 'no Marrowgate row to open');
      const editor = await page.run(popupShown, 3000);
      expect(
        !!editor?.lines.includes(`Appears ${count} times in this book`) &&
          !!editor?.buttons.includes('Find all') &&
          !!editor?.buttons.includes('Go to'),
        `the entry editor showed ${JSON.stringify(editor)}`
      );

      // Find all shows every place as the search's results, at the first. What was typed and not saved goes with it,
      // rather than being lost.
      expect((await page.run(ownDefinition, 'town by the weir')) !== null, 'no own definition box');
      expect(await page.run(pressInDialog, 'Find all'), 'no Find all button');
      const shown = await page.run(searchCount, 3000);
      expect(shown === `1 / ${count}`, `the search bar counted ${JSON.stringify(shown)}, the tab said ${count}`);
      const kind = await page.run(searchKind);
      expect(kind === 'Where the recall entry appears', `the search bar's kind said ${JSON.stringify(kind)}`);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'Marrowgate', 5000);
      expect(await page.run(openRow, 'Marrowgate'), 'no Marrowgate row to open again');
      await page.run(popupShown, 3000);
      const kept = await page.run(ownDefinition);
      expect(kept === 'town by the weir', `after Find all, the own definition was ${JSON.stringify(kept)}`);
      expect(await page.run(pressInDialog, 'Cancel'), 'no Cancel button');

      // Closing the book saves what this device found, without waiting for the pause it otherwise waits for.
      await dismissDialogs(page);
      await page.run(closeEveryTab);
      const saved = await page.run(indexed, 'fixtures/!orbis-data', 'annotation-workhorse.epub', 5000);
      expect(saved['w:marrowgate'] === count, `the index file held ${JSON.stringify(saved)}, the tab said ${count}`);
    },
  },
];
