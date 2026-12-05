// Generate notes writes what it wrote before, with passages in book order. The note icons show and hide as one switch.

import { generateNotes, markParagraphs, notesProblems, openBook, runCommand } from '../in-page';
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
