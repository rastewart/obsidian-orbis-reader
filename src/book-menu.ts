// The open book's ⋯ menu: every item Orbis adds to it, in one place, so its order and its rules are seen whole.
//
// **This file arranges; the book's view does the work.** Each item calls something the view or a feature's own module
// already has: the export dialogs, the notes, the recordings dialog, the Library's dialogs, the finish-by dialog. What
// the menu needs from the view is `BookMenuHost`, built in `OrbisReaderView.onPaneMenu`, so none of the view's private
// parts have to be made public for it.
//
// The Files pane's right-click menu for a book (`main.ts`) and the Library's row menu (`LibraryView`) are other menus,
// on other things, and stay where they are.

import { type App, type Menu, Notice, type TFile } from 'obsidian';
import { openBookDataFile } from './book-data-file';
import { catalogThisBook } from './catalog-this-book';
import { type EndPointChoice, openFinishBy } from './FinishByModal';
import { t } from './i18n';
import { titleNoteFor } from './library/title-note';
import { markBookFinished } from './mark-finished';
import { openNoteBeside } from './panes';
import type { RecallController } from './reader/recall/RecallController';
import type { ToolbarOverflow } from './reader/ToolbarOverflow';
import type { DebugCategory, IOrbisReaderPlugin } from './settings';
import { ANNOTATIONS_ICON_ID, CONVERSION_ICON_ID, RECALL_ICON_ID } from './system-glyphs';
import { openRatingDialog, openStatusDialog } from './TitleFieldModal';

/** What the menu needs from the book's view. Read when the menu opens, except where a function defers it to a click. */
export interface BookMenuHost {
  app: App;
  plugin: IOrbisReaderPlugin;
  /** The book in the pane, or null before one loads. */
  file: TFile | null;
  /** The book's contents, for the finish-by dialog's end point. Worked out only when the dialog opens. */
  toc: () => readonly EndPointChoice[];
  /** The toolbar's buttons that don't fit on it, which head the menu. */
  overflow: Pick<ToolbarOverflow, 'addMenuItems'> | null;
  recall: Pick<RecallController, 'enabled' | 'hasEntries' | 'exportList'>;
  /** A line in the view's debug panel. */
  debug: (msg: string, category: DebugCategory) => void;
  /** Whether the book's text is loaded, asked when **Save as Markdown** is selected. */
  bookLoaded: () => boolean;
  /** Whether the book has passage selections or notes, for **Save annotations as PDF**. See `hasMarksToExport`. */
  hasMarks: boolean;
  openRecordings: () => void;
  openNotes: () => void;
  generateNotes: () => void;
  saveAnnotationsAsPdf: () => void;
  openRecordsSettings: () => void;
  openBookExport: () => void;
  saveBookAsPdf: () => void;
}

/**
 * Add Orbis's items to the open book's ⋯ menu.
 *
 * ── One group per feature, and nothing grouped by shape ────────────────
 *
 * Six groups: Orbis's own data file, then **Reading streaks and goals**, **Library**, **Listening**, **Annotations**
 * and **Conversions** — the same subjects, in a recognisable order, that a reader finds in settings. The rule is worth
 * stating because the tempting arrangements break it: grouping items because they all open something, or because two
 * of them both open a per-book settings dialog. Both are descriptions of what a row LOOKS like, and a reader cannot
 * navigate by that.
 *
 * Show reading data stands alone on purpose. It opens the `.orbis` file — Orbis's storage for this book — which is
 * not a feature and belongs to none of the groups below it.
 *
 * **Only what acts on this book.** Opening the reading history view or the Library is not here: each covers all your
 * books, so its way in is the ribbon.
 *
 * **The icons follow the same rule: the mark names the SYSTEM, the label names the format.** Both annotation exports
 * wear the Annotations mark and both conversions wear the Conversions mark, because within each pair the only
 * difference is Markdown or PDF — which the label already says, and no icon can. It also means a row here wears the
 * badge of the dialog it opens.
 *
 * Approximating with whatever Lucide has would fight the grouping: `file-text` on three unrelated rows, `refresh-cw`
 * on a command that syncs nothing, and `download` on something writing INTO the vault. These render on mobile only,
 * so none of it is visible on a desktop.
 */
export function addBookMenuItems(menu: Menu, host: BookMenuHost): void {
  host.overflow?.addMenuItems(menu); // the buttons not on the toolbar — see `ToolbarOverflow`
  menu.addSeparator();
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.show_reading_data'))
      .setIcon('book-open')
      .onClick(() => {
        if (host.file) void openBookDataFile(host.app, host.file);
      })
  );
  if (host.file) historyGroup(menu, host, host.file);
  if (host.file) libraryGroup(menu, host, host.file);
  listeningGroup(menu, host);
  annotationsGroup(menu, host);
  conversionsGroup(menu, host);
}

/**
 * ── Reading streaks and goals ─────────────────────────────────────────
 *
 * Its two actions on this book, in a group of their own under Show reading data, while it is on.
 *
 * **Mark as finished only while the Library is off.** With it on, **Set reading status… → Read** does the same and
 * records the date too, and two items for one thing is one too many. Both wear the view's mark, `calendar-clock`: the
 * icon names the system, as the exports' and conversions' do.
 */
function historyGroup(menu: Menu, host: BookMenuHost, book: TFile): void {
  const { plugin } = host;
  if (plugin.settings.historyEnabled !== true) return;
  menu.addSeparator();
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.set_finish_by'))
      .setIcon('calendar-clock')
      .onClick(() => void openFinishBy(host.app, plugin.history, book, host.toc()))
  );
  if (plugin.settings.libraryEnabled) return;
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.mark_finished'))
      .setIcon('calendar-clock')
      .onClick(() => void markBookFinished(plugin, book))
  );
}

/**
 * ── Library ───────────────────────────────────────────────────────────
 *
 * The catalog entry for the book being read, when the library is on. Placed before the notes items because it is
 * about the BOOK rather than about what has been written on it.
 *
 * **The item says which of the two things it will do**, rather than offering one and reporting failure: the lookup
 * happens while the menu is built, so a book with a note offers to open it and a book without offers to write one.
 * That costs a pass over the vault's frontmatter per menu open, which is the price of an item that never disappoints.
 */
function libraryGroup(menu: Menu, host: BookMenuHost, book: TFile): void {
  const { app, plugin } = host;
  if (!plugin.settings.libraryEnabled) return;
  // The separator is INSIDE the conditional, with the three rows it heads. All three are the Library and all three
  // vanish together when it is off; a rule outside would survive them and sit against the next one.
  menu.addSeparator();
  // Timed: a pass over every note's properties, on every open of this menu.
  const started = performance.now();
  const note = titleNoteFor(app, book.path);
  host.debug(`⋯ menu: title note lookup in ${Math.round(performance.now() - started)} ms`, 'library');
  menu.addItem((item) =>
    item
      .setTitle(note ? t('library.open_title_note') : t('library.catalog_this_book'))
      .setIcon('library')
      .onClick(() => {
        if (note) void openNoteBeside(app, note);
        else void catalogThisBook(app, plugin, book, () => plugin.refreshLibraryViews());
      })
  );
  // The two edits you make while reading, beside the note they are written on — which is where they belong: a rule
  // between them and the title note would have separated a value from the file it is written into.
  //
  // Offered whether or not there is a note yet — answering writes one — which is why they do not branch on `note` the
  // way the item above does. Same two dialogs the palette opens; a reader with the menu already in their hand should
  // not have to go looking for a command.
  //
  // Both end in an ellipsis, which is this menu's convention for an item that opens a dialog rather than acting —
  // hence their own strings rather than the command names, which carry no ellipsis.
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.set_reading_status'))
      // **`flag`, not `book-open-check`.** The tick on an open book is about three pixels at menu size and vanishes,
      // leaving `book-open` — which is the icon on Show reading data above, so the group appeared to carry the same
      // book icon twice and neither read. Every row here is already about a book by context; what the icon has to
      // say is WHICH fact, and a flag is a state. `LibraryView`'s row menu wears the same one for the same action —
      // change both or neither.
      .setIcon('flag')
      .onClick(() => openStatusDialog(app, plugin, book))
  );
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.rate_book'))
      .setIcon('star')
      .onClick(() => openRatingDialog(app, plugin, book))
  );
}

/**
 * ── Listening ─────────────────────────────────────────────────────────
 *
 * **Mid-menu, not last.** The bottom, under everything else, is where a feature goes when it is an extra — and
 * listening is not an extra here, it is one of the two ways to consume a book. One row is a whole group because
 * Listening has exactly one per-book surface, not because the row is unimportant.
 */
function listeningGroup(menu: Menu, host: BookMenuHost): void {
  menu.addSeparator();
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.manage_recordings'))
      .setIcon('headphones')
      .onClick(() => host.openRecordings())
  );
}

/**
 * ── What you added to the book ────────────────────────────────────────
 *
 * Everything here is **Annotations**, and the group below is **Conversions** — the two settings categories, in the
 * order settings lists them. `Reading record settings…` is in here rather than off on its own: it configures an
 * annotation feature for this book, and grouping it by how often it is used would set a second principle against the
 * one the other groups follow.
 *
 * **Nothing here is grayed except the PDF.** A notes style outlines the WHOLE BOOK by default (`chapterScope: 'all'`),
 * so generating on a book nobody has marked produces a structured file with a place to write under every chapter —
 * the point being that you can use it without using Orbis's annotations at all. A disable rule on the first two would
 * withhold a capability that is on out of the box. The digest has no such mode: with nothing marked it would write an
 * empty file.
 */
function annotationsGroup(menu: Menu, host: BookMenuHost): void {
  menu.addSeparator();
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.open_notes'))
      .setIcon('file-text')
      .onClick(() => host.openNotes())
  );
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.generate_notes'))
      .setIcon(ANNOTATIONS_ICON_ID)
      .onClick(() => host.generateNotes())
  );
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.save_annotations_as_pdf'))
      .setIcon(ANNOTATIONS_ICON_ID)
      // Marks and notes only — the digest has no bookmarks in it. See `hasMarksToExport`.
      .setDisabled(!host.hasMarks)
      .onClick(() => host.saveAnnotationsAsPdf())
  );
  // The recall list as a note for the Spaced Repetition plugin, while the recall list is on. Grayed without an entry,
  // as the PDF above is without marks.
  if (host.recall.enabled)
    menu.addItem((item) =>
      item
        .setTitle(t('pane_menu.export_recall_list'))
        .setIcon(RECALL_ICON_ID)
        .setDisabled(!host.recall.hasEntries())
        .onClick(() => void host.recall.exportList())
    );
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.reading_record'))
      .setIcon('database')
      .onClick(() => host.openRecordsSettings())
  );
}

/** ── The book itself, in another format ───────────────────────────────── */
function conversionsGroup(menu: Menu, host: BookMenuHost): void {
  menu.addSeparator();
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.save_as_markdown'))
      .setIcon(CONVERSION_ICON_ID)
      .onClick(() => {
        if (!host.bookLoaded()) {
          new Notice(t('notices.no_book_loaded'));
          return;
        }
        host.openBookExport();
      })
  );
  // No disable rule on either of these: a PDF or a Markdown copy of the book is a readable artifact before anyone has
  // marked anything.
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.save_as_pdf'))
      .setIcon(CONVERSION_ICON_ID)
      .onClick(() => host.saveBookAsPdf())
  );
}
