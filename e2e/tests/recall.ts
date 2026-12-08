// The recall list beyond the selection commands, which `palette-commands.ts` covers: what the Recall list tab shows.
// See docs/design/look-up-recall-list.md.

import type { Page } from '../cdp';
import {
  closeEveryTab,
  getDisplay,
  goToSectionWith,
  navigatorTabLines,
  openBook,
  orbisCommands,
  popupShown,
  removeVaultPath,
  runCommand,
  setDisplay,
  setRecallEnabled,
  setSettingLive,
  trashInVault,
  vaultText,
} from '../in-page';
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

/** Presses Open on the Recall list tab's row for `text`, which opens its entry's view. Says whether there was one. */
function openRow(text: string): boolean {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('#orbis-panel-pane-recall .orbis-saved-item'));
  const row = rows.find((r) => r.offsetParent !== null && (r.innerText ?? '').startsWith(text));
  const open = row?.querySelector<HTMLElement>('button[aria-label="Open entry"]');
  open?.click();
  return !!open;
}

/** How many dialogs are open. */
function popupCount(): number {
  return document.querySelectorAll('.orbis-popup').length;
}

/** Presses the × of the dialog on top. Says whether there was one. */
function closeTopDialog(): boolean {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const x = popups[popups.length - 1]?.querySelector<HTMLElement>('.orbis-popup-close-btn');
  x?.click();
  return !!x;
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

/** Waits for every dialog to close, up to `timeoutMs`. Says whether they did. */
async function popupGone(timeoutMs: number): Promise<boolean> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (!document.querySelector('.orbis-popup')) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
}

/** Whether the dialog on top's button labeled `text` is disabled. Null when it has none. */
function buttonDisabled(text: string): boolean | null {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const button = Array.from(popups[popups.length - 1]?.querySelectorAll('button') ?? []).find(
    (b) => (b.textContent ?? '').trim() === text
  );
  return button ? button.disabled : null;
}

/**
 * The editor's **Sentences for Fill in the blank**: the value chosen and the line under it, after choosing `choose`
 * when it is given. Null when the dialog on top has none.
 */
function blankFromField(choose: string | null): { value: string; options: string[]; hint: string } | null {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const select = popups[popups.length - 1]?.querySelector<HTMLSelectElement>('select.orbis-recall-blank-from');
  if (!select) return null;
  if (choose !== null) {
    select.value = choose;
    select.dispatchEvent(new Event('change'));
  }
  const hintId = select.getAttribute('aria-describedby') ?? '';
  return {
    value: select.value,
    options: Array.from(select.options).map((o) => o.text),
    hint: (hintId ? document.getElementById(hintId)?.textContent : '') ?? '',
  };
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

/** A word with a definition, so it is reviewed, as another device would have written it. */
function anotherDevicesWord(): string {
  const device = 'e2eword';
  const item = {
    id: 'e2e-weathered',
    text: 'weathered',
    kind: 'term',
    source: {
      cfiRange: 'epubcfi(/6/4!/4/8,/1:39,/1:48)',
      selectedText: 'weathered',
      sentence: 'Nobody in Marrowgate could say why the weathered lantern had been left so distant.',
    },
    senses: [{ dictionary: 'wordnet', pos: 'adjective', text: 'worn by exposure to the weather' }],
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

/** A word with a dictionary entry as long as Webster's gives a common word, as another device would have written it. */
function anotherDevicesLongWord(): string {
  const device = 'e2elong';
  const sense = (n: number) => ({
    dictionary: 'webster1913',
    text: `${n}. Something inclosing a light, and protecting it from wind, rain, etc.; sometimes portable, as a closed vessel or case of horn, perforated tin, glass, oiled paper, or other material, having a lamp or candle within.`,
  });
  const item = {
    id: 'e2e-lantern',
    text: 'lantern',
    kind: 'term',
    source: {
      cfiRange: 'epubcfi(/6/4!/4/8,/1:49,/1:56)',
      selectedText: 'lantern',
      sentence: 'Nobody in Marrowgate could say why the weathered lantern had been left so distant.',
    },
    senses: Array.from({ length: 12 }, (_, i) => sense(i + 1)),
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

/**
 * A word with sentences added in two chapters, out of the order they are in the book, as another device would have
 * written it. The second chapter's is in the next section of the spine.
 */
function anotherDevicesSentences(): string {
  const device = 'e2esentences';
  const sentence = (cfi: string, text: string) => ({ cfi, sentence: text, words: 'lantern' });
  const item = {
    id: 'e2e-sentences',
    text: 'lantern',
    kind: 'term',
    source: {
      cfiRange: 'epubcfi(/6/4!/4/8,/1:49,/1:56)',
      selectedText: 'lantern',
      sentence: 'Nobody in Marrowgate could say why the weathered lantern had been left so distant.',
    },
    senses: [{ dictionary: 'wordnet', pos: 'noun', text: 'light in a transparent protective case' }],
    sentences: [
      sentence('epubcfi(/6/6!/4/4,/1:0,/1:7)', 'Second chapter, the lantern again.'),
      sentence('epubcfi(/6/4!/4/12,/1:0,/1:7)', 'First chapter, the later lantern.'),
      sentence('epubcfi(/6/4!/4/10,/1:0,/1:7)', 'First chapter, the earlier lantern.'),
    ],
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

/** Deletes every recall file of the book whose names start `prefix`, so a test starts from the entries it seeds. */
async function clearRecall(folder: string, prefix: string): Promise<void> {
  const adapter = (
    window as unknown as {
      app: {
        vault: {
          adapter: {
            exists(p: string): Promise<boolean>;
            list(p: string): Promise<{ files: string[] }>;
            remove(p: string): Promise<void>;
          };
        };
      };
    }
  ).app.vault.adapter;
  if (!(await adapter.exists(folder))) return;
  for (const file of (await adapter.list(folder)).files) {
    if (file.slice(folder.length + 1).startsWith(prefix)) await adapter.remove(file);
  }
}

/** The reviews in the book's rebuilt recall file, once there are `n`, or what there are after `timeoutMs`. */
async function savedReviews(path: string, n: number, timeoutMs: number): Promise<{ card: string; result: string }[]> {
  const adapter = (window as unknown as { app: { vault: { adapter: { read(p: string): Promise<string> } } } }).app.vault
    .adapter;
  const started = Date.now();
  let reviews: { card: string; result: string }[] = [];
  while (Date.now() - started < timeoutMs) {
    try {
      reviews =
        (JSON.parse(await adapter.read(path)) as { reviews?: { card: string; result: string }[] }).reviews ?? [];
    } catch {
      reviews = [];
    }
    if (reviews.length >= n) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  return reviews.map(({ card, result }) => ({ card, result }));
}

/** Presses the Recall list tab's Review button. Says whether it was there to press. */
function pressReview(): boolean {
  const button = document.querySelector<HTMLButtonElement>('#orbis-panel-pane-recall .orbis-recall-review-row button');
  if (!button || button.disabled) return false;
  button.click();
  return true;
}

/** Presses the review start page's choice named `name`, such as *Due today*, and gives back what it says beside it. */
function pressChoice(name: string): string | null {
  const choice = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup .orbis-recall-choice')).find(
    (c) => c.querySelector('.orbis-recall-choice-name')?.textContent === name
  );
  choice?.click();
  return choice ? (choice.querySelector('.orbis-recall-choice-detail')?.textContent ?? '') : null;
}

/**
 * The Select entries list's rows, each as its entry and the line under it, with ✓ before those checked, and the one for
 * `toggle` clicked.
 */
function chooseRows(toggle?: string): string[] {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup .orbis-recall-choose-row'));
  const lines = rows.map((r) => {
    const box = r.querySelector('input');
    const meta = Array.from(r.querySelectorAll('.orbis-recall-choose-meta > span')).map((s) => s.textContent ?? '');
    return [
      `${box?.checked ? '✓ ' : ''}${r.querySelector('.orbis-recall-choose-entry')?.textContent ?? ''}`,
      ...meta,
    ].join(' · ');
  });
  rows
    .find((r) => r.querySelector('.orbis-recall-choose-entry')?.textContent === toggle)
    ?.querySelector('input')
    ?.click();
  return lines;
}

/** Presses the ⓘ beside the Select entries row for `text`. Says whether there was one. */
function openFromList(text: string): boolean {
  const item = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup .orbis-recall-choose-item')).find(
    (i) => i.querySelector('.orbis-recall-choose-entry')?.textContent === text
  );
  const open = item?.querySelector<HTMLElement>('.orbis-recall-choose-open');
  open?.click();
  return !!open;
}

/** Forget the entries last chosen for `bookPath`, as a device that never chose would have none. */
function forgetChosen(bookPath: string): void {
  const app = (window as unknown as { app: { saveLocalStorage(key: string, value: string | null): void } }).app;
  app.saveLocalStorage(`orbis-recall-chosen:${bookPath}`, null);
}

/**
 * Keeps the order entries were made in when a review starts, `on` before starting it and off after. Entries due the
 * same day are shuffled, and with `Math.random` just under 1 the shuffle swaps nothing. Only around the start, since
 * the page uses it for other things.
 */
function pinShuffle(on: boolean): void {
  const w = window as unknown as { orbisE2eRandom?: () => number };
  if (on) {
    w.orbisE2eRandom = Math.random;
    Math.random = () => 0.999999;
  } else if (w.orbisE2eRandom) {
    Math.random = w.orbisE2eRandom;
    delete w.orbisE2eRandom;
  }
}

/** Sets the synced **Sentences for Fill in the blank**, which each entry follows unless its editor says otherwise. */
async function setBlankFrom(value: string): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        plugins: { plugins: Record<string, { settings: Record<string, unknown>; saveSettings(): Promise<void> }> };
      };
    }
  ).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  plugin.settings.recallBlankFrom = value;
  await plugin.saveSettings();
}

/** Sets the recall review's synced setting: which kinds of card it shows. */
async function setRecallSettings(cards: unknown[]): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        plugins: { plugins: Record<string, { settings: Record<string, unknown>; saveSettings(): Promise<void> }> };
      };
    }
  ).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  plugin.settings.recallCards = cards;
  await plugin.saveSettings();
}

/**
 * Closes Obsidian's settings. `dismissDialogs` cannot, since on a computer they are a window of their own, and Escape
 * goes to the book's. Left open, that window keeps the focus, so the dialogs and notices of the tests after it open
 * there, where they look for none.
 */
function closeSettings(): void {
  (window as unknown as { app: { setting: { close(): void } } }).app.setting.close();
}

/**
 * Opens Obsidian's settings at Orbis's Recall list page, by its row on Orbis's tab. False if there was no row. On a
 * computer the settings are a window of their own, so they are looked for in the document Orbis's tab is drawn in.
 */
async function openRecallSettings(): Promise<boolean> {
  const app = (
    window as unknown as {
      app: { setting: { open(): void; openTabById(id: string): void; activeTab?: { containerEl?: HTMLElement } } };
    }
  ).app;
  app.setting.open();
  app.setting.openTabById('orbis-reader');
  await new Promise((r) => setTimeout(r, 500));
  const doc = app.setting.activeTab?.containerEl?.ownerDocument;
  const row = [...(doc?.querySelectorAll<HTMLElement>('.setting-item') ?? [])].find(
    (el) => el.querySelector('.setting-item-name')?.textContent === 'Recall list'
  );
  if (!row) return false;
  row.click();
  await new Promise((r) => setTimeout(r, 300));
  return true;
}

/** A row on the open settings page, in the settings' own document, by name: whether its toggle is on and locked, and its description. */
function settingsRow(name: string): { on: boolean; locked: boolean; desc: string } | null {
  const app = (window as unknown as { app: { setting: { activeTab?: { containerEl?: HTMLElement } } } }).app;
  const doc = app.setting.activeTab?.containerEl?.ownerDocument;
  const row = [...(doc?.querySelectorAll<HTMLElement>('.setting-item') ?? [])].find(
    (el) => el.querySelector('.setting-item-name')?.textContent === name
  );
  const toggle = row?.querySelector<HTMLElement>('.checkbox-container');
  if (!row || !toggle) return null;
  return {
    on: toggle.classList.contains('is-enabled'),
    locked: toggle.classList.contains('is-disabled') || !!toggle.querySelector('input')?.disabled,
    desc: row.querySelector('.setting-item-description')?.textContent ?? '',
  };
}

/**
 * Writes `recallCards` into `data.json` as another device or a sync tool would, and tells Orbis as Obsidian does when
 * the file changes under it.
 */
async function recallCardsArrive(cards: unknown[]): Promise<void> {
  const app = (
    window as unknown as {
      app: {
        vault: { adapter: { read(p: string): Promise<string>; write(p: string, d: string): Promise<void> } };
        plugins: { plugins: Record<string, { manifest: { dir: string }; onExternalSettingsChange(): Promise<void> }> };
      };
    }
  ).app;
  const plugin = app.plugins.plugins['orbis-reader'];
  const path = `${plugin.manifest.dir}/data.json`;
  const data = JSON.parse(await app.vault.adapter.read(path)) as Record<string, unknown>;
  data.recallCards = cards;
  await app.vault.adapter.write(path, JSON.stringify(data, null, 2));
  await plugin.onExternalSettingsChange();
}

/** The entry editor's Cards, each as its name, with ✓ before those checked, and those named in `toggle` clicked. */
function editorCards(toggle: string[] = []): string[] {
  const names = ['Definition', 'Fill in the blank', 'Word from definition'];
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup label.orbis-recall-sense')).filter((r) =>
    names.includes((r.textContent ?? '').trim())
  );
  const lines = rows.map((r) => `${r.querySelector('input')?.checked ? '✓ ' : ''}${(r.textContent ?? '').trim()}`);
  for (const r of rows) if (toggle.includes((r.textContent ?? '').trim())) r.querySelector('input')?.click();
  return lines;
}

/** Sets Show recall entries as the Reading behavior setting does, and gives back the tab's checkbox after a moment. */
async function setRecallSwitch(on: boolean): Promise<boolean | null> {
  const app = (
    window as unknown as {
      app: {
        saveLocalStorage(key: string, value: string): void;
        workspace: { trigger(name: string, on: boolean): void };
      };
    }
  ).app;
  app.saveLocalStorage('orbis-recall-visible', String(on));
  app.workspace.trigger('orbis-reader:recall-shown', on);
  await new Promise((r) => setTimeout(r, 300));
  return document.querySelector<HTMLInputElement>('#orbis-panel-pane-recall .orbis-recall-show input')?.checked ?? null;
}

/** Closes the dialog on top with its ×. */
function closeDialog(): boolean {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const x = popups[popups.length - 1]?.querySelector<HTMLButtonElement>('.orbis-popup-close-btn');
  x?.click();
  return !!x;
}

/** The review's answers, each as its name and the time under it, and the one named `press` pressed. */
function reviewAnswers(press?: string): string[] {
  const cells = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup .orbis-recall-answer-cell'));
  const answers = cells.map(
    (c) =>
      `${c.querySelector('.orbis-recall-answer')?.textContent ?? ''} · ${c.querySelector('.orbis-recall-answer-when')?.textContent ?? ''}`
  );
  cells
    .map((c) => c.querySelector<HTMLElement>('.orbis-recall-answer'))
    .find((b) => b?.textContent === press)
    ?.click();
  return answers;
}

/** The keys shown on the buttons of the dialog on top, as `Skip=S`, in their order. */
function keyHints(): string[] {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  return Array.from(popups[popups.length - 1]?.querySelectorAll<HTMLElement>('button[data-orbis-key]') ?? []).map(
    (b) => `${(b.textContent ?? '').trim()}=${b.getAttribute('data-orbis-key') ?? ''}`
  );
}

/**
 * The turned card's layout with one side made very long, as a dictionary's long definition makes the front of a Word
 * from definition card or the back of a Definition card: whether that side scrolls on its own, whether the other side
 * is shown whole without a scroll, and whether Show in context is in view.
 */
function longSideLayout(side: 'front' | 'back'): { longScrolls: boolean; shortWhole: boolean; contextInView: boolean } {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const pop = popups[popups.length - 1];
  const front = pop?.querySelector<HTMLElement>('.orbis-recall-card-front');
  const back = pop?.querySelector<HTMLElement>('.orbis-recall-card-back');
  const context = pop?.querySelector<HTMLElement>('.orbis-recall-show-in-book');
  const box = pop?.querySelector<HTMLElement>('.orbis-recall-review');
  if (!front || !back || !context || !box) return { longScrolls: false, shortWhole: false, contextInView: false };
  const [long, short] = side === 'front' ? [front, back] : [back, front];
  long.createDiv({ text: 'A very long definition. '.repeat(400) });
  const frame = box.getBoundingClientRect();
  const inView = (el: HTMLElement): boolean => {
    const r = el.getBoundingClientRect();
    return r.height > 0 && r.top >= frame.top - 1 && r.bottom <= frame.bottom + 1;
  };
  return {
    longScrolls: long.scrollHeight > long.clientHeight + 10 && box.scrollHeight <= box.clientHeight + 1,
    shortWhole: inView(short) && short.scrollHeight <= short.clientHeight,
    contextInView: inView(context),
  };
}

/** Types `name` into the set editor's Name field. Says whether there was one. */
function setName(name: string): boolean {
  const input = document.querySelector<HTMLInputElement>('.orbis-popup .orbis-recall-set-name input');
  if (!input) return false;
  input.value = name;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
}

/**
 * The start page's saved sets, each as its name and count, and the pencil (`Edit`) or trash (`Delete`) beside the one
 * named `name` pressed.
 */
function startSets(name?: string, action: 'Edit' | 'Delete' = 'Edit'): string[] {
  const rows = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup .orbis-recall-set-row'));
  const lines = rows.map(
    (r) =>
      `${r.querySelector('.orbis-recall-choice-name')?.textContent ?? ''} · ${r.querySelector('.orbis-recall-choice-detail')?.textContent ?? ''}`
  );
  rows
    .find((r) => r.querySelector('.orbis-recall-choice-name')?.textContent === name)
    ?.querySelector<HTMLButtonElement>(`.orbis-recall-set-act[aria-label^="${action} "]`)
    ?.click();
  return lines;
}

/** Presses the button named `label` in the confirm on top. Says whether there was one. */
function pressInConfirm(label: string): boolean {
  const all = Array.from(document.querySelectorAll<HTMLElement>('.modal-container'));
  const button = Array.from(all[all.length - 1]?.querySelectorAll<HTMLButtonElement>('button') ?? []).find(
    (b) => (b.textContent ?? '').trim() === label
  );
  button?.click();
  return !!button;
}

/** The book's saved sets in its rebuilt recall file, once there are `n`, or what there are after `timeoutMs`. */
async function savedSets(path: string, n: number, timeoutMs: number): Promise<{ name: string; entryIds: string[] }[]> {
  const adapter = (window as unknown as { app: { vault: { adapter: { read(p: string): Promise<string> } } } }).app.vault
    .adapter;
  const started = Date.now();
  let sets: { name: string; entryIds: string[] }[] = [];
  while (Date.now() - started < timeoutMs) {
    try {
      sets = (JSON.parse(await adapter.read(path)) as { sets?: { name: string; entryIds: string[] }[] }).sets ?? [];
    } catch {
      sets = [];
    }
    if (sets.length === n) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  return sets.map(({ name, entryIds }) => ({ name, entryIds }));
}

/** Presses `key` in the dialog on top, on the dialog rather than a button in it. */
function keyInDialog(key: string): void {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  popups[popups.length - 1]?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
}

/** A passage, the first 200 characters of the chapter's second paragraph, as another device would have written it. */
function anotherDevicesPassage(): string {
  const device = 'e2epassage';
  const text =
    'In Marrowgate the kitchen garden was narrow, and the workshop beyond it was patient too. Before breakfast, Esker painted the bell tower and thought about Farrow';
  const item = {
    id: 'e2e-passage',
    text,
    kind: 'passage',
    question: 'What did Esker paint?',
    source: { cfiRange: `epubcfi(/6/4!/4/10,/1:0,/1:${text.length})`, selectedText: text, sentence: text },
    senses: [],
    // Saved before the word, so it comes first in the list: a tap on the word in it still opens the word.
    createdAt: 0,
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

/**
 * Where the first passage bar is against the book's text, once there is one: how far left of the book view it starts,
 * and whether it is inside its layer and so not cut off. Null when there is none.
 */
async function firstBar(timeoutMs: number): Promise<{ besideView: number; inLayer: boolean; height: number } | null> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const bar = document.querySelector<HTMLElement>('.orbis-recall-bar');
    const view = document.querySelector<HTMLElement>('foliate-view');
    const layer = document.querySelector<HTMLElement>('.orbis-recall-layer');
    if (bar && view && layer) {
      const b = bar.getBoundingClientRect();
      const l = layer.getBoundingClientRect();
      return {
        besideView: view.getBoundingClientRect().left - b.left,
        inLayer: b.left >= l.left && b.right <= l.right,
        height: b.height,
      };
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}

/** How many dots and bars the recall marks draw on the sections showing, once there are `atLeast` dots and `barsAtLeast` bars. */
async function recallDrawn(
  atLeast: number,
  timeoutMs: number,
  barsAtLeast = 0
): Promise<{ dots: number; bars: number }> {
  type Content = { index: number; overlayer?: { element: SVGElement } };
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { foliateView?: { renderer: { getContents(): Content[] } } }
    | undefined;
  const started = Date.now();
  let out = { dots: 0, bars: 0 };
  while (Date.now() - started < timeoutMs) {
    out = { dots: 0, bars: 0 };
    for (const c of view?.foliateView?.renderer.getContents() ?? []) {
      const svg = c.overlayer?.element;
      out.dots += svg?.querySelectorAll('line[stroke-dasharray]').length ?? 0;
    }
    out.bars = document.querySelectorAll('.orbis-recall-bar').length;
    // The bars are placed a frame after the dots are drawn, so they are waited for too.
    if (out.dots >= atLeast && out.bars >= barsAtLeast) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  return out;
}

/**
 * Click the first place `word` appears in the section showing, after `before` when one is given, as a mouse would. Says
 * whether it was found.
 */
function clickWord(word: string, before = ''): boolean {
  type Content = { doc: Document };
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { foliateView?: { renderer: { getContents(): Content[] } } }
    | undefined;
  for (const { doc } of view?.foliateView?.renderer.getContents() ?? []) {
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const found = (n as Text).data.indexOf(before + word);
      if (found < 0) continue;
      const at = found + before.length;
      const range = doc.createRange();
      range.setStart(n, at);
      range.setEnd(n, at + word.length);
      const r = range.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const target = doc.elementFromPoint(x, y) ?? doc.body;
      const init = { bubbles: true, cancelable: true, clientX: x, clientY: y, detail: 1, view: doc.defaultView };
      target.dispatchEvent(new PointerEvent('pointerdown', { ...init, pointerType: 'mouse' }));
      target.dispatchEvent(new MouseEvent('click', init));
      return true;
    }
  }
  return false;
}

/**
 * Marks the paragraph that starts with `start`, or writes a note on it, then opens it as a tap does: the marks bar for a
 * mark, Note View for a note. Says whether it was found.
 */
async function markAndOpen(start: string, asNote: boolean): Promise<boolean> {
  type Content = { doc: Document; index: number };
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | {
        foliateView?: { renderer: { getContents(): Content[] } };
        openNoteView(id: string): void;
        annot: {
          offeredPreset(): unknown;
          rangeCfi(r: Range, i: number): string;
          highlightRange(r: Range, i: number): void;
          saveNote(o: { cfiRange: string; text: string; selectedText: string }): void;
          handleShowAnnotation(cfi: string, r: Range): void;
          notes: { id: string; cfiRange: string }[];
        };
      }
    | undefined;
  if (!view) return false;
  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
  for (let wait = 0; !view.annot.offeredPreset() && wait < 50; wait++) await sleep(200);
  for (const { doc, index } of view.foliateView?.renderer.getContents() ?? []) {
    const p = Array.from(doc.querySelectorAll('p')).find((el) => (el.textContent ?? '').trim().startsWith(start));
    if (!p) continue;
    const walker = doc.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    const texts: Text[] = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if ((n as Text).data.trim()) texts.push(n as Text);
    const range = doc.createRange();
    range.setStart(texts[0], texts[0].data.length - texts[0].data.trimStart().length);
    const last = texts[texts.length - 1];
    range.setEnd(last, last.data.trimEnd().length);
    const cfi = view.annot.rangeCfi(range, index);
    if (asNote) {
      view.annot.saveNote({
        cfiRange: cfi,
        text: 'A note',
        selectedText: range.toString().replace(/\s+/g, ' ').trim(),
      });
      await sleep(300);
      const note = view.annot.notes.find((n) => n.cfiRange === cfi);
      if (!note) return false;
      view.openNoteView(note.id);
    } else {
      view.annot.highlightRange(range, index);
      await sleep(300);
      view.annot.handleShowAnnotation(cfi, range);
    }
    return true;
  }
  return false;
}

/** Presses the Recall menu's row whose first line is `name`. Says whether there was one. */
function pressMenuRow(name: string): boolean {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const row = Array.from(popups[popups.length - 1]?.querySelectorAll<HTMLElement>('.orbis-mark-pick-row') ?? []).find(
    (r) => (r.querySelector('.orbis-mark-pick-name')?.textContent ?? '').trim() === name
  );
  row?.click();
  return !!row;
}

/** The Recall button on screen, in the marks bar or Note View: whether it is tinted, and pressed when `press`. */
function recallButton(press: boolean): { tinted: boolean; label: string } | null {
  const button = Array.from(document.querySelectorAll<HTMLElement>('.orbis-recall-btn')).find(
    (b) => b.offsetParent !== null
  );
  if (!button) return null;
  const out = { tinted: button.classList.contains('is-set'), label: button.getAttribute('aria-label') ?? '' };
  if (press) button.click();
  return out;
}

/** Selects `word` in the paragraph on screen that starts with `start`, as a reader would. Says whether it was there. */
function selectWord(start: string, word: string): boolean {
  type Content = { doc: Document };
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { foliateView?: { renderer: { getContents(): Content[] } } }
    | undefined;
  for (const { doc } of view?.foliateView?.renderer.getContents() ?? []) {
    const p = Array.from(doc.querySelectorAll('p')).find((el) => (el.textContent ?? '').trim().startsWith(start));
    if (!p) continue;
    const walker = doc.createTreeWalker(p, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
      const at = n.data.indexOf(word);
      if (at < 0) continue;
      const range = doc.createRange();
      range.setStart(n, at);
      range.setEnd(n, at + word.length);
      const selection = doc.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      return true;
    }
  }
  return false;
}

/** The entries saved in the book's rebuilt recall file, once one has `field`, or after `timeoutMs`. */
async function savedEntries(path: string, field: string, timeoutMs: number): Promise<Record<string, unknown>[]> {
  const adapter = (window as unknown as { app: { vault: { adapter: { read(p: string): Promise<string> } } } }).app.vault
    .adapter;
  const started = Date.now();
  let entries: Record<string, unknown>[] = [];
  while (Date.now() - started < timeoutMs) {
    try {
      entries = (JSON.parse(await adapter.read(path)) as { entries: Record<string, unknown>[] }).entries;
      if (entries.some((e) => field in e)) break;
    } catch {
      /* not written yet */
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return entries;
}

/** A device file of words, each with one sense, as another device would have written them. `first` takes only Choice. */
function deviceWords(device: string, words: [string, string][]): string {
  const records = words.map(([text, sense], i) => ({
    id: `e2e-${text}`,
    type: 'recall',
    device,
    version: { clock: 0, at: '2026-12-01T00:00:00.000Z' },
    deleted: false,
    item: {
      id: `e2e-${text}`,
      text,
      kind: 'term',
      source: {
        cfiRange: `epubcfi(/6/4!/4/8,/1:${i},/1:${i + 1})`,
        selectedText: text,
        sentence: `${text}.`,
      },
      senses: [{ dictionary: 'wordnet', pos: 'noun', text: sense }],
      ...(i === 0 ? { cards: ['choice'] } : {}),
      createdAt: i + 1,
    },
  }));
  return JSON.stringify({ version: 1, device, records });
}

/**
 * The reading data's Recall list section, once its title reads `title`, or after `timeoutMs`: its title with the
 * count, the header's summary line, and each row's lines. Opens the section so the rows are drawn as shown.
 */
async function readingDataRecall(
  title: string,
  timeoutMs: number
): Promise<{ title: string; summary: string; rows: string[][] }> {
  const started = Date.now();
  let found = { title: '', summary: '', rows: [] as string[][] };
  while (Date.now() - started < timeoutMs) {
    const view = document.querySelector<HTMLElement>('.workspace-leaf.mod-active .orbis-data-view, .orbis-data-view');
    const section = Array.from(view?.querySelectorAll<HTMLDetailsElement>('details.orbis-data-details') ?? []).find(
      (d) => d.querySelector('summary')?.textContent?.startsWith('Recall list')
    );
    if (section) {
      section.open = true;
      found = {
        title: (section.querySelector('summary')?.innerText ?? '').replace(/\s+/g, ' ').trim(),
        summary: view?.querySelector<HTMLElement>('.orbis-data-meta .orbis-data-summary-line')?.innerText ?? '',
        rows: Array.from(section.querySelectorAll<HTMLElement>('.orbis-data-item')).map((r) =>
          r.innerText
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
        ),
      };
      if (found.title === title) break;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  return found;
}

/** Closes every tab showing a book's reading data. */
function closeReadingData(): void {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { detach(): void }[] } } }).app;
  for (const leaf of app.workspace.getLeavesOfType('orbis-data-view')) leaf.detach();
}

/** A Choice card's meanings, in order, each with its key, as `1 a low dam`. */
function choiceOptionLines(): string[] {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  return Array.from(popups[popups.length - 1]?.querySelectorAll<HTMLElement>('.orbis-recall-option') ?? []).map(
    (b) => `${b.getAttribute('data-orbis-key') ?? ''} ${b.textContent ?? ''}`
  );
}

/** Presses the editor's word `word` in Words to hide, and gives back the words hidden then. */
function pressHideWord(word: string): string[] {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const words = Array.from(popups[popups.length - 1]?.querySelectorAll<HTMLElement>('.orbis-recall-hide-word') ?? []);
  words.find((w) => w.textContent === word)?.click();
  return Array.from(
    document.querySelectorAll<HTMLElement>('.orbis-popup .orbis-recall-hide-word[aria-pressed="true"]')
  ).map((w) => w.textContent ?? '');
}

/**
 * Fills the new-entry editor on top: picks the kind named `kind`, then the word or question, and the definition or
 * answer. Says whether the fields were there.
 */
function fillNewEntry(kind: string, first: string, second: string): boolean {
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const top = popups[popups.length - 1];
  const choice = Array.from(top?.querySelectorAll<HTMLElement>('.orbis-recall-kind-choice') ?? []).find(
    (l) => (l.textContent ?? '').trim() === kind
  );
  choice?.querySelector('input')?.click();
  const shown = <T extends HTMLElement>(sel: string): T[] =>
    Array.from(top?.querySelectorAll<T>(sel) ?? []).filter((el) => el.offsetParent !== null);
  const set = (el: HTMLInputElement | HTMLTextAreaElement | undefined, value: string): boolean => {
    if (!el) return false;
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  };
  const boxes = shown<HTMLTextAreaElement>('textarea');
  if (kind === 'Word or phrase')
    return set(shown<HTMLInputElement>('input.orbis-recall-word')[0], first) && set(boxes[0], second);
  return set(boxes[0], first) && set(boxes[1], second);
}

/** Presses the Recall list tab's New entry. */
function pressNewEntry(): boolean {
  const button = document.querySelector<HTMLButtonElement>('#orbis-panel-pane-recall .orbis-recall-new');
  button?.click();
  return !!button;
}

/**
 * Opens the book with only the recall list another device wrote: its passage, and its word unless `word` is false.
 * The book's recall files are cleared first, so the test starts from these.
 */
async function openSeeded(page: Page, { word = true }: { word?: boolean } = {}): Promise<void> {
  const folder = 'fixtures/!orbis-data';
  await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
  await page.run(seed, folder, `${folder}/annotation-workhorse.epub.recall.e2epassage.json`, anotherDevicesPassage());
  if (word) {
    await page.run(seed, folder, `${folder}/annotation-workhorse.epub.recall.e2eword.json`, anotherDevicesWord());
  }
  await page.run(openBook, BOOK, 20000);
}

/** `test`, run with the recall list turned on, and turned off again after, pass or fail. */
function withRecallOn(test: E2eTest): E2eTest {
  return {
    ...test,
    run: async (ctx) => {
      await ctx.page.run(setRecallEnabled, true);
      try {
        await test.run(ctx);
      } finally {
        await ctx.page.run(setRecallEnabled, false);
      }
    },
  };
}

const recallOnTests: E2eTest[] = [
  {
    name: "a review starts from a page of choices, shows each entry's next card, takes the answers by button or key or a skip, and remembers what was chosen",
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      await openSeeded(page);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      const before = await page.run(navigatorTabLines, 'recall', 'due for review', 5000);
      expect(
        before.includes('2 due for review') && before.filter((l) => l === 'New').length === 2,
        `the recall list tab showed ${JSON.stringify(before)}`
      );
      await page.run(forgetChosen, BOOK);
      expect(await page.run(pressReview), 'no Review button to press');

      // The start page: Due today and All entries both review the two, and Select entries selects.
      const start = await page.run(dialogLinesUntil, '^Due today$', 5000);
      expect(
        start.includes('All entries') &&
          start.includes('Select entries') &&
          !start.some((l) => l.startsWith('Fill in the blank can use')) &&
          !start.includes('Review finished'),
        `the start page showed ${JSON.stringify(start)}`
      );
      // Shuffle all the cards, at the left of the footer, unchecked at first. Checking it is the plugin's setting, for
      // every book.
      const shuffle = (click: boolean) => {
        const label = Array.from(document.querySelectorAll('.orbis-popup .orbis-actions-footer label')).find(
          (l) => (l.textContent ?? '').trim() === 'Shuffle all the cards'
        );
        const input = label?.querySelector('input');
        if (click) input?.click();
        const app = (
          window as unknown as { app: { plugins: { plugins: Record<string, { settings: Record<string, unknown> }> } } }
        ).app;
        return input
          ? { checked: input.checked, setting: app.plugins.plugins['orbis-reader'].settings.recallShuffleAll }
          : null;
      };
      const unshuffled = await page.run(shuffle, false);
      expect(
        unshuffled?.checked === false && unshuffled.setting === false,
        `Shuffle all the cards was ${JSON.stringify(unshuffled)}`
      );
      const shuffled = await page.run(shuffle, true);
      expect(shuffled?.checked === true && shuffled.setting === true, `checked, it was ${JSON.stringify(shuffled)}`);
      const back = await page.run(shuffle, true);
      expect(back?.checked === false && back.setting === false, `unchecked again, it was ${JSON.stringify(back)}`);
      // The arrows move the selection between the choices, stopping at the ends, and Enter starts the one selected.
      const selected = () =>
        document.querySelector('.orbis-popup .orbis-recall-choice.is-selected .orbis-recall-choice-name')
          ?.textContent ?? '';
      expect((await page.run(selected)) === 'Due today', 'Due today was not selected at first');
      const dueDetail = await page.run(
        () => document.querySelector('.orbis-popup .orbis-recall-choice .orbis-recall-choice-detail')?.textContent ?? ''
      );
      expect(dueDetail === '2 entries', `Due today said ${dueDetail}`);
      await page.run(keyInDialog, 'ArrowDown');
      await page.run(keyInDialog, 'ArrowDown');
      await page.run(keyInDialog, 'ArrowDown');
      expect(
        (await page.run(selected)) === 'Select entries',
        `after three downs, ${await page.run(selected)} was selected`
      );
      await page.run(keyInDialog, 'ArrowUp');
      await page.run(keyInDialog, 'ArrowUp');
      expect((await page.run(selected)) === 'Due today', `after two ups, ${await page.run(selected)} was selected`);
      await page.run(pinShuffle, true);
      await page.run(keyInDialog, 'Enter');
      await page.run(pinShuffle, false);

      // The passage first, as it was made first: its question, then the passage once turned.
      const question = await page.run(dialogLinesUntil, '^1 of 2$', 5000);
      expect(
        question.includes('Passage recall') &&
          question.includes('Not reviewed yet') &&
          question.includes('Shown daily') &&
          question.includes('What did Esker paint?') &&
          !question.some((l) => l.startsWith('In Marrowgate the kitchen')),
        `the first card showed ${JSON.stringify(question)}`
      );
      expect(await page.run(pressInDialog, 'Show answer'), 'no Show answer');
      const turnedHints = await page.run(keyHints);
      expect(
        JSON.stringify(turnedHints) ===
          JSON.stringify(['Back=B', 'Forgot=1', 'Hard=2', 'Got it=3', 'Easy=4', 'Skip=S']),
        `the turned card's keys were ${JSON.stringify(turnedHints)}`
      );
      const passageBack = await page.run(dialogLinesUntil, '^In Marrowgate the kitchen', 3000);
      expect(
        passageBack.some((l) => l.startsWith('In Marrowgate the kitchen')) && passageBack.includes('Next review'),
        `the turned card showed ${JSON.stringify(passageBack)}`
      );
      // Each answer says when it brings a new entry back, from Forgot on the left to Easy on the right.
      const answers = await page.run(reviewAnswers, 'Got it');
      expect(
        JSON.stringify(answers) ===
          JSON.stringify(['Forgot · Tomorrow', 'Hard · Tomorrow', 'Got it · In 2 days', 'Easy · In 4 days']),
        `the answers were ${JSON.stringify(answers)}`
      );

      // The word's Meaning card. B goes back to the passage's question, taking its answer back, and it is answered
      // again.
      await page.run(dialogLinesUntil, '^2 of 2$', 3000);
      await page.run(keyInDialog, 'b');
      const backAgain = await page.run(dialogLinesUntil, '^1 of 2$', 3000);
      expect(
        backAgain.includes('What did Esker paint?') && !backAgain.includes('Next review'),
        `B showed ${JSON.stringify(backAgain)}`
      );
      expect(await page.run(pressInDialog, 'Show answer'), 'no Show answer after going back');
      await page.run(dialogLinesUntil, '^Next review$', 3000);
      await page.run(reviewAnswers, 'Got it');

      // The word's Meaning card, turned and answered from the keyboard.
      const meaning = await page.run(dialogLinesUntil, '^2 of 2$', 3000);
      expect(
        meaning.includes('Definition') && meaning.includes('weathered'),
        `the second card showed ${JSON.stringify(meaning)}`
      );
      await page.run(keyInDialog, ' ');
      const meaningBack = await page.run(dialogLinesUntil, 'worn by exposure', 3000);
      expect(
        meaningBack.some((l) => l.includes('worn by exposure')),
        `Space showed ${JSON.stringify(meaningBack)}`
      );
      // With a very long back, the back scrolls on its own and the word on the front is shown whole, with no scroll.
      const longBack = await page.run(longSideLayout, 'back');
      expect(
        longBack.longScrolls && longBack.shortWhole && longBack.contextInView,
        `a long Definition card was laid out ${JSON.stringify(longBack)}`
      );
      await page.run(keyInDialog, '1');
      // The start page comes back, saying how many were answered. Nothing is due now, and All entries still has both.
      const done = await page.run(dialogLinesUntil, '^Review finished$', 3000);
      expect(
        done.includes('You reviewed 2 entries.') &&
          done.includes('Nothing due for review') &&
          !done.includes('Due today') &&
          done.includes('All entries'),
        `the end of the review showed ${JSON.stringify(done)}`
      );

      // Saved at the end, both answers, and the tab says nothing is due now.
      const reviews = await page.run(savedReviews, `${folder}/annotation-workhorse.epub.recall.json`, 2, 5000);
      expect(
        JSON.stringify(reviews) ===
          JSON.stringify([
            { card: 'question', result: 'good' },
            { card: 'meaning', result: 'again' },
          ]),
        `the saved reviews were ${JSON.stringify(reviews)}`
      );

      // Select entries: nothing checked on a device that never selected any. The word alone, then Skip, which records
      // nothing.
      expect((await page.run(pressChoice, 'Select entries')) !== null, 'no Select entries on the start page');
      await page.run(dialogLinesUntil, '^Entries · \\d+ of \\d+$', 3000);
      const rows = await page.run(chooseRows, 'weathered');
      expect(
        rows.length === 2 &&
          rows.includes(
            'weathered · Due tomorrow · Last reviewed today · Shown daily · Next card: Fill in the blank'
          ) &&
          rows.some((r) =>
            r.endsWith(' · Due in 2 days · Last reviewed today · Shown every 2 days · Next card: Passage recall')
          ),
        `the Select entries list showed ${JSON.stringify(rows)}`
      );
      expect(await page.run(pressInDialog, 'Start'), 'no Start in the Select entries list');
      const chosen = await page.run(dialogLinesUntil, '^1 of 1$', 3000);
      // The word's next card in turn, after the Meaning card it was answered on: Blank, from its sentence.
      expect(chosen.includes('Fill in the blank'), `the chosen review showed ${JSON.stringify(chosen)}`);
      // On a computer each button shows its key: Next, before the card is turned. N moves on, as Next does.
      const hints = await page.run(keyHints);
      expect(
        JSON.stringify(hints) === JSON.stringify(['Back=B', 'Show answer=Space', 'Next=N']),
        `the card's keys were ${JSON.stringify(hints)}`
      );
      await page.run(keyInDialog, 'n');
      const skipped = await page.run(dialogLinesUntil, '^Review finished$', 3000);
      expect(
        !skipped.some((l) => l.startsWith('You reviewed')),
        `after Skip the dialog showed ${JSON.stringify(skipped)}`
      );
      // Select entries again opens with the word checked, as last selected.
      await page.run(pressChoice, 'Select entries');
      await page.run(dialogLinesUntil, '^Entries · \\d+ of \\d+$', 3000);
      const again = await page.run(chooseRows);
      expect(
        again.some((r) => r.startsWith('✓ weathered · ')) && again.filter((r) => r.startsWith('✓')).length === 1,
        `Select entries did not remember the word: ${JSON.stringify(again)}`
      );
      // End review, partway through All entries, goes back to the start page.
      expect(await page.run(pressInDialog, 'Back'), 'no Back in the Select entries list');
      await page.run(dialogLinesUntil, '^All entries$', 3000);
      await page.run(pressChoice, 'All entries');
      await page.run(dialogLinesUntil, 'of 2', 3000);
      // Turned, the button is Skip, with S, and N still moves on, recording nothing.
      await page.run(keyInDialog, ' ');
      await page.run(dialogLinesUntil, '^Next review$', 3000);
      const turnedKeys = await page.run(keyHints);
      expect(turnedKeys.at(-1) === 'Skip=S', `the turned card's keys were ${JSON.stringify(turnedKeys)}`);
      await page.run(keyInDialog, 'n');
      await page.run(dialogLinesUntil, '^2 of 2$', 3000);
      expect(await page.run(pressInDialog, 'End review'), 'no End review on the card');
      const ended = await page.run(dialogLinesUntil, '^Review finished$', 3000);
      expect(ended.includes('All entries'), `End review showed ${JSON.stringify(ended)}`);
      expect(await page.run(closeDialog), 'no × on the review');
      // Skip saved nothing: still the two answers, after waiting a moment for a third.
      const kept = await page.run(savedReviews, `${folder}/annotation-workhorse.epub.recall.json`, 3, 1500);
      expect(kept.length === 2, `after Skip the saved reviews were ${JSON.stringify(kept)}`);
      const after = await page.run(navigatorTabLines, 'recall', 'Nothing due', 5000);
      expect(
        after.includes('Nothing due for review') && after.includes('Due in 2 days') && after.includes('Due tomorrow'),
        `after the review the tab showed ${JSON.stringify(after)}`
      );

      // With Fill in the blank turned off, the word's next card after Definition is Word from definition.
      await page.run(setRecallSettings, [{ id: 'blank', visible: false }]);
      expect(await page.run(pressReview), 'no Review button to press');
      await page.run(dialogLinesUntil, '^All entries$', 5000);
      await page.run(pressChoice, 'All entries');
      const straight = await page.run(dialogLinesUntil, '^1 of 2$', 5000);
      expect(
        straight.includes('Word from definition'),
        `with Fill in the blank off, Review showed ${JSON.stringify(straight)}`
      );
      // Show in context is not on the front, where it would mark the word the card asks for. Turned, it opens the
      // paragraph over the card, with nothing that leaves for the book, and closing it goes back to the card.
      expect(!(await page.run(pressInDialog, 'Show in context')), 'Show in context was on the front of the card');
      await page.run(keyInDialog, ' ');
      await page.run(dialogLinesUntil, '^Next review$', 3000);
      expect(await page.run(pressInDialog, 'Show in context'), 'no Show in context on the turned card');
      const context = await page.run(dialogLinesUntil, 'weathered', 5000);
      expect(
        context.includes('In context') &&
          context.some((l) => l.includes('weathered')) &&
          !context.includes('Go to book'),
        `Show in context showed ${JSON.stringify(context)}`
      );
      expect(await page.run(closeDialog), 'no × on the context');
      const backToCard = await page.run(dialogLinesUntil, '^1 of 2$', 3000);
      expect(
        backToCard.includes('Word from definition') && backToCard.includes('Next review'),
        `closing the context showed ${JSON.stringify(backToCard)}`
      );
      // Turned with a very long front, the front scrolls on its own and the word on the back is shown whole.
      const layout = await page.run(longSideLayout, 'front');
      expect(
        layout.longScrolls && layout.shortWhole && layout.contextInView,
        `a long Word from definition card was laid out ${JSON.stringify(layout)}`
      );
      expect(await page.run(closeDialog), 'no × on the review');
      await page.run(setRecallSettings, []);

      // The editor's Cards: every kind the word can make, all checked. Definition alone, saved, is what it opens with.
      expect(await page.run(openRow, 'weathered'), 'no weathered row to open');
      await page.run(dialogLinesUntil, '^Edit$', 3000);
      expect(await page.run(pressInDialog, 'Edit'), 'no Edit in the entry view');
      await page.run(dialogLinesUntil, '^Cards$', 3000);
      const cards = await page.run(editorCards, ['Fill in the blank', 'Word from definition']);
      expect(
        JSON.stringify(cards) === JSON.stringify(['✓ Definition', '✓ Fill in the blank', '✓ Word from definition']),
        `the editor's Cards were ${JSON.stringify(cards)}`
      );
      expect(await page.run(pressInDialog, 'Save'), 'no Save in the editor');
      await sleep(300);
      expect(await page.run(openRow, 'weathered'), 'no weathered row to open again');
      await page.run(dialogLinesUntil, '^Edit$', 3000);
      await page.run(pressInDialog, 'Edit');
      await page.run(dialogLinesUntil, '^Cards$', 3000);
      const kept2 = await page.run(editorCards);
      expect(
        JSON.stringify(kept2) === JSON.stringify(['✓ Definition', 'Fill in the blank', 'Word from definition']),
        `after Save the editor's Cards were ${JSON.stringify(kept2)}`
      );

      await dismissDialogs(page);
      // The tests after this one seed their own entries and expect none of these.
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      await page.run(forgetChosen, BOOK);
    },
  },
  {
    name: 'the recall list tab and the entry view say how many times an entry appears, once the book has been searched for it',
    run: async ({ page }) => {
      await page.run(
        seed,
        'fixtures/!orbis-data',
        'fixtures/!orbis-data/annotation-workhorse.epub.recall.e2eother.json',
        anotherDevicesEntry()
      );
      await page.run(openBook, BOOK, 20000);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');

      // A view opened before the search ends says it is searching, then shows the count without being reopened.
      // The search waits a few seconds after the book opens, then reads one section at a time while the page is idle.
      await page.run(navigatorTabLines, 'recall', 'Marrowgate', 5000);
      expect(await page.run(openRow, 'Marrowgate'), 'no Marrowgate row to open');
      const early = await page.run(popupShown, 3000);
      expect(
        early?.lines[0] === 'Recall entry' && early.lines.includes('Searching the book…'),
        `the entry view first showed ${JSON.stringify(early)}`
      );
      const later = await page.run(dialogLinesUntil, '^Appears \\d+ times in this book$', 30000);
      const count = Number(/(\d+) times/.exec(later.find((l) => l.startsWith('Appears ')) ?? '')?.[1]);
      expect(count > 1, `the open entry view went on to show ${JSON.stringify(later)}`);
      // Its ×, not Escape, which can close the Navigator behind it too.
      expect(await page.run(closeTopDialog), 'no × on the entry view');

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

      // A view opened after the search has the count and its buttons at once.
      expect(await page.run(openRow, 'Marrowgate'), 'no Marrowgate row to open');
      const view = await page.run(popupShown, 3000);
      expect(
        !!view?.lines.includes(`Appears ${count} times in this book`) &&
          view.buttons.includes('Find all') &&
          view.buttons.includes('Go to') &&
          view.buttons.includes('Edit (accent)'),
        `the entry view showed ${JSON.stringify(view)}`
      );

      // Edit opens the editor in its place, which has nothing that goes into the book. Save closes it, and the view
      // opened again shows what was saved.
      expect(await page.run(pressInDialog, 'Edit'), 'no Edit button');
      const editor = await page.run(popupShown, 3000);
      const open = await page.run(popupCount);
      expect(
        editor?.lines[0] === 'Edit recall entry' &&
          open === 1 &&
          !editor.buttons.includes('Find all') &&
          !editor.buttons.includes('Go to') &&
          editor.lines.includes('None added yet. Look the word up somewhere else in the book to add one.'),
        `Edit opened ${JSON.stringify(editor)}, with ${open} dialogs open`
      );
      // Its Sentences for Fill in the blank follows the vault setting, first of three, and says what the setting is.
      const followed = await page.run(blankFromField, null);
      expect(
        JSON.stringify(followed) ===
          JSON.stringify({
            value: 'follow',
            options: [
              'Follow the vault setting',
              'Only sentences you chose',
              'Any sentence up to the furthest you chose',
            ],
            hint: 'Vault setting: any sentence up to the furthest you chose.',
          }),
        `the editor's Sentences for Fill in the blank was ${JSON.stringify(followed)}`
      );
      await page.run(setBlankFrom, 'chosen');
      expect(await page.run(pressInDialog, 'Cancel'), 'no Cancel in the editor');
      await sleep(300);
      expect(await page.run(openRow, 'Marrowgate'), 'no Marrowgate row to open after Cancel');
      await page.run(dialogLinesUntil, '^Edit$', 3000);
      expect(await page.run(pressInDialog, 'Edit'), 'no Edit button after Cancel');
      await page.run(dialogLinesUntil, '^Edit recall entry$', 3000);
      const changed = await page.run(blankFromField, null);
      await page.run(setBlankFrom, 'furthest');
      expect(
        changed?.value === 'follow' && changed.hint === 'Vault setting: only sentences you chose.',
        `with the setting changed, the editor showed ${JSON.stringify(changed)}`
      );
      expect((await page.run(ownDefinition, 'town by the weir')) !== null, 'no own definition box');
      expect(await page.run(pressInDialog, 'Save'), 'no Save button');
      await sleep(300);
      expect(await page.run(openRow, 'Marrowgate'), 'no Marrowgate row to open again');
      const saved = await page.run(dialogLinesUntil, '^town by the weir$', 3000);
      expect(saved.includes('town by the weir'), `after Save, the entry view showed ${JSON.stringify(saved)}`);

      // Find all shows every place as the search's results, at the first.
      expect(await page.run(pressInDialog, 'Find all'), 'no Find all button');
      const shown = await page.run(searchCount, 3000);
      expect(shown === `1 / ${count}`, `the search bar counted ${JSON.stringify(shown)}, the tab said ${count}`);
      const kind = await page.run(searchKind);
      expect(kind === 'Where the recall entry appears', `the search bar's kind said ${JSON.stringify(kind)}`);
      expect(!(await page.run(popupShown, 300)), 'Find all left the entry view open');

      // Closing the book saves what this device found, without waiting for the pause it otherwise waits for.
      await dismissDialogs(page);
      await page.run(closeEveryTab);
      const found = await page.run(indexed, 'fixtures/!orbis-data', 'annotation-workhorse.epub', 5000);
      expect(found['w:marrowgate'] === count, `the index file held ${JSON.stringify(found)}, the tab said ${count}`);
    },
  },
  {
    name: "the editor lists the sentences added in the book's order, each chapter named once above its own, and a Multiple choice it cannot have yet",
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      await page.run(
        seed,
        folder,
        `${folder}/annotation-workhorse.epub.recall.e2esentences.json`,
        anotherDevicesSentences()
      );
      await page.run(openBook, BOOK, 20000);
      await dismissDialogs(page);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'lantern', 5000);
      expect(await page.run(openRow, 'lantern'), 'no lantern row to open');
      await page.run(dialogLinesUntil, '^Edit$', 3000);
      expect(await page.run(pressInDialog, 'Edit'), 'no Edit in the entry view');
      await page.run(dialogLinesUntil, '^Other sentences for Fill in the blank$', 3000);
      const listed = await page.run(() => {
        const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
        const rows = popups[popups.length - 1]?.querySelectorAll<HTMLElement>(
          '.orbis-recall-sentence-chapter, .orbis-recall-sentence-row .orbis-recall-sentence'
        );
        return Array.from(rows ?? []).map((r) =>
          r.classList.contains('orbis-recall-sentence-chapter') ? `# ${r.textContent}` : (r.textContent ?? '')
        );
      });
      const chapters = listed.filter((l) => l.startsWith('# '));
      expect(
        listed.length === 5 &&
          chapters.length === 2 &&
          chapters[0] !== chapters[1] &&
          chapters.every((c) => c.length > 2) &&
          listed[0] === chapters[0] &&
          listed[1] === 'First chapter, the earlier lantern.' &&
          listed[2] === 'First chapter, the later lantern.' &&
          listed[3] === chapters[1] &&
          listed[4] === 'Second chapter, the lantern again.',
        `the editor listed ${JSON.stringify(listed)}`
      );
      // The only word in the book, so Cards shows Multiple choice disabled, with how many more definitions it needs.
      const choice = await page.run(() => {
        const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
        const row = Array.from(popups[popups.length - 1]?.querySelectorAll('label.orbis-recall-sense') ?? []).find(
          (l) => (l.textContent ?? '').trim() === 'Multiple choice'
        );
        const input = row?.querySelector('input');
        const hintId = input?.getAttribute('aria-describedby') ?? '';
        return input
          ? {
              disabled: input.disabled,
              checked: input.checked,
              hint: (hintId ? document.getElementById(hintId)?.textContent : '') ?? '',
            }
          : null;
      });
      expect(
        choice?.disabled === true &&
          choice.checked === false &&
          choice.hint === 'Needs definition entries for 3 more words.',
        `Multiple choice in Cards was ${JSON.stringify(choice)}`
      );
      expect(await page.run(pressInDialog, 'Cancel'), 'no Cancel in the editor');
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
    },
  },
  {
    name: 'a long dictionary entry scrolls inside the entry view, leaving Go to in sight, and makes a review taller',
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      await page.run(seed, folder, `${folder}/annotation-workhorse.epub.recall.e2elong.json`, anotherDevicesLongWord());
      await page.run(openBook, BOOK, 20000);
      await dismissDialogs(page);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'lantern', 5000);
      expect(await page.run(openRow, 'lantern'), 'no lantern row to open');
      await page.run(popupShown, 3000);
      await sleep(200);
      // The definitions scroll on their own. Go to, below them, is inside what the view shows without scrolling it,
      // and so are Edit and Delete.
      const layout = await page.run(() => {
        const popup = [...document.querySelectorAll<HTMLElement>('.orbis-popup')].pop();
        const defs = popup?.querySelector<HTMLElement>('.orbis-recall-view-defs');
        const scroller = popup?.querySelector<HTMLElement>('.orbis-popup-scroll');
        const buttons = [...(popup?.querySelectorAll<HTMLButtonElement>('button') ?? [])];
        const goTo = buttons.find((b) => b.textContent === 'Go to');
        const edit = buttons.find((b) => b.textContent === 'Edit');
        if (!popup || !defs || !scroller || !goTo || !edit) return null;
        const seen = scroller.getBoundingClientRect();
        const box = popup.getBoundingClientRect();
        const at = goTo.getBoundingClientRect();
        return {
          defsScroll: defs.scrollHeight > defs.clientHeight + 20,
          goToSeen: scroller.scrollTop === 0 && at.top >= seen.top && at.bottom <= seen.bottom,
          editSeen: edit.getBoundingClientRect().bottom <= Math.min(box.bottom, window.innerHeight),
        };
      });
      expect(
        !!layout && layout.defsScroll && layout.goToSeen && layout.editSeen,
        `the entry view's layout was ${JSON.stringify(layout)}`
      );
      expect(await page.run(closeTopDialog), 'no × on the entry view');

      // A review grows with a long card. Its start page is the landscape card's height, and the turned card's long
      // definitions make it taller, up to the window less the insets, before they scroll.
      const reviewHeight = () => {
        const popup = document.querySelector<HTMLElement>('.orbis-recall-review-popup');
        const probe = document.querySelector<HTMLElement>('.orbis-pin-inset-probe');
        const inset = probe ? probe.getBoundingClientRect().height : window.innerHeight * 0.08;
        return {
          height: popup ? Math.round(popup.getBoundingClientRect().height) : 0,
          landscape: Math.round(Math.min(600, window.innerWidth * 0.6, window.innerHeight - 2 * inset)),
          most: Math.round(window.innerHeight - 2 * inset),
        };
      };
      await page.run(forgetChosen, BOOK);
      expect(await page.run(pressReview), 'no Review button to press');
      await page.run(dialogLinesUntil, '^All entries$', 5000);
      const start = await page.run(reviewHeight);
      expect(Math.abs(start.height - start.landscape) <= 2, `the start page's height was ${JSON.stringify(start)}`);
      await page.run(pressChoice, 'All entries');
      expect(await page.run(pressInDialog, 'Show answer'), 'no Show answer');
      await page.run(dialogLinesUntil, '^Next review$', 3000);
      const turned = await page.run(reviewHeight);
      expect(
        turned.height > turned.landscape + 20 && turned.height <= turned.most + 2,
        `the turned card's height was ${JSON.stringify(turned)}`
      );
      await dismissDialogs(page);
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
    },
  },
  {
    name: 'recall entries are shown in the book when the switch is on, and a tap on one opens it',
    run: async ({ page }) => {
      await page.run(
        seed,
        'fixtures/!orbis-data',
        'fixtures/!orbis-data/annotation-workhorse.epub.recall.e2eother.json',
        anotherDevicesEntry()
      );
      await page.run(
        seed,
        'fixtures/!orbis-data',
        'fixtures/!orbis-data/annotation-workhorse.epub.recall.e2epassage.json',
        anotherDevicesPassage()
      );
      await page.run(openBook, BOOK, 20000);
      await page.run(goToSectionWith, 'Nobody in Marrowgate');
      await sleep(800);

      // Off at first: nothing drawn.
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      const tab = await page.run(navigatorTabLines, 'recall', 'Show recall entries in the book', 5000);
      expect(tab[0] === 'Show recall entries in the book', `the recall list tab began ${JSON.stringify(tab)}`);
      const before = await page.run(recallDrawn, 1, 1500);
      expect(before.dots === 0 && before.bars === 0, `with the switch off, ${JSON.stringify(before)} were drawn`);
      // The setting, changed with the tab showing, is followed by the tab's checkbox, both ways.
      expect((await page.run(setRecallSwitch, true)) === true, "the tab's checkbox did not follow the setting on");
      expect((await page.run(setRecallSwitch, false)) === false, "the tab's checkbox did not follow the setting off");

      // On: the word is dotted everywhere it appears on the page, and the passage has its bar.
      await dismissDialogs(page);
      expect(await page.run(runCommand, 'orbis-reader:orbis-toggle-recall-entries'), 'no toggle command');
      const drawn = await page.run(recallDrawn, 2, 15000, 1);
      expect(drawn.dots >= 2 && drawn.bars >= 1, `with the switch on, ${JSON.stringify(drawn)} were drawn`);

      // At a margin of 0 the bar is still there, beside the book view in the page-arrow strip.
      const margins = await page.run(getDisplay, 'orbis-margins');
      await page.run(setDisplay, 'orbis-margins', '0');
      await sleep(1500);
      const atZero = await page.run(firstBar, 3000);
      await page.run(setDisplay, 'orbis-margins', margins ?? '3');
      await sleep(1000);
      expect(
        !!atZero && atZero.besideView > 0 && atZero.inLayer && atZero.height > 20,
        `at a margin of 0 the passage's bar was ${JSON.stringify(atZero)}`
      );

      // A click on a dotted word opens its entry's view.
      expect(await page.run(clickWord, 'Marrowgate'), 'Marrowgate is not on the page');
      const view = await page.run(popupShown, 3000);
      expect(
        view?.lines[0] === 'Recall entry' && view.lines.includes('Marrowgate'),
        `the click opened ${JSON.stringify(view)}`
      );
      expect(await page.run(closeTopDialog), 'no × on the entry view');

      // Inside the passage, the dotted word opens the word, and the rest of the passage opens the passage.
      await sleep(400);
      expect(await page.run(clickWord, 'Marrowgate', 'In '), 'the passage is not on the page');
      const inPassage = await page.run(popupShown, 3000);
      expect(
        !!inPassage?.lines.includes('Definition') && !inPassage.lines.includes('Passage'),
        `a click on the word in the passage opened ${JSON.stringify(inPassage)}`
      );
      expect(await page.run(closeTopDialog), 'no × on the entry view');
      await sleep(400);
      expect(await page.run(clickWord, 'Esker'), 'Esker is not on the page');
      const passage = await page.run(popupShown, 3000);
      expect(
        !!passage?.lines.includes('What did Esker paint?'),
        `a click elsewhere in the passage opened ${JSON.stringify(passage)}`
      );
      expect(await page.run(closeTopDialog), 'no × on the entry view');

      // Off again: nothing drawn, and a click on the word does nothing.
      await page.run(runCommand, 'orbis-reader:orbis-toggle-recall-entries');
      const after = await page.run(recallDrawn, 1, 1000);
      expect(after.dots === 0 && after.bars === 0, `with the switch off again, ${JSON.stringify(after)} were drawn`);
      expect(await page.run(clickWord, 'Marrowgate'), 'Marrowgate is not on the page');
      expect(!(await page.run(popupShown, 800)), 'with the switch off, a click on the word opened a dialog');
    },
  },
  {
    name: 'the Recall button on a mark or a note opens the entries in it, and opens or adds its own',
    run: async ({ page }) => {
      await page.run(
        seed,
        'fixtures/!orbis-data',
        'fixtures/!orbis-data/annotation-workhorse.epub.recall.e2eother.json',
        anotherDevicesEntry()
      );
      await page.run(
        seed,
        'fixtures/!orbis-data',
        'fixtures/!orbis-data/annotation-workhorse.epub.recall.e2epassage.json',
        anotherDevicesPassage()
      );
      await page.run(openBook, BOOK, 20000);
      await page.run(goToSectionWith, 'Nobody in Marrowgate');
      await sleep(800);

      // A mark on the passage: its button is tinted, and its menu lists the word in it, then the passage itself.
      expect(await page.run(markAndOpen, 'In Marrowgate the kitchen', false), 'the passage is not on the page');
      await sleep(300);
      const onMark = await page.run(recallButton, true);
      expect(!!onMark?.tinted, `the marks bar's Recall button was ${JSON.stringify(onMark)}`);
      const menu = await page.run(popupShown, 3000);
      expect(
        menu?.lines[0] === 'Recall' && menu.lines.includes('Marrowgate') && menu.lines.at(-1) === 'Open this passage',
        `the Recall menu showed ${JSON.stringify(menu)}`
      );
      expect(await page.run(pressMenuRow, 'Marrowgate'), 'no Marrowgate in the menu');
      const word = await page.run(popupShown, 3000);
      expect(
        word?.lines[0] === 'Recall entry' && word.lines.includes('Definition'),
        `the menu's Marrowgate opened ${JSON.stringify(word)}`
      );
      expect(await page.run(closeTopDialog), 'no × on the entry view');

      // A note on a paragraph that is not an entry but has the word in it: the menu offers to add the paragraph, which
      // opens the editor for its question. Note View stays under it.
      expect(await page.run(markAndOpen, 'Nobody in Marrowgate', true), 'the first paragraph is not on the page');
      await sleep(300);
      const onNote = await page.run(recallButton, true);
      expect(!!onNote?.tinted, `Note View's Recall button was ${JSON.stringify(onNote)}`);
      const noteMenu = await page.run(popupShown, 3000);
      expect(
        !!noteMenu?.lines.includes('Marrowgate') && noteMenu.lines.at(-1) === 'Add this passage',
        `the Recall menu in Note View showed ${JSON.stringify(noteMenu)}`
      );
      expect(await page.run(pressMenuRow, 'Add this passage'), 'no Add this passage in the menu');
      const editor = await page.run(dialogLinesUntil, '^Edit recall entry$', 5000);
      expect(editor[0] === 'Edit recall entry', `Add this passage opened ${JSON.stringify(editor)}`);
      // The note is shown, to copy from, above the question.
      const fromNote = editor.indexOf('From your note');
      expect(
        fromNote > 0 && editor[fromNote + 1] === 'A note' && fromNote < editor.indexOf('Question'),
        `the editor from Note View showed ${JSON.stringify(editor)}`
      );
      expect(await page.run(pressInDialog, 'Cancel'), 'no Cancel in the editor');
      await sleep(300);
      const under = await page.run(popupShown, 1000);
      expect(under?.lines[0] === 'Note', `after Cancel, the dialog on top was ${JSON.stringify(under)}`);

      // Its own entry now: the button opens straight to the menu again, which offers to open it.
      expect(await page.run(recallButton, true), 'no Recall button in Note View');
      const again = await page.run(popupShown, 3000);
      expect(again?.lines.at(-1) === 'Open this passage', `the menu then showed ${JSON.stringify(again)}`);

      // Opened, then Edit: the editor shows the note again. A word picked from the menu is not the note's, so its
      // editor does not.
      for (const [row, shows] of [
        ['Open this passage', true],
        ['Marrowgate', false],
      ] as const) {
        if (row !== 'Open this passage') {
          expect(await page.run(recallButton, true), 'no Recall button in Note View');
          await page.run(popupShown, 3000);
        }
        expect(await page.run(pressMenuRow, row), `no ${row} in the menu`);
        const view = await page.run(popupShown, 3000);
        expect(view?.lines[0] === 'Recall entry', `${row} opened ${JSON.stringify(view)}`);
        expect(await page.run(pressInDialog, 'Edit'), `no Edit in the view from ${row}`);
        const edit = await page.run(dialogLinesUntil, '^Edit recall entry$', 5000);
        expect(
          edit[0] === 'Edit recall entry' && edit.includes('From your note') === shows,
          `the editor from ${row} showed ${JSON.stringify(edit)}`
        );
        expect(await page.run(pressInDialog, 'Cancel'), 'no Cancel in the editor');
        await sleep(300);
      }
      await dismissDialogs(page);

      // From the Recall list tab, with no note open, the passage's editor shows its note all the same.
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await sleep(500);
      expect(await page.run(openRow, 'Nobody in Marrowgate'), 'no row for the passage in the Recall list tab');
      await page.run(popupShown, 3000);
      expect(await page.run(pressInDialog, 'Edit'), 'no Edit in the view from the Recall list tab');
      const fromTab = await page.run(dialogLinesUntil, '^Edit recall entry$', 5000);
      expect(
        fromTab.includes('From your note') && fromTab.includes('A note'),
        `the editor from the Recall list tab showed ${JSON.stringify(fromTab)}`
      );
      await dismissDialogs(page);
    },
  },
  {
    name: 'selecting an entry somewhere else offers its sentence to Fill in the blank, and the editor lists it',
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      // The name with the reader's own definition, so it has cards, and Fill in the blank among them.
      const file = JSON.parse(anotherDevicesEntry()) as { records: { item: Record<string, unknown> }[] };
      file.records[0].item.notes = 'The town by the river';
      await page.run(seed, folder, `${folder}/annotation-workhorse.epub.recall.e2eother.json`, JSON.stringify(file));
      await page.run(openBook, BOOK, 20000);
      await page.run(goToSectionWith, 'Nobody in Marrowgate');
      await sleep(800);

      // The name in the next paragraph, not where it was saved: the entry view offers that sentence.
      expect(
        await page.run(selectWord, 'In Marrowgate the kitchen', 'Marrowgate'),
        'the second paragraph is not on the page'
      );
      await sleep(300);
      await page.run(runCommand, 'orbis-reader:orbis-add-selection-to-recall-list');
      const view = await page.run(dialogLinesUntil, '^This sentence$', 5000);
      expect(
        view[0] === 'Recall entry' &&
          view.includes('This sentence') &&
          view.some((l) => l.startsWith('In Marrowgate the kitchen garden was narrow')),
        `the entry view showed ${JSON.stringify(view)}`
      );
      // Add, under This sentence, which a screen reader names for what it adds.
      const named = await page.run(
        () =>
          [...([...document.querySelectorAll('.orbis-popup')].pop()?.querySelectorAll('button') ?? [])]
            .find((b) => b.textContent === 'Add')
            ?.getAttribute('aria-label') ?? ''
      );
      expect(named === 'Add this sentence', `the Add button was named ${JSON.stringify(named)}`);
      expect(await page.run(pressInDialog, 'Add'), 'no Add under This sentence in the entry view');
      const added = await page.run(dialogLinesUntil, '^Added$', 3000);
      const accent = await page.run(
        () => [...document.querySelectorAll('.orbis-popup .orbis-recall-added')].pop()?.textContent ?? ''
      );
      expect(
        added.includes('Added') && accent === 'Added' && !added.includes('Add'),
        `after adding, the view showed ${JSON.stringify({ added, accent })}`
      );
      const saved = await page.run(savedEntries, `${folder}/annotation-workhorse.epub.recall.json`, 'sentences', 5000);
      const sentences = saved.find((e) => e.id === 'e2e-marrowgate')?.sentences as { words: string }[] | undefined;
      expect(sentences?.length === 1 && sentences[0].words === 'Marrowgate', `saved ${JSON.stringify(sentences)}`);

      // Edit lists it under Saved from, with × to take it off.
      expect(await page.run(pressInDialog, 'Edit'), 'no Edit in the entry view');
      const editor = await page.run(dialogLinesUntil, '^Other sentences for Fill in the blank$', 3000);
      const at = editor.indexOf('Other sentences for Fill in the blank');
      expect(
        at > 0 &&
          editor.indexOf('Saved from') >= 0 &&
          editor.indexOf('Saved from') < at &&
          editor.indexOf('Cards') < at &&
          editor[at + 1] === 'A HOME BY THE WEIR' &&
          editor[at + 2].startsWith('In Marrowgate the kitchen garden was narrow'),
        `the editor showed ${JSON.stringify(editor)}`
      );

      // Then Sentences for Fill in the blank, following the vault setting. A choice of its own is saved with the entry.
      const before = await page.run(blankFromField, null);
      expect(before?.value === 'follow', `Sentences for Fill in the blank was ${JSON.stringify(before)}`);
      const after = await page.run(blankFromField, 'chosen');
      expect(after?.value === 'chosen', `Sentences for Fill in the blank was ${JSON.stringify(after)} after choosing`);
      expect(await page.run(pressInDialog, 'Save'), 'no Save in the editor');
      const own = await page.run(savedEntries, `${folder}/annotation-workhorse.epub.recall.json`, 'blankFrom', 5000);
      const choice = own.find((e) => e.id === 'e2e-marrowgate')?.blankFrom;
      expect(choice === 'chosen', `the entry saved blankFrom as ${JSON.stringify(choice)}`);
      await dismissDialogs(page);
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
    },
  },
  {
    name: "a passage's words hidden in the editor make a Hidden words card, taking turns with its question",
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      await openSeeded(page, { word: false });
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'In Marrowgate', 5000);

      // Words to hide: a tap hides a word, and two side by side.
      expect(await page.run(openRow, 'In Marrowgate'), 'no row for the passage');
      await page.run(dialogLinesUntil, '^Edit$', 3000);
      expect(await page.run(pressInDialog, 'Edit'), 'no Edit in the entry view');
      await page.run(dialogLinesUntil, '^Words to hide$', 3000);
      await page.run(pressHideWord, 'bell');
      const hidden = await page.run(pressHideWord, 'tower');
      expect(JSON.stringify(hidden) === JSON.stringify(['bell', 'tower']), `hidden were ${JSON.stringify(hidden)}`);
      expect(await page.run(pressInDialog, 'Save'), 'no Save in the editor');
      await sleep(500);

      // Its question first, then, in the next review, the passage with the words as one gap.
      await page.run(forgetChosen, BOOK);
      expect(await page.run(pressReview), 'no Review button to press');
      await page.run(dialogLinesUntil, '^All entries$', 5000);
      await page.run(pressChoice, 'All entries');
      const first = await page.run(dialogLinesUntil, '^1 of 1$', 3000);
      expect(first.includes('Passage recall'), `the first card showed ${JSON.stringify(first)}`);
      await page.run(keyInDialog, ' ');
      await page.run(dialogLinesUntil, '^Next review$', 3000);
      await page.run(keyInDialog, '3');
      await page.run(dialogLinesUntil, '^Review finished$', 3000);
      await page.run(pressChoice, 'All entries');
      const front = await page.run(dialogLinesUntil, '^Hidden words$', 3000);
      const text = front.find((l) => l.startsWith('In Marrowgate')) ?? '';
      expect(
        text.includes('Esker painted the ______ and thought') && !text.includes('bell'),
        `the Hidden words card showed ${JSON.stringify(front)}`
      );
      await page.run(keyInDialog, ' ');
      const back = await page.run(dialogLinesUntil, '^Next review$', 3000);
      expect(
        back.some((l) => l.includes('Esker painted the bell tower and thought')),
        `the turned card showed ${JSON.stringify(back)}`
      );
      await dismissDialogs(page);
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
    },
  },
  {
    name: 'a Choice card shows four meanings from the book, picked by key, then marked and answered',
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      const words: [string, string][] = [
        ['weir', 'a low dam built across a river'],
        ['kiln', 'an oven for firing pottery'],
        ['loom', 'a frame for weaving cloth'],
        ['quay', 'a landing place beside water'],
      ];
      await page.run(
        seed,
        folder,
        `${folder}/annotation-workhorse.epub.recall.e2echoice.json`,
        deviceWords('e2echoice', words)
      );
      await page.run(openBook, BOOK, 20000);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'weir', 5000);
      await page.run(forgetChosen, BOOK);
      expect(await page.run(pressReview), 'no Review button to press');
      await page.run(dialogLinesUntil, '^All entries$', 5000);
      await page.run(pinShuffle, true);
      await page.run(pressChoice, 'All entries');
      await page.run(pinShuffle, false);

      // Weir first, made first, which takes only Choice: the word, and the four meanings numbered by their keys.
      const front = await page.run(dialogLinesUntil, '^Multiple choice$', 3000);
      expect(front.includes('weir') && front.includes('1 of 4'), `the Choice card showed ${JSON.stringify(front)}`);
      const options = await page.run(choiceOptionLines);
      expect(
        options.length === 4 &&
          options.map((o) => o.slice(0, 2)).join('') === '1 2 3 4 ' &&
          words.every(([, sense]) => options.some((o) => o.endsWith(sense))),
        `the meanings were ${JSON.stringify(options)}`
      );
      // A wrong one picked by its key: marked, the right one marked, and Forgot focused.
      const wrong = options.findIndex((o) => !o.endsWith(words[0][1]));
      await page.run(keyInDialog, String(wrong + 1));
      const back = await page.run(dialogLinesUntil, '^Next review$', 3000);
      expect(
        back.includes('Not that one. The correct meaning is marked.'),
        `the turned card showed ${JSON.stringify(back)}`
      );
      // Said above the meanings, in sight without scrolling past them.
      const saidFirst = await page.run(
        () =>
          document
            .querySelector('.orbis-popup .orbis-recall-choice-said')
            ?.nextElementSibling?.classList.contains('orbis-recall-options') === true
      );
      expect(saidFirst, 'Not that one was not just above the meanings');
      const marked = await page.run(() =>
        Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup .orbis-recall-option')).map((b) =>
          b.classList.contains('is-right') ? 'right' : b.classList.contains('is-wrong') ? 'wrong' : ''
        )
      );
      expect(
        marked.filter((m) => m === 'right').length === 1 && marked[wrong] === 'wrong',
        `the meanings were marked ${JSON.stringify(marked)}`
      );
      // Forgot in the accent, as the answer to give, where Got it is after a right pick.
      const accent = await page.run(() =>
        Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup .orbis-recall-answer.mod-cta')).map(
          (b) => b.textContent ?? ''
        )
      );
      expect(
        JSON.stringify(accent) === JSON.stringify(['Forgot']),
        `the accent answers were ${JSON.stringify(accent)}`
      );
      await page.run(keyInDialog, '1');
      const saved = await page.run(savedReviews, `${folder}/annotation-workhorse.epub.recall.json`, 1, 100);
      expect(saved.length === 0, 'saved before the review ended');
      await page.run(dialogLinesUntil, '^2 of 4$', 3000);
      await dismissDialogs(page);
      const kept = await page.run(savedReviews, `${folder}/annotation-workhorse.epub.recall.json`, 1, 5000);
      expect(
        JSON.stringify(kept) === JSON.stringify([{ card: 'choice', result: 'again' }]),
        `the saved reviews were ${JSON.stringify(kept)}`
      );
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
    },
  },
  {
    name: 'an entry made from scratch, a question and answer or a word, is made at the page and reviewed',
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      await page.run(openBook, BOOK, 20000);
      await page.run(goToSectionWith, 'Nobody in Marrowgate');
      await sleep(800);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'New entry', 5000);

      // New entry, from the empty tab: a question and answer.
      expect(await page.run(pressNewEntry), 'no New entry in the empty tab');
      await page.run(dialogLinesUntil, '^New recall entry$', 3000);
      expect(
        await page.run(fillNewEntry, 'Question and answer', 'Who left the lantern?', 'Una, by the gate'),
        'no question and answer fields'
      );
      expect(await page.run(pressInDialog, 'Save'), 'no Save in the new-entry editor');
      const tab = await page.run(navigatorTabLines, 'recall', 'Questions and answers', 5000);
      const at = tab.indexOf('Questions and answers');
      expect(
        at > 0 && tab.includes('Who left the lantern?') && tab.includes('Una, by the gate'),
        `the tab showed ${JSON.stringify(tab)}`
      );

      // The command: a word with the reader's own definition, as this vault has no dictionaries.
      await page.run(runCommand, 'orbis-reader:orbis-new-recall-entry');
      await page.run(dialogLinesUntil, '^New recall entry$', 3000);
      expect(await page.run(fillNewEntry, 'Word or phrase', 'Weir', 'A low dam across a river'), 'no word fields');
      expect(await page.run(pressInDialog, 'Save'), 'no Save for the word');
      const words = await page.run(navigatorTabLines, 'recall', 'Weir', 5000);
      expect(words.includes('A low dam across a river'), `the tab then showed ${JSON.stringify(words)}`);

      // The word again: not made twice, its entry opens, made at the page.
      await page.run(runCommand, 'orbis-reader:orbis-new-recall-entry');
      await page.run(dialogLinesUntil, '^New recall entry$', 3000);
      await page.run(fillNewEntry, 'Word or phrase', 'weir', 'again');
      await page.run(pressInDialog, 'Save');
      const view = await page.run(dialogLinesUntil, '^Made at$', 3000);
      expect(view[0] === 'Recall entry' && view.includes('Weir'), `the second Weir opened ${JSON.stringify(view)}`);
      await dismissDialogs(page);

      // Reviewed: the question, then the answer. Made first, so first with the shuffle pinned.
      await page.run(forgetChosen, BOOK);
      expect(await page.run(pressReview), 'no Review button');
      await page.run(dialogLinesUntil, '^All entries$', 5000);
      await page.run(pinShuffle, true);
      await page.run(pressChoice, 'All entries');
      await page.run(pinShuffle, false);
      const front = await page.run(dialogLinesUntil, '^Question and answer$', 3000);
      expect(
        front.includes('Who left the lantern?') && !front.includes('Una, by the gate'),
        `the card showed ${JSON.stringify(front)}`
      );
      await page.run(keyInDialog, ' ');
      const back = await page.run(dialogLinesUntil, '^Una, by the gate$', 3000);
      expect(back.includes('Next review'), `the turned card showed ${JSON.stringify(back)}`);
      await dismissDialogs(page);
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
    },
  },
  {
    name: 'a saved set is made in Select entries, listed on the start page, reviewed, edited and deleted',
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      const combined = `${folder}/annotation-workhorse.epub.recall.json`;
      await openSeeded(page);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'due for review', 5000);
      await page.run(forgetChosen, BOOK);

      // Select entries, both checked, Save as set: an empty name is refused, then the set is saved and listed.
      expect(await page.run(pressReview), 'no Review button to press');
      const empty = await page.run(dialogLinesUntil, '^Saved sets$', 5000);
      expect((await page.run(startSets)).length === 0, 'the start page listed a set before any was saved');
      expect(
        empty.includes('To save a set, check its entries in Select entries and then select Save as set.'),
        `with no sets the start page showed ${JSON.stringify(empty)}`
      );
      await page.run(pressChoice, 'Select entries');
      await page.run(dialogLinesUntil, '^Entries · \\d+ of \\d+$', 3000);
      expect(await page.run(pressInDialog, 'Select all'), 'no Select all');
      expect(await page.run(pressInDialog, 'Save as set'), 'no Save as set in Select entries');
      await page.run(dialogLinesUntil, '^Name$', 3000);
      expect(await page.run(pressInDialog, 'Save'), 'no Save in the set editor');
      const refused = await page.run(dialogLinesUntil, 'Give the set a name', 3000);
      expect(refused.includes('Give the set a name'), `an empty name showed ${JSON.stringify(refused)}`);
      const editorStart = await page.run(() =>
        Array.from(document.querySelectorAll('.orbis-popup button')).some((b) => b.textContent === 'Start')
      );
      expect(!editorStart, 'the set editor had a Start button');
      expect(await page.run(setName, 'Lantern words'), 'no Name field');
      expect(await page.run(pressInDialog, 'Save'), 'no Save after naming');
      await page.run(dialogLinesUntil, '^Lantern words$', 3000);
      const ringed = await page.run(
        () =>
          document.querySelector('.orbis-popup .orbis-recall-choice.is-selected .orbis-recall-choice-name')
            ?.textContent ?? ''
      );
      expect(ringed === 'Lantern words', `after Save, ${ringed} was selected rather than the set`);
      const listed = await page.run(startSets);
      expect(
        JSON.stringify(listed) === JSON.stringify(['Lantern words · 2 entries']),
        `the start page listed ${JSON.stringify(listed)}`
      );
      const saved = await page.run(savedSets, combined, 1, 5000);
      expect(
        saved.length === 1 && saved[0].name === 'Lantern words' && saved[0].entryIds.length === 2,
        `the saved sets were ${JSON.stringify(saved)}`
      );

      // Pressing the set reviews its two entries.
      await page.run(pressChoice, 'Lantern words');
      const reviewing = await page.run(dialogLinesUntil, '^1 of 2$', 3000);
      expect(reviewing.includes('1 of 2'), `the set's review showed ${JSON.stringify(reviewing)}`);
      expect(await page.run(pressInDialog, 'End review'), 'no End review');
      await page.run(dialogLinesUntil, '^Lantern words$', 3000);

      // Edit: its entries checked and its name filled in. One unchecked and renamed, then saved.
      await page.run(startSets, 'Lantern words');
      await page.run(dialogLinesUntil, '^Name$', 3000);
      const editing = await page.run(chooseRows, 'weathered');
      expect(
        editing.filter((l) => l.startsWith('✓ ')).length === 2,
        `Edit opened with the rows ${JSON.stringify(editing)}`
      );
      expect(await page.run(setName, 'The passage'), 'no Name field when editing');
      expect(await page.run(pressInDialog, 'Save'), 'no Save when editing');
      await page.run(dialogLinesUntil, '^The passage$', 3000);
      const renamed = await page.run(startSets);
      expect(
        JSON.stringify(renamed) === JSON.stringify(['The passage · 1 entry']),
        `after editing the start page listed ${JSON.stringify(renamed)}`
      );

      // A second set, made after it, is listed before it, by name.
      await page.run(pressChoice, 'Select entries');
      await page.run(dialogLinesUntil, '^Entries · \\d+ of \\d+$', 3000);
      expect(await page.run(pressInDialog, 'Select all'), 'no Select all for the second set');
      expect(await page.run(pressInDialog, 'Save as set'), 'no Save as set for the second set');
      await page.run(dialogLinesUntil, '^Name$', 3000);
      expect(await page.run(setName, 'A second set'), 'no Name field for the second set');
      expect(await page.run(pressInDialog, 'Save'), 'no Save for the second set');
      await page.run(dialogLinesUntil, '^A second set$', 3000);
      const both = await page.run(startSets);
      expect(
        JSON.stringify(both) === JSON.stringify(['A second set · 2 entries', 'The passage · 1 entry']),
        `with two sets the start page listed ${JSON.stringify(both)}`
      );
      const selected = () =>
        document.querySelector('.orbis-popup .orbis-recall-choice.is-selected .orbis-recall-choice-name')
          ?.textContent ?? '';
      // Saved, it is selected, and the arrows go up through Select entries to the first choice.
      expect((await page.run(selected)) === 'A second set', `after Save, ${await page.run(selected)} was selected`);
      for (const want of ['Select entries', 'All entries', 'Due today']) {
        await page.run(keyInDialog, 'ArrowUp');
        expect((await page.run(selected)) === want, `the arrows selected ${await page.run(selected)}, not ${want}`);
      }

      // Its trash asks first, then deletes it.
      await page.run(startSets, 'A second set', 'Delete');
      await sleep(300);
      expect(await page.run(pressInConfirm, 'Delete'), 'the trash did not ask first');
      await page.run(dialogLinesUntil, '^The passage$', 3000);
      await sleep(300);
      const one = await page.run(startSets);
      expect(
        JSON.stringify(one) === JSON.stringify(['The passage · 1 entry']),
        `after the trash the start page listed ${JSON.stringify(one)}`
      );

      // The set editor has no Delete: a set is deleted from its trash. The entries are kept.
      await page.run(startSets, 'The passage');
      await page.run(dialogLinesUntil, '^Name$', 3000);
      const editorDelete = await page.run(() =>
        Array.from(document.querySelectorAll('.orbis-popup button')).some((b) => b.textContent === 'Delete')
      );
      expect(!editorDelete, 'the set editor had a Delete button');
      expect(await page.run(pressInDialog, 'Back'), 'no Back in the set editor');
      await page.run(dialogLinesUntil, '^The passage$', 3000);
      await page.run(startSets, 'The passage', 'Delete');
      await sleep(300);
      expect(await page.run(pressInConfirm, 'Delete'), 'the trash did not ask first for the last set');
      await page.run(dialogLinesUntil, '^To save a set', 3000);
      const gone = await page.run(startSets);
      expect(gone.length === 0, `after Delete the start page listed ${JSON.stringify(gone)}`);
      expect((await page.run(savedSets, combined, 0, 5000)).length === 0, 'the set was still saved after Delete');
      const all = await page.run(pressChoice, 'All entries');
      expect(all === '2 entries', `after Delete, All entries said ${JSON.stringify(all)}`);
      await dismissDialogs(page);
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
    },
  },
  {
    name: 'Select entries cuts a long passage and opens an entry, without Go to, keeping what is checked after an edit or a delete',
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      await openSeeded(page);
      // The welcome and the prompts a book open raises, which would take the keyboard this test follows.
      await dismissDialogs(page);
      await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
      await page.run(navigatorTabLines, 'recall', 'due for review', 5000);
      await page.run(forgetChosen, BOOK);
      expect(await page.run(pressReview), 'no Review button to press');
      await page.run(dialogLinesUntil, '^All entries$', 5000);
      await page.run(pressChoice, 'Select entries');
      await page.run(dialogLinesUntil, '^Entries · \\d+ of \\d+$', 3000);

      // The passage is cut at 100 characters, as the Recall list tab cuts it.
      const rows = await page.run(chooseRows, 'weathered');
      const passage = rows.find((r) => r.startsWith('In Marrowgate'))?.split(' · ')[0] ?? '';
      expect(passage.length === 101 && passage.endsWith('…'), `the passage row read ${JSON.stringify(passage)}`);
      // Its question under it, as the tab's row has it.
      const question = await page.run(
        () => document.querySelector('.orbis-popup .orbis-recall-choose-detail')?.textContent ?? ''
      );
      expect(question === 'What did Esker paint?', `under the passage was ${JSON.stringify(question)}`);

      // Its ⓘ opens the entry view over the list, with Edit and Delete and nothing that goes into the book.
      expect(await page.run(openFromList, 'weathered'), 'no ⓘ beside weathered');
      const view = await page.run(popupShown, 3000);
      expect(
        (await page.run(popupCount)) === 2 &&
          view?.buttons.includes('Edit (accent)') === true &&
          !view.buttons.includes('Go to') &&
          !view.buttons.includes('Find all'),
        `the ⓘ opened ${JSON.stringify(view)}`
      );

      // An edit saved: the list is drawn again with the word still checked, and the keyboard on its ⓘ.
      expect(await page.run(pressInDialog, 'Edit'), 'no Edit in the entry view');
      await page.run(dialogLinesUntil, '^Edit recall entry$', 3000);
      expect((await page.run(ownDefinition, 'worn by wind and rain')) !== null, 'no own definition box');
      expect(await page.run(pressInDialog, 'Save'), 'no Save in the editor');
      await sleep(500);
      const after = await page.run(chooseRows);
      expect(
        (await page.run(popupCount)) === 1 && after.some((r) => r.startsWith('✓ weathered')),
        `after the edit the list showed ${JSON.stringify(after)}`
      );
      const focused = await page.run(() => (document.activeElement as HTMLElement | null)?.dataset.orbisFocus ?? '');
      expect(focused === 'recall-entry:e2e-weathered', `after the edit the keyboard was on ${JSON.stringify(focused)}`);
      const saved = await page.run(savedEntries, `${folder}/annotation-workhorse.epub.recall.json`, 'notes', 5000);
      expect(
        saved.some((e) => e.notes === 'worn by wind and rain'),
        `the saved entries were ${JSON.stringify(saved)}`
      );

      // A set of both, then its pencil. An entry deleted from its view leaves the list and the set, and the list keeps
      // the name typed and what is checked.
      const combined = `${folder}/annotation-workhorse.epub.recall.json`;
      expect(await page.run(pressInDialog, 'Select all'), 'no Select all');
      expect(await page.run(pressInDialog, 'Save as set'), 'no Save as set');
      await page.run(dialogLinesUntil, '^Name$', 3000);
      expect(await page.run(setName, 'Both'), 'no Name field');
      expect(await page.run(pressInDialog, 'Save'), 'no Save for the set');
      await page.run(dialogLinesUntil, '^Both$', 3000);
      await page.run(startSets, 'Both');
      await page.run(dialogLinesUntil, '^Name$', 3000);
      expect(await page.run(setName, 'Both, renamed'), 'no Name field in the set editor');
      expect(await page.run(openFromList, 'weathered'), 'no ⓘ beside weathered in the set editor');
      await page.run(popupShown, 3000);
      expect(await page.run(pressInDialog, 'Delete'), 'no Delete in the entry view');
      await sleep(300);
      expect(await page.run(pressInConfirm, 'Delete'), 'Delete in the entry view did not ask first');
      await sleep(500);
      const left = await page.run(chooseRows);
      const typed = await page.run(
        () => document.querySelector<HTMLInputElement>('.orbis-popup .orbis-recall-set-name input')?.value ?? ''
      );
      expect(
        (await page.run(popupCount)) === 1 &&
          left.length === 1 &&
          left[0].startsWith('✓ In Marrowgate') &&
          typed === 'Both, renamed',
        `after the delete the set editor showed ${JSON.stringify({ left, typed })}`
      );
      expect(await page.run(pressInDialog, 'Save'), 'no Save after the delete');
      await page.run(dialogLinesUntil, '^Both, renamed$', 3000);
      const listed = await page.run(startSets);
      expect(
        JSON.stringify(listed) === JSON.stringify(['Both, renamed · 1 entry']),
        `after the delete the start page listed ${JSON.stringify(listed)}`
      );
      let sets: { name: string; entryIds: string[] }[] = [];
      for (let i = 0; i < 25 && sets[0]?.name !== 'Both, renamed'; i++) {
        sets = await page.run(savedSets, combined, 1, 1000);
        if (sets[0]?.name !== 'Both, renamed') await sleep(200);
      }
      expect(
        JSON.stringify(sets) === JSON.stringify([{ name: 'Both, renamed', entryIds: ['e2e-passage'] }]),
        `after the delete the saved sets were ${JSON.stringify(sets)}`
      );
      await dismissDialogs(page);
      await page.run(closeEveryTab);
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
    },
  },
  {
    name: 'the reading data lists the recall entries in book order, with their status, and follows a change',
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      // Weir takes only Multiple choice, which three words cannot make, so it has no card and no status.
      await page.run(
        seed,
        folder,
        `${folder}/annotation-workhorse.epub.recall.e2edata.json`,
        deviceWords('e2edata', [
          ['weir', 'a low dam built across a river'],
          ['kiln', 'an oven for firing pottery'],
          ['loom', 'a frame for weaving cloth'],
        ])
      );
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(
          await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book'),
          'Show reading data was not offered'
        );
        const first = await page.run(readingDataRecall, 'Recall list 3', 10000);
        expect(first.title === 'Recall list 3', `the section read ${JSON.stringify(first)}`);
        expect(first.summary.includes('3 recall entries'), `the summary line read ${JSON.stringify(first.summary)}`);
        const words = first.rows.map((r) => r.find((l) => ['weir', 'kiln', 'loom'].includes(l)));
        expect(
          JSON.stringify(words) === JSON.stringify(['weir', 'kiln', 'loom']),
          `the rows were ${JSON.stringify(first.rows)}`
        );
        const kiln = first.rows[1] ?? [];
        expect(
          kiln.includes('noun · an oven for firing pottery') && kiln.includes('New'),
          `kiln's row read ${JSON.stringify(kiln)}`
        );
        expect(!(first.rows[0] ?? []).includes('New'), `weir's row read ${JSON.stringify(first.rows[0])}`);

        // Another device adds an entry: the section follows without the reading data being opened again.
        await page.run(
          seed,
          folder,
          `${folder}/annotation-workhorse.epub.recall.e2edata2.json`,
          deviceWords('e2edata2', [['quay', 'a landing place beside water']]).replace(/"cards":\["choice"\],/g, '')
        );
        const after = await page.run(readingDataRecall, 'Recall list 4', 10000);
        expect(
          after.title === 'Recall list 4',
          `after another device's entry the section read ${JSON.stringify(after)}`
        );
      } finally {
        await page.run(closeReadingData);
        await page.run(closeEveryTab);
        await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      }
    },
  },
  {
    name: 'Export recall list writes a note for Spaced Repetition, then adds only new entries, and all again once it is gone',
    run: async ({ page }) => {
      const folder = 'fixtures/!orbis-data';
      const note = 'fixtures/Annotation Workhorse recall list.md';
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      await page.run(removeVaultPath, note);
      // Weir takes only Multiple choice, which the plugin has no card for, so it is written as a one-way card. Adze makes
      // the four words Multiple choice needs.
      await page.run(
        seed,
        folder,
        `${folder}/annotation-workhorse.epub.recall.e2eexport.json`,
        deviceWords('e2eexport', [
          ['weir', 'a low dam built across a river'],
          ['kiln', 'an oven for firing pottery'],
          ['loom', 'a frame for weaving cloth'],
          ['adze', 'a tool for shaping wood'],
        ])
      );
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
        await page.run(navigatorTabLines, 'recall', 'loom', 5000);

        await page.run(runCommand, 'orbis-reader:orbis-export-recall-list');
        // All four, weir too, in one chapter, so no Chapters.
        const first = await page.run(dialogLinesUntil, '^4 entries$', 3000);
        expect(
          first.includes('Export recall list') &&
            first.includes('4 entries') &&
            !first.some((l) => l.startsWith('Chapters')) &&
            first.some((l) => l.includes(note)),
          `the dialog showed ${JSON.stringify(first)}`
        );
        expect(await page.run(pressInDialog, 'Export'), 'no Export button');
        expect(await page.run(popupGone, 3000), 'the export dialog stayed open');
        const written = (await page.run(vaultText, note)) ?? '';
        expect(
          written.startsWith('#flashcards/annotation-workhorse\n\nCards from the recall list of [[') &&
            written.includes('kiln\n?\n') &&
            written.includes('an oven for firing pottery\n— *WordNet 2025*\n?\nkiln') &&
            written.includes('loom\n?\n') &&
            written.includes('weir\n1. ') &&
            written.includes('\n?\na low dam built across a river\n') &&
            !written.includes('weir\n?\n'),
          `the note was ${JSON.stringify(written)}`
        );

        // Again: everything is in the note, so there is nothing to export.
        await page.run(runCommand, 'orbis-reader:orbis-export-recall-list');
        const again = await page.run(dialogLinesUntil, '^Every entry is already in the note$', 3000);
        expect(again.includes('Every entry is already in the note'), `the dialog showed ${JSON.stringify(again)}`);
        expect((await page.run(buttonDisabled, 'Export')) === true, 'Export was not disabled with nothing to add');
        expect(await page.run(closeDialog), 'no × on the export dialog');

        // A new entry arrives: only it is added, after what the note holds.
        await page.run(
          seed,
          folder,
          `${folder}/annotation-workhorse.epub.recall.e2eexport2.json`,
          deviceWords('e2eexport2', [
            ['quay', 'a landing place beside water'],
            ['quay2', 'unused'],
          ]).replace(/"cards":\["choice"\],/g, '')
        );
        await page.run(navigatorTabLines, 'recall', 'quay', 5000);
        await page.run(runCommand, 'orbis-reader:orbis-export-recall-list');
        const added = await page.run(dialogLinesUntil, 'added to the note$', 3000);
        expect(added.includes('2 new entries, added to the note'), `the dialog showed ${JSON.stringify(added)}`);
        expect(await page.run(pressInDialog, 'Export'), 'no Export button');
        expect(await page.run(popupGone, 3000), 'the export dialog stayed open');
        const more = (await page.run(vaultText, note)) ?? '';
        expect(
          more.startsWith(written.trimEnd()) && more.includes('quay\n?\n') && more.split('kiln\n?\n').length === 2,
          `the note was ${JSON.stringify(more)}`
        );

        // The note deleted: the next export writes every entry again, in a new note.
        await page.run(trashInVault, note);
        await sleep(300);
        await page.run(runCommand, 'orbis-reader:orbis-export-recall-list');
        const anew = await page.run(dialogLinesUntil, '^6 entries$', 3000);
        expect(anew.includes('6 entries'), `the dialog showed ${JSON.stringify(anew)}`);
        expect(await page.run(closeDialog), 'no × on the export dialog');
      } finally {
        await dismissDialogs(page);
        await page.run(removeVaultPath, note);
        await page.run(closeEveryTab);
        await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      }
    },
  },
  {
    name: 'card types turned back on elsewhere unlock the open Recall list settings page',
    run: async ({ page }) => {
      await page.run(setRecallSettings, []);
      try {
        expect(await page.run(openRecallSettings), 'no Recall list row on the Orbis settings tab');
        // Hidden words turned off on this page, which locks Passage recall as the group's last card type on.
        await page.run(setSettingLive, 'recallCards.hidden', false);
        await sleep(300);
        const locked = await page.run(settingsRow, 'Passage recall');
        expect(
          !!locked && locked.on && locked.locked && locked.desc === 'At least one card type stays on.',
          `with Hidden words off, Passage recall was ${JSON.stringify(locked)}`
        );
        // Hidden words back on, as another device would turn it: Passage recall unlocks without the page being opened
        // again, and says what it is.
        await page.run(recallCardsArrive, []);
        await sleep(300);
        const hidden = await page.run(settingsRow, 'Hidden words');
        const freed = await page.run(settingsRow, 'Passage recall');
        expect(!!hidden && hidden.on, `Hidden words was ${JSON.stringify(hidden)}`);
        expect(
          !!freed && freed.on && !freed.locked && freed.desc !== 'At least one card type stays on.',
          `with Hidden words back on, Passage recall was ${JSON.stringify(freed)}`
        );
      } finally {
        // Closed whether the test passed or not, so the next tests' dialogs open in the book's window, and every card
        // type back on, so the next tests' reviews have them all.
        await page.run(closeSettings);
        await page.run(setRecallSettings, []);
      }
      await dismissDialogs(page);
    },
  },
];

/** Is the Navigator's Recall list tab in its strip? Its own display, as the Navigator may be closed. */
function recallTabShown(): boolean {
  const tab = activeDocument.getElementById('orbis-panel-tab-recall');
  return !!tab && tab.style.display !== 'none';
}

/** With the recall list off, nothing of it shows, and its entries are still there once it is turned on. */
const recallOffTests: E2eTest[] = [
  {
    name: 'the recall list turned off shows nothing of itself, and turned on shows its entries again',
    async run({ page }) {
      const folder = 'fixtures/!orbis-data';
      await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      await page.run(
        seed,
        folder,
        `${folder}/annotation-workhorse.epub.recall.e2eoff.json`,
        deviceWords('e2eoff', [['kiln', 'an oven for firing pottery']]).replace(/"cards":\["choice"\],/g, '')
      );
      try {
        await page.run(openBook, BOOK, 20000);
        await dismissDialogs(page);
        expect(!(await page.run(recallTabShown)), 'the Recall list tab is in the Navigator while it is off');
        const offered = (await page.run(orbisCommands)).map((c) => c.id).filter((id) => id.includes('recall'));
        expect(offered.length === 0, `recall commands were offered while it is off: ${JSON.stringify(offered)}`);

        // Look up on a selection has no recall button.
        await page.run(goToSectionWith, 'MENDING THE NETS', 40);
        await page.run(runCommand, 'orbis-reader:orbis-select-sentence');
        await sleep(500);
        await page.run(runCommand, 'orbis-reader:orbis-look-up-selection');
        const lookup = await page.run(popupShown, 3000);
        expect(!!lookup, 'Look up opened no dialog');
        expect(
          !lookup?.buttons.some((b) => b.includes('ecall entry')),
          `Look up offered ${JSON.stringify(lookup?.buttons)}`
        );
        await dismissDialogs(page);

        // The reading data has no Recall list section.
        await page.run(runCommand, 'orbis-reader:orbis-show-reading-data-for-this-book');
        const data = await page.run(readingDataRecall, 'Recall list 1', 2000);
        expect(
          data.title === '' && !data.summary.includes('recall'),
          `the reading data showed ${JSON.stringify(data)}`
        );

        // Turned on: the tab, the commands and the entry are back, and the reading data follows.
        await page.run(setRecallEnabled, true);
        expect(await page.run(recallTabShown), 'the Recall list tab did not come back');
        const back = await page.run(readingDataRecall, 'Recall list 1', 5000);
        expect(back.title === 'Recall list 1', `once on, the reading data showed ${JSON.stringify(back)}`);
        // The book's commands are offered while the book is the active tab, as it is once the reading data is closed.
        await page.run(closeReadingData);
        await page.run(openBook, BOOK, 20000);
        const on = (await page.run(orbisCommands)).map((c) => c.id);
        expect(on.includes('orbis-reader:orbis-open-recall-list-tab'), 'Open Recall list tab is not offered once on');
        await page.run(runCommand, 'orbis-reader:orbis-open-recall-list-tab');
        const lines = await page.run(navigatorTabLines, 'recall', 'kiln', 5000);
        expect(
          lines.some((l) => l.includes('kiln')),
          `once on, the tab showed ${JSON.stringify(lines)}`
        );
      } finally {
        await page.run(setRecallEnabled, false);
        await page.run(closeReadingData);
        await page.run(closeEveryTab);
        await page.run(clearRecall, folder, 'annotation-workhorse.epub.recall.');
      }
    },
  },
];

export const recallTests: E2eTest[] = [...recallOnTests.map(withRecallOn), ...recallOffTests];
