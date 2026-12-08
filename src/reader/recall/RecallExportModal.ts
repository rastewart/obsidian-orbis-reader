// **Export recall list**: the book's entries written as a note the Spaced Repetition plugin reviews.
//
// The same idioms as Save as PDF (`MarksPdfModal.ts`): a summary line saying what will be written, folds whose
// headers are the answers, and Cancel and Export in the footer. The cards are `sr-export.ts`. See
// docs/design/look-up-recall-list.md, The Spaced Repetition format.

import { type App, Notice, normalizePath, TFile, TFolder } from 'obsidian';
import { actionButton, actionRow, pickList, pickListHeader, pickRow } from '../../controls';
import { destinationGrid, type FilingState } from '../../folder-picker';
import { t } from '../../i18n';
import type { RecallEntry } from '../../recall/recall-entry';
import { bookDeck, type SrExportContext, srCards, withCards } from '../../recall/sr-export';
import { chapterKey, flattenTocWithDisambiguation, type TocItemLike } from '../../toc-utils';
import {
  answerFold,
  captureFocus,
  createOrbisPopup,
  foldOpen,
  type OrbisPopupHost,
  scrollParent,
} from '../../ui-utils';
import { exportFileName } from '../../vault-names';
import { inReadingOrder } from '../cfi-sort';
import { RECALL_GLYPH } from './recall-glyph';

/** What the dialog needs: the book, its entries, how cards are made, and where the note goes by default. */
export interface RecallExportDeps {
  app: App;
  host: OrbisPopupHost;
  book: TFile;
  title: string;
  entries: readonly RecallEntry[];
  toc: readonly TocItemLike[];
  cards: SrExportContext;
  /** The settings' deck tag. The book is a subdeck under it (`bookDeck`). */
  deckTag: string;
  /** The folder the note goes in unless the reader changes it here: the book's, or the settings' folder. */
  folder: string;
  /** Keep the entries written, each with `exportedAt` set, so a later export leaves them out. */
  markExported(entries: RecallEntry[]): Promise<void>;
}

/** A chapter the entries were saved in, as a row the reader can untick. */
interface ChapterRow {
  key: string;
  label: string;
  entries: RecallEntry[];
  included: boolean;
}

/** The note's path, from the folder and the name typed, with `.md` once. As `marksPdfPath` builds the PDF's. */
function recallNotePath(folder: string, fileName: string): string {
  const dir = folder && folder !== '/' ? `${folder}/` : '';
  return normalizePath(`${dir}${exportFileName(fileName.replace(/\.md$/i, ''), 'recall list')}.md`);
}

/** The entries with a card for the plugin, under the chapter each was saved in, in the book's order. */
function chapterRows(entries: readonly RecallEntry[], toc: readonly TocItemLike[]): ChapterRow[] {
  const labels = new Map(flattenTocWithDisambiguation([...toc]).map((e) => [e.href, e.displayLabel]));
  const rows = new Map<string, ChapterRow>();
  for (const entry of inReadingOrder(entries, (e) => e.source.cfiRange)) {
    const place = { cfi: entry.source.cfiRange, chapter: entry.source.chapter, chapterHref: entry.source.chapterHref };
    const key = chapterKey(place);
    const row = rows.get(key);
    if (row) row.entries.push(entry);
    else rows.set(key, { key, label: labels.get(key) ?? entry.source.chapter ?? '', entries: [entry], included: true });
  }
  return [...rows.values()];
}

/** A Markdown link to the book, with the characters that would end it taken out of its text. */
function bookLink(book: TFile, title: string): string {
  return `[[${book.path}|${title.replace(/[[\]|]/g, ' ').trim() || book.basename}]]`;
}

/** Open the dialog. Writing the note and marking the entries happen when **Export** is selected. */
export function openRecallExport(deps: RecallExportDeps): void {
  const { app } = deps;
  // Every card in a review has one in the note, so the entries with none are those a review skips too, such as a
  // passage with no question. They are not counted: nothing about them was left out by the export.
  const exportable = deps.entries.filter((e) => srCards(e, deps.cards).length > 0);
  const rows = chapterRows(exportable, deps.toc);
  const opts = {
    folder: deps.folder,
    fileName: exportFileName(t('recall_export.file_name', { title: deps.title }), deps.book.basename),
  };
  const initialName = opts.fileName;
  const filing: FilingState = { open: false };
  const fold = { open: false, scroll: 0 };

  const { popupEl, close, reposition } = createOrbisPopup(deps.host, {
    scrollsInside: true,
    title: t('recall_export.title'),
    icon: RECALL_GLYPH,
    // A chapter list partly unticked is not something a stray click outside should throw away, as Save as PDF has it.
    dismissOnOutsideClick: false,
    desktopWidth: 'min(620px, 90vw)',
    mobileMaxWidth: 420,
    mobileFillHeight: true,
  });
  popupEl.addClass('orbis-form-dialog');
  const body = popupEl.createDiv({ cls: 'orbis-popup-scroll' });
  const stage = body.createDiv();
  const bar = actionRow(popupEl, { placement: 'footer' });
  const status = popupEl.createDiv({ cls: 'orbis-export-progress' });
  status.hide();
  popupEl.insertBefore(status, bar);

  /** The note as it is now, at the path the fold shows, or null when there is none. */
  const note = (): TFile | null => {
    const file = app.vault.getAbstractFileByPath(recallNotePath(opts.folder, opts.fileName));
    return file instanceof TFile ? file : null;
  };

  /**
   * The entries this export writes: those in the chapters ticked, and, into a note that is already there, only those
   * not exported before. A note that is not there gets every one, so deleting it starts again.
   */
  const toWrite = (): RecallEntry[] => {
    const fresh = !note();
    return rows.filter((r) => r.included).flatMap((r) => r.entries.filter((e) => fresh || !e.exportedAt));
  };

  const write = async (entries: RecallEntry[]): Promise<boolean> => {
    const path = recallNotePath(opts.folder, opts.fileName);
    const cards = entries.flatMap((e) => srCards(e, deps.cards));
    const head = [
      bookDeck(deps.deckTag, deps.title),
      t('recall_export.note_from', { book: bookLink(deps.book, deps.title) }),
    ];
    try {
      const existing = note();
      if (existing) await app.vault.process(existing, (text) => withCards(text, head, cards));
      else {
        const folder = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
        if (folder && !(app.vault.getAbstractFileByPath(folder) instanceof TFolder))
          await app.vault.createFolder(folder);
        await app.vault.create(path, withCards(null, head, cards));
      }
      const at = Date.now();
      await deps.markExported(entries.map((e) => ({ ...e, exportedAt: at })));
    } catch (err) {
      const message = t('recall_export.failed', { error: err instanceof Error ? err.message : String(err) });
      status.setText(message);
      new Notice(message);
      return false;
    }
    new Notice(
      entries.length === 1
        ? t('recall_export.done_one', { path })
        : t('recall_export.done', { n: String(entries.length), path })
    );
    return true;
  };

  const render = (): void => {
    const open = foldOpen(stage, 'chapters');
    if (open !== null) fold.open = open;
    const filingOpen = foldOpen(stage, 'filing');
    if (filingOpen !== null) filing.open = filingOpen;
    const scroller = scrollParent(stage);
    const scrollTop = scroller?.scrollTop ?? 0;
    const restoreFocus = captureFocus(stage);
    stage.empty();

    const box = stage.createDiv({ cls: 'orbis-epub-summary' });
    const text = box.createDiv({ cls: 'orbis-epub-summary-text' });
    // One line, saying only what will happen. The format, and why the export only adds, are in the guide, Export to
    // Spaced Repetition.
    const summaryEl = text.createDiv({ cls: 'orbis-epub-summary-title' });

    const { body: destination, paint } = answerFold(stage, {
      key: 'filing',
      label: t('epub_export.save_to_label'),
      value: () => recallNotePath(opts.folder, opts.fileName),
      path: true,
      open: filing,
    });
    destinationGrid(destination, {
      app,
      folder: () => opts.folder,
      // Whether a note is there already changes what is written, so the summary and Export follow each change, in
      // place: rebuilding the dialog would take the field being typed in.
      onFolder: (v) => {
        opts.folder = v;
        paint();
        update();
      },
      name: () => opts.fileName,
      onName: (v) => {
        opts.fileName = v;
        paint();
        update();
      },
      nameKey: 'recall-export-name',
      fallback: () => initialName,
      held: filing,
      ext: '.md',
    });

    if (rows.length > 1) renderChapters();

    bar.empty();
    actionButton(bar, { label: t('action.cancel'), onClick: () => close() });
    const exportButton = actionButton(bar, {
      label: t('recall_export.export'),
      cta: true,
      onClick: () => {
        void (async () => {
          for (const b of Array.from(bar.querySelectorAll('button'))) b.disabled = true;
          status.show();
          status.setText(t('recall_export.working'));
          if (await write(toWrite())) {
            close();
            return;
          }
          for (const b of Array.from(bar.querySelectorAll('button'))) b.disabled = false;
          (exportButton.isConnected ? exportButton : popupEl).focus();
        })();
      },
    });
    /**
     * The summary and whether Export can run, for what is chosen and whether the note is there. Into a new note, how
     * many entries, *of* the book's when a chapter is unticked. Into the note that is there, how many are added, since
     * that is when the note changes.
     */
    const update = (): void => {
      const writing = toWrite();
      const n = String(writing.length);
      const total = exportable.length;
      summaryEl.setText(
        !exportable.length
          ? t('recall_export.summary_none')
          : !writing.length
            ? t(note() ? 'recall_export.summary_all_done' : 'recall_export.summary_none_chosen')
            : note()
              ? t(writing.length === 1 ? 'recall_export.summary_add_one' : 'recall_export.summary_add', { n })
              : writing.length < total
                ? t('recall_export.summary_some', { n, total: String(total) })
                : t(writing.length === 1 ? 'recall_export.summary_one' : 'recall_export.summary_all', { n })
      );
      exportButton.disabled = !writing.length;
    };
    update();
    if (scroller && scrollTop) scroller.scrollTop = scrollTop;
    reposition();
    restoreFocus();
  };

  /** The chapters the entries were saved in, each ticked, with how many entries it holds. As Save as PDF's digest. */
  const renderChapters = (): void => {
    const { body: details } = answerFold(stage, {
      key: 'chapters',
      label: t('recall_export.chapters'),
      value: () =>
        t('marks_pdf.chapters_value', {
          n: String(rows.filter((r) => r.included).length),
          total: String(rows.length),
        }),
      open: fold,
      bare: true,
    });
    const setAll = (next: (wasOn: boolean) => boolean): void => {
      for (const row of rows) row.included = next(row.included);
      render();
    };
    const list = details.createDiv({ cls: 'orbis-list-box' });
    pickListHeader(list, {
      onSelectAll: () => setAll(() => true),
      onClear: () => setAll(() => false),
      onInvert: () => setAll((on) => !on),
    });
    const picks = pickList(list, { plain: true });
    picks.addEventListener('scroll', () => {
      fold.scroll = picks.scrollTop;
    });
    rows.forEach((row, i) => {
      pickRow(picks, {
        label: row.label || t('book_export_modal.section_n', { n: String(i + 1) }),
        note:
          row.entries.length === 1
            ? t('recall_export.chapter_entries_one')
            : t('recall_export.chapter_entries', { n: String(row.entries.length) }),
        checked: row.included,
        key: `recall-export-chapter:${row.key}`,
        onChange: (on) => {
          row.included = on;
          render();
        },
      });
    });
    if (fold.open) picks.scrollTop = fold.scroll;
  };

  render();
}
