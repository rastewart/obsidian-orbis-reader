// The open book's recall list, with what it holds, adding to it from a selection, and the entry view and editor.
//
// A reader collaborator. The Look-up dialog reaches it through `RecallAccess`, and the command **Add selection to
// recall list** through the view. The rules are `recall/` and `sync/recall.ts`, and the files `recall-store.ts`.
// See docs/design/look-up-recall-list.md.

import { type EventRef, Notice, normalizePath, type TFile } from 'obsidian';
import { confirmThen } from '../../ConfirmModal';
import { t } from '../../i18n';
import { findSame, kindOf, type RecallEntry } from '../../recall/recall-entry';
import { searchKey } from '../../recall/recall-index';
import { deleteRecallEntry, RECALL_CHANGED_EVENT, readRecall, saveRecallEntry } from '../../recall/recall-store';
import type { RecallState } from '../../sync/recall';
import type { TocItemLike } from '../../toc-utils';
import { LANDING_FLASH_COLOR } from '../flash-target';
import type { Dictionaries, DictionaryResult } from '../lookup/DictionaryService';
import { dictionaryName } from '../lookup/DictionaryService';
import type { ReaderContext } from '../ReaderContext';
import { getReadingUnits } from '../tts/tts-blocks';
import { newRecallEntry, type RecallHit, type RecallPlace, sentenceAround } from './new-entry';
import { openRecallEntryEditor } from './RecallEntryEditor';
import { openRecallEntryView } from './RecallEntryView';
import { RecallIndex, type RecallIndexHost } from './RecallIndex';
import { type RecallSectionKey, renderRecallList } from './RecallListPane';
import { RECALL_SHOWN_EVENT, RecallMarks, recallShown, setRecallShown } from './RecallMarks';

/** What the Look-up dialog needs of the recall list. */
export interface RecallAccess {
  /** The entry the selection is the same thing as, or null. `headword` is the dictionary form that answered. */
  find(term: string, place: RecallPlace, headword?: string): Promise<RecallEntry | null>;
  /** Save a new entry from the selection and what the dictionaries said. */
  add(term: string, place: RecallPlace, hits: readonly DictionaryResult[]): Promise<RecallEntry>;
  /**
   * Open the entry view, for an entry already in the list. `onChanged` runs after a save or a delete, from the view or
   * the editor its Edit opens. `onLeft` runs when **Go to** or **Find all** takes the reader into the book, so a dialog
   * the view was opened from can close too. Closing it any other way comes back to that dialog.
   */
  openEntry(entry: RecallEntry, onChanged: () => void, onLeft?: () => void): void;
  /** Open the entry editor, for an entry just added that needs finishing. `onChanged` runs after a save or a delete. */
  openEditor(entry: RecallEntry, onChanged: () => void): void;
}

/** What only this collaborator, and the index it owns, need of the view. */
export interface RecallHost extends RecallIndexHost {
  registerEvent(ref: EventRef): void;
  /** The book's contents, which name the Recall list tab's chapter headers. */
  readonly tocItems: readonly TocItemLike[];
}

/** Book search, as **Find all** uses it: a list of places shown as its results. See `SearchController.showPlaces`. */
export interface PlaceFinder {
  showPlaces(
    query: string,
    places: readonly { cfi: string; excerpt: string; chapterTitle: string; chapterHref: string }[]
  ): void;
}

const EMPTY: RecallState = { entries: [], settings: { addAutomatically: false }, reviews: [] };

/** What the dictionaries answered, as an entry keeps it. */
function hitsOf(results: readonly DictionaryResult[]): RecallHit[] {
  return results.map((r) => ({ dictionary: r.service.source.id, headword: r.headword, senses: r.senses }));
}

export class RecallController implements RecallAccess {
  private state: RecallState = EMPTY;
  /** The book `state` was read for, so a different book is read afresh. */
  private loadedFor: string | null = null;
  /** The Navigator's Recall list tab, once it has been shown, and what closes the Navigator after Show in book. */
  private pane: { el: HTMLElement; navigated: () => void } | null = null;
  /** Every place each entry appears, found in the background. */
  private readonly index: RecallIndex;
  /** Which of the tab's sections are closed. For as long as the view is open, as the Annotations tab keeps its own. */
  private readonly collapsed: Partial<Record<RecallSectionKey, boolean>> = {};
  /** Open entry views, told when the book's search finds more. */
  private readonly watchers = new Set<() => void>();
  /** The entries in the book's text, while the reader has them shown. */
  private readonly marks: RecallMarks;
  /** What closes the entry view on screen, so opening another replaces it rather than stacking on it. */
  private closeView: (() => void) | null = null;

  constructor(
    private readonly ctx: ReaderContext,
    private readonly host: RecallHost,
    private readonly dictionaries: Dictionaries,
    private readonly search: PlaceFinder
  ) {
    this.index = new RecallIndex(ctx, host, () => {
      this.paintPane();
      this.marks.refresh();
      for (const changed of this.watchers) changed();
    });
    this.marks = new RecallMarks(ctx, {
      entries: () => this.state.entries,
      placesOf: (entry) => this.index.placesOf(entry),
      open: (entry) => this.openEntry(entry, () => {}),
    });
    // The switch, changed here, in another book, or in settings.
    // @ts-expect-error -- custom events are not typed in Obsidian's Workspace definition
    const shownRef: EventRef = ctx.app.workspace.on(RECALL_SHOWN_EVENT, () => {
      this.marks.refresh();
      this.paintPane();
    });
    host.registerEvent(shownRef);
    // Another device's changes, or another view of the same book, arrive as this announcement.
    // @ts-expect-error -- custom events are not typed in Obsidian's Workspace definition
    const ref: EventRef = ctx.app.workspace.on(RECALL_CHANGED_EVENT, (bookPath: string) => {
      if (this.loadedFor === normalizePath(bookPath)) void this.read(this.ctx.currentFile);
    });
    host.registerEvent(ref);
  }

  /** The book's recall list, read if this book has not been read yet. Null when no book is open. */
  private async current(): Promise<{ book: TFile; state: RecallState } | null> {
    const book = this.ctx.currentFile;
    if (!book) return null;
    if (this.loadedFor !== normalizePath(book.path)) await this.read(book);
    return { book, state: this.state };
  }

  private async read(book: TFile | null): Promise<void> {
    if (!book) return;
    const state = await readRecall(this.ctx.app, book);
    // A book closed or changed while it was being read keeps nothing from it.
    if (this.ctx.currentFile !== book) return;
    this.loadedFor = normalizePath(book.path);
    this.setState(state);
  }

  /** Keep `state`, and redraw the Recall list tab if it is showing. */
  private setState(state: RecallState): void {
    this.state = state;
    // Every change to the list may bring an entry, or new words, that no device has searched for.
    const book = this.ctx.currentFile;
    if (book && this.loadedFor === normalizePath(book.path)) this.index.update(book, state.entries);
    this.paintPane();
    this.marks.refresh();
  }

  /** A section's overlay was made again: draw the entries on it. */
  overlayCreated(): void {
    this.marks.refresh();
  }

  /** Make the layer the passages' bars go in. See `RecallMarks.buildLayer`. */
  buildLayer(parent: HTMLElement): void {
    this.marks.buildLayer(parent);
  }

  /** Follow the book's scrolling, for the passages' bars. */
  follow(renderer: HTMLElement | undefined): void {
    this.marks.follow(renderer);
  }

  /** The book settled at a new place. */
  relocated(): void {
    this.marks.relocated();
  }

  /** A section's document has loaded: watch it for taps on the entries. */
  sectionLoaded(doc: Document, index: number): void {
    this.marks.watch(doc, index);
  }

  /** **Toggle recall entries in the book**: the switch, for every book on this device. */
  toggleShown(): void {
    setRecallShown(this.ctx.app, !recallShown(this.ctx.app));
  }

  /**
   * Draw the Navigator's Recall list tab into `el`, now and whenever the list changes while it is showing. The
   * Navigator calls this each time the tab is shown. `navigated` closes the Navigator after **Show in book**.
   */
  showPane(el: HTMLElement, navigated: () => void): void {
    this.pane = { el, navigated };
    // Drawn whether or not it shows yet: the Navigator activates its tab before it opens the panel.
    this.paintPane(true);
    // A book whose list has not been read yet is drawn empty first, then again once it is read.
    void this.current();
  }

  /** Redraw the tab. A change to the list redraws it only while it shows, since showing it draws it afresh. */
  private paintPane(always = false): void {
    const pane = this.pane;
    if (!pane || (!always && !pane.el.isShown())) return;
    renderRecallList(pane.el, this.state, {
      timesFound: (entry) => this.index.placesOf(entry)?.length ?? null,
      open: (entry) => this.openEntry(entry, () => {}),
      finish: (entry) => this.openEditor(entry, () => {}),
      showInBook: (entry) => {
        this.showInBook(entry.source.cfiRange);
        pane.navigated();
      },
      remove: (entry) => this.confirmDelete(entry),
      toc: this.host.tocItems ?? [],
      shown: recallShown(this.ctx.app),
      setShown: (on) => setRecallShown(this.ctx.app, on),
      collapsed: (key) => this.collapsed[key] ?? false,
      toggle: (key) => {
        this.collapsed[key] = !this.collapsed[key];
        this.paintPane();
      },
    });
  }

  /**
   * Delete an entry from the list, after asking, since its review history goes with it. The tab's ×, and the view's and
   * the editor's Delete, all ask here, so the question is the same. `deleted` runs once it is gone.
   */
  private confirmDelete(entry: RecallEntry, deleted?: () => void): void {
    const book = this.ctx.currentFile;
    if (!book) return;
    confirmThen(
      this.ctx.app,
      {
        title: t('recall.delete_title'),
        message: t('recall.delete_named', {
          text: entry.text.length > 60 ? `${entry.text.slice(0, 60)}…` : entry.text,
        }),
        confirmText: t('action.delete'),
      },
      () => {
        deleteRecallEntry(this.ctx.app, book, entry.id).then(
          (state) => {
            this.setState(state);
            deleted?.();
          },
          (err: unknown) => this.saveFailed(err)
        );
      }
    );
  }

  private saveFailed(err: unknown): void {
    this.ctx.debug(`recall: could not save — ${String(err)}`, 'annot');
    new Notice(t('recall.save_failed'));
    this.paintPane();
  }

  async find(term: string, place: RecallPlace, headword?: string): Promise<RecallEntry | null> {
    const open = await this.current();
    if (!open) return null;
    const kind = kindOf(term);
    return findSame(open.state.entries, { kind, headword, selectedText: term, cfiRange: place.cfiRange });
  }

  async add(term: string, place: RecallPlace, hits: readonly DictionaryResult[]): Promise<RecallEntry> {
    const open = await this.current();
    if (!open) throw new Error('no book open');
    const entry = newRecallEntry({
      id: crypto.randomUUID(),
      selectedText: term.trim().replace(/\s+/g, ' '),
      source: this.sourceOf(place),
      hits: hitsOf(hits),
      now: Date.now(),
    });
    this.setState(await saveRecallEntry(this.ctx.app, open.book, entry));
    this.ctx.debug(`recall: added "${entry.text}" (${entry.kind})`, 'annot');
    return entry;
  }

  /** The sentence and the place stamps a note carries, for a selection at `place`. */
  private sourceOf(place: RecallPlace): Omit<RecallEntry['source'], 'selectedText'> {
    const doc = place.range.startContainer.ownerDocument;
    const sentence = doc ? sentenceAround(getReadingUnits(doc), place.range) : place.range.toString();
    // The heading the passage is under, as a note has it. See `toc-entry.ts`.
    const entry = this.ctx.tocEntryAt(place.cfiRange);
    const loc = this.ctx.getLocForCfi(place.cfiRange) ?? undefined;
    const page = this.ctx.pageForCfi(place.cfiRange)?.label;
    return {
      cfiRange: place.cfiRange,
      sentence,
      ...(entry?.label ? { chapter: entry.label } : {}),
      ...(entry?.href ? { chapterHref: entry.href } : {}),
      ...(loc !== undefined ? { loc } : {}),
      ...(page ? { page } : {}),
    };
  }

  /**
   * **Add or edit recall entry for selection**, from the keyboard. It does what the Look-up button does, without the dialog. It asks
   * the dictionaries itself. A selection already in the list opens its entry's view instead.
   *
   * **An entry no dictionary answered opens the editor once saved.** A word then has no definition until the reader
   * writes one, and a passage, which the dictionaries are not asked about, has no question. A word a dictionary
   * answered is complete as it is, and a Notice says it was added.
   */
  async addSelection(term: string, place: RecallPlace): Promise<void> {
    // A passage keeps no definitions, so the dictionaries are not asked about one.
    const hits = kindOf(term) === 'term' ? await this.define(term) : [];
    const existing = await this.find(term, place, hits[0]?.headword);
    if (existing) {
      this.openEntry(existing, () => {});
      return;
    }
    try {
      const entry = await this.add(term, place, hits);
      if (!entry.senses.length) this.openEditor(entry, () => {});
      else new Notice(t('recall.added', { text: entry.text }));
    } catch (err) {
      this.ctx.debug(`recall: could not add — ${String(err)}`, 'annot');
      new Notice(t('recall.save_failed'));
    }
  }

  /** What the dictionaries say, with a failure treated as silence, as Look-up treats it. */
  private async define(term: string): Promise<DictionaryResult[]> {
    try {
      return await this.dictionaries.define(term);
    } catch {
      return [];
    }
  }

  /** The name a reader would know a dictionary by, from its id. */
  private dictionaryLabel(id: string): string {
    const service = this.dictionaries.all.find((d) => d.source.id === id);
    return service ? dictionaryName(service.source) : id;
  }

  openEntry(entry: RecallEntry, onChanged: () => void, onLeft?: () => void): void {
    if (!this.ctx.currentFile) return;
    this.closeView?.();
    const close = openRecallEntryView(
      this.ctx,
      {
        dictionaryLabel: (id) => this.dictionaryLabel(id),
        edit: () => this.openEditor(entry, onChanged),
        remove: (deleted) =>
          this.confirmDelete(entry, () => {
            deleted();
            onChanged();
          }),
        // Whatever opened the view closes first, so nothing is left over the place it goes to.
        showInBook: (cfi) => {
          onLeft?.();
          this.showInBook(cfi);
        },
        inBook: () => {
          if (!searchKey(entry)) return null;
          const places = this.index.placesOf(entry);
          return { count: places ? places.length : null };
        },
        watchInBook: (changed) => {
          this.watchers.add(changed);
          return () => this.watchers.delete(changed);
        },
        findAll: () => {
          onLeft?.();
          this.findAll(entry);
        },
        closed: () => {
          if (this.closeView === close) this.closeView = null;
        },
      },
      entry
    );
    this.closeView = close;
  }

  openEditor(entry: RecallEntry, onChanged: () => void): void {
    const book = this.ctx.currentFile;
    if (!book) return;
    openRecallEntryEditor(
      this.ctx,
      {
        dictionaryLabel: (id) => this.dictionaryLabel(id),
        // The senses the dictionaries have that the entry does not keep, offered again unchecked.
        moreSenses: async () => {
          if (entry.kind === 'passage') return [];
          const hits = hitsOf(await this.define(entry.headword ?? entry.text));
          const kept = new Set(entry.senses.map((s) => `${s.dictionary}\u0000${s.text}`));
          return hits.flatMap((h) =>
            h.senses
              .map((s) => ({ dictionary: h.dictionary, ...s }))
              .filter((s) => !kept.has(`${s.dictionary}\u0000${s.text}`))
          );
        },
        anyDictionary: () => this.dictionaries.anyDownloaded(),
        save: async (edited) => {
          this.setState(await saveRecallEntry(this.ctx.app, book, edited));
          onChanged();
        },
        remove: (deleted) =>
          this.confirmDelete(entry, () => {
            deleted();
            onChanged();
          }),
        failed: (err) => this.saveFailed(err),
      },
      entry
    );
  }

  /**
   * Go to the sentence an entry was saved from, and flash it, as the Saved panel does for a mark. The flash is what
   * answers when the sentence is already on the page and nothing moves.
   */
  private showInBook(cfi: string): void {
    this.ctx.markUserNavigation(cfi);
    this.ctx.navSuppressor.beginTargetNav(cfi);
    void this.ctx.foliateView?.goTo(cfi);
    this.ctx.flashAnchor(cfi, LANDING_FLASH_COLOR, true);
  }

  /**
   * **Find all**: every place the entry appears, as book search's results, at the first of them. The search bar's Next,
   * Previous and Enter then step through them.
   */
  private findAll(entry: RecallEntry): void {
    const places = this.index.placesOf(entry) ?? [];
    this.search.showPlaces(
      entry.text,
      places.map((p) => ({
        cfi: p.cfi,
        excerpt: p.sentence,
        chapterTitle: p.chapter ?? '',
        chapterHref: p.chapterHref ?? p.chapter ?? '',
      }))
    );
  }

  /**
   * The book has opened: read its list now, so the search for its entries starts in the background rather than when
   * the Recall list tab or an editor first needs it.
   */
  bookOpened(): void {
    void this.current();
  }

  /** Forget the list when the book closes. */
  dispose(): void {
    this.index.dispose();
    this.marks.dispose();
    this.state = EMPTY;
    this.loadedFor = null;
    this.pane = null;
    this.watchers.clear();
    this.closeView?.();
  }
}
