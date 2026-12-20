// The finish-by dialog: a date, an end point chosen from the book's contents and **Clear** beside them. Opened by the
// command Set a finish-by date for this book, from the book's ⋯ menu and from its `.orbis` view. See
// docs/design/reading-streaks-and-goals.md, Setting goals.
//
// `openFinishBy` is here, with the dialog, and not in `history-setup.ts`, so the book's ⋯ menu (`book-menu.ts`) can
// open it without importing the reading history view into the reader.

import { type App, Setting, TFile } from 'obsidian';
import { actionButton, actionRow } from './controls';
import { type FinishAt, finishGoalPatch, type HistoryOrbis } from './finish-by';
import { flatToc } from './finish-by-book';
import type { HistoryHub } from './history-hub';
import { t } from './i18n';
import { OrbisModal } from './OrbisModal';
import { readProgressJson } from './orbis-io';
import { progressFilePath, type TocEntry } from './progress';
import { localDate } from './reading-history';

/** A contents entry the goal can run to the end of. */
export interface EndPointChoice {
  href: string;
  label: string;
}

class FinishByModal extends OrbisModal {
  private date: string;
  private endHref: string;

  constructor(
    app: App,
    private readonly held: HistoryOrbis,
    private readonly entries: readonly EndPointChoice[],
    /** Called with the new date and end point, or a null date to clear the goal. */
    private readonly onSave: (finishBy: string | null, finishAt: FinishAt | null) => void
  ) {
    super(app, { compact: true });
    this.date = held.finishBy ?? '';
    this.endHref = held.finishAt?.href ?? '';
  }

  protected dialogTitle(): string {
    return t('finish_by.title');
  }

  protected renderDialog(): void {
    const { contentEl } = this;
    let save: HTMLButtonElement | null = null;
    new Setting(contentEl)
      .setName(t('finish_by.date'))
      .setDesc(t('finish_by.date_desc'))
      .addText((text) => {
        text.inputEl.type = 'date';
        text.setValue(this.date);
        text.onChange((v) => {
          this.date = v;
          if (save) save.disabled = !this.valid();
        });
        window.setTimeout(() => text.inputEl.focus(), 50);
      });
    new Setting(contentEl)
      .setName(t('finish_by.end_point'))
      .setDesc(t('finish_by.end_point_desc'))
      .addDropdown((dd) => {
        dd.addOption('', t('finish_by.end_of_book'));
        for (const e of this.entries) if (e.href) dd.addOption(e.href, e.label);
        // An end point the contents no longer list is kept, by its label.
        if (this.endHref && !this.entries.some((e) => e.href === this.endHref)) {
          dd.addOption(this.endHref, this.held.finishAt?.label || this.endHref);
        }
        dd.setValue(this.endHref);
        dd.onChange((v) => (this.endHref = v));
      });
    const row = actionRow(this.footer());
    if (this.held.finishBy) {
      actionButton(row, {
        label: t('action.clear'),
        onClick: () => {
          this.close();
          this.onSave(null, null);
        },
      });
    }
    actionButton(row, { label: t('action.cancel'), onClick: () => this.close() });
    save = actionButton(row, {
      label: t('action.save'),
      cta: true,
      disabled: !this.valid(),
      onClick: () => {
        if (!this.valid()) return;
        const entry = this.entries.find((e) => e.href === this.endHref);
        const label = entry?.label ?? this.held.finishAt?.label ?? '';
        this.close();
        this.onSave(this.date, this.endHref ? { href: this.endHref, label } : null);
      },
    });
  }

  /** A date, in the form the date field gives. A past date is allowed, for a goal set again after it passed. */
  private valid(): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(this.date);
  }
}

/** Open the finish-by dialog for a book, with its goal as it stands, and save what is chosen. */
export async function openFinishBy(
  app: App,
  hub: HistoryHub,
  bookFile: TFile,
  entries: readonly EndPointChoice[]
): Promise<void> {
  const held = await hub.loadGoal(bookFile.path);
  new FinishByModal(app, held, entries, (finishBy, finishAt) => {
    void hub.saveGoal(bookFile, finishGoalPatch(finishBy, finishAt, localDate(Date.now())));
  }).open();
}

/**
 * Open the finish-by dialog for a book that may be closed, from the reading history view, with the end points from
 * the contents its `.orbis` keeps. With none kept, only **End of the book** and the end point already chosen.
 */
export async function openFinishByFor(app: App, hub: HistoryHub, bookPath: string): Promise<void> {
  const file = app.vault.getAbstractFileByPath(bookPath);
  if (!(file instanceof TFile)) return;
  const raw = await readProgressJson(app, progressFilePath(file));
  const toc = Array.isArray(raw.toc) ? (raw.toc as TocEntry[]) : [];
  await openFinishBy(
    app,
    hub,
    file,
    flatToc(toc).map((e) => ({ href: e.href, label: e.displayLabel }))
  );
}
