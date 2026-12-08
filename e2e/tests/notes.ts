// Generate notes writes what it wrote before, with passages in book order. The note icons show and hide as one switch.

import {
  closeBooks,
  copyVaultFile,
  generateNotes,
  markParagraphs,
  noteParagraph,
  notesProblems,
  openBook,
  runCommand,
  trashInVault,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

/** Is the strip of note icons beside the book shown, is the toolbar's button on, and what the stored switch says. */
function noteIconsState(): { shown: boolean; stored: string | null; buttons: boolean[] } {
  const col = document.querySelector<HTMLElement>('.orbis-notes-col');
  const app = (window as unknown as { app: { loadLocalStorage(key: string): string | null } }).app;
  return {
    shown: !!col && col.style.display !== 'none',
    stored: app.loadLocalStorage('orbis-notes-visible'),
    buttons: Array.from(document.querySelectorAll('button[aria-label="Toggle note icons"]')).map((b) =>
      b.classList.contains('is-active')
    ),
  };
}

/** Sets Show note icons as the Reading behavior setting does. */
function setNoteIconsSetting(on: boolean): void {
  const app = (
    window as unknown as {
      app: {
        saveLocalStorage(key: string, value: string): void;
        workspace: { trigger(name: string, on: boolean): void };
      };
    }
  ).app;
  app.saveLocalStorage('orbis-notes-visible', String(on));
  app.workspace.trigger('orbis-reader:note-icons-shown', on);
}

/**
 * On the Annotations tab, select the Open button on the row of the note reading `text`. Gives back the button's label,
 * and the title and text of the dialog it opened, or what was missing.
 */
async function openNoteFromRow(text: string): Promise<{ label: string; title: string; body: string } | string> {
  const app = (window as unknown as { app: { workspace: { getLeavesOfType(t: string): { view: unknown }[] } } }).app;
  const view = app.workspace.getLeavesOfType('orbis-reader')[0]?.view as
    | { contentEl: HTMLElement; openPanel(tab: string): void }
    | undefined;
  if (!view) return 'no book is open';
  view.openPanel('saved');
  await new Promise((r) => setTimeout(r, 500));
  const row = Array.from(view.contentEl.querySelectorAll<HTMLElement>('.orbis-saved-item')).find((r) =>
    r.querySelector('.orbis-saved-item-label')?.textContent?.includes(text)
  );
  if (!row) return 'no row on the Annotations tab has the note';
  const open = row.querySelector<HTMLButtonElement>('button.orbis-saved-open');
  if (!open) return 'the note row has no Open button';
  open.click();
  await new Promise((r) => setTimeout(r, 500));
  const popups = Array.from(document.querySelectorAll<HTMLElement>('.orbis-popup'));
  const popup = popups[popups.length - 1];
  if (!popup) return 'Open opened no dialog';
  return {
    label: open.getAttribute('aria-label') ?? '',
    title: popup.innerText.split('\n')[0]?.trim() ?? '',
    body: popup.innerText,
  };
}

export const notesTests: E2eTest[] = [
  {
    name: 'the note icons button, its command and the setting are one switch',
    async run({ page }) {
      await page.run(openBook, 'fixtures/parts-and-chapters.epub', 30_000);
      await dismissDialogs(page);
      const before = await page.run(noteIconsState);
      expect(await page.run(runCommand, 'orbis-reader:orbis-toggle-note-icons'), 'no Toggle note icons command');
      await new Promise((r) => setTimeout(r, 300));
      const toggled = await page.run(noteIconsState);
      expect(
        toggled.shown === !before.shown &&
          toggled.stored === String(!before.shown) &&
          toggled.buttons.every((on) => on === toggled.shown),
        `the command left the icons ${JSON.stringify(toggled)}, from ${JSON.stringify(before)}`
      );
      // The setting, changed while the book is open, reaches it.
      await page.run(setNoteIconsSetting, true);
      await new Promise((r) => setTimeout(r, 300));
      const set = await page.run(noteIconsState);
      expect(
        set.shown && set.stored === 'true' && set.buttons.every((on) => on),
        `the setting left the icons ${JSON.stringify(set)}`
      );
    },
  },
  {
    name: 'a note row on the Annotations tab has an Open button that opens the note view',
    async run({ page }) {
      const path = 'fixtures/resilience/Note Open Copy.epub';
      await page.run(copyVaultFile, 'fixtures/footnotes.epub', path, null);
      try {
        await page.run(openBook, path, 30_000);
        await dismissDialogs(page);
        await page.run(noteParagraph, 1, 'A note to open from its row.', null);
        const shown = await page.run(openNoteFromRow, 'A note to open from its row.');
        expect(typeof shown !== 'string', typeof shown === 'string' ? shown : '');
        if (typeof shown !== 'string') {
          expect(shown.label === 'Open note', `the button's label was ${JSON.stringify(shown.label)}`);
          expect(
            shown.title === 'Note' && shown.body.includes('A note to open from its row.'),
            `the dialog was ${JSON.stringify(shown)}`
          );
        }
        await dismissDialogs(page);
      } finally {
        await page.run(closeBooks);
        await page.run(trashInVault, path);
      }
    },
  },
  {
    name: 'generate notes lists passages in book order',
    async run({ page, golden }) {
      await page.run(openBook, 'fixtures/parts-and-chapters.epub', 30_000);
      await dismissDialogs(page);
      // First, third, then second, so the order they were made and the order they appear in differ. As far apart as
      // a person makes them.
      const { starts, marks } = await page.run(markParagraphs, [0, 2, 1], 700);
      expect(marks === 3, `marking three paragraphs left ${marks} marks`);
      const notes = await page.run(generateNotes, 'e2e-notes.md');
      const problems = await page.run(notesProblems, ['e2e-notes.md'], 20_000);
      expect(!problems.length, `the notes written have problems\n  ${problems.join('\n  ')}`);
      const at = starts.map((s) => notes.indexOf(s));
      expect(
        at.every((i) => i >= 0),
        `a marked passage is missing from the notes: ${JSON.stringify(starts)}`
      );
      expect(at[0] < at[1] && at[1] < at[2], `passages are out of book order: ${JSON.stringify(at)}`);
      // The date the notes were made changes every day, and is not what this checks.
      golden('generate-notes.md', notes.replace(/^(import_date: ).*$/m, '$1<date>'));
    },
  },
];
