// The open book's recall list, with what it holds, adding to it from a selection, and the entry view and editor.
//
// A reader collaborator. The Look-up dialog reaches it through `RecallAccess`, and the command **Add selection to
// recall list** through the view. The rules are `recall/` and `sync/recall.ts`, and the files `recall-store.ts`.
// See docs/design/look-up-recall-list.md.

import { fake as cfiFake, parse as cfiParse, compare } from 'foliate-js/epubcfi.js';
import { type EventRef, Notice, normalizePath, type TFile } from 'obsidian';
import { askToConfirm, confirmThen } from '../../ConfirmModal';
import { t } from '../../i18n';
import type { Note } from '../../progress';
import {
  addedSentences,
  asBlankFrom,
  type BlankSentence,
  blankParts,
  blankSentences,
} from '../../recall/blank-sentences';
import { type CardRules, cardsFor, dueEntries } from '../../recall/cards';
import {
  DEFAULT_RECALL_SETTINGS,
  findSame,
  kindOf,
  plainWords,
  type RecallEntry,
  rangesOverlap,
  rangeWithin,
} from '../../recall/recall-entry';
import { searchKey } from '../../recall/recall-index';
import { cardsAllowed } from '../../recall/recall-settings';
import {
  addRecallReviews,
  deleteRecallEntry,
  deleteRecallSet,
  RECALL_CHANGED_EVENT,
  readRecall,
  saveRecallEntries,
  saveRecallEntry,
  saveRecallSet,
} from '../../recall/recall-store';
import { statusOf } from '../../recall/schedule';
import { asDeckTag } from '../../recall/sr-export';
import type { OrbisPluginSettings } from '../../settings';
import type { RecallState } from '../../sync/recall';
import type { TocItemLike } from '../../toc-utils';
import { type ChaptersAt, inChapter } from '../chapters-at';
import { LANDING_FLASH_COLOR } from '../flash-target';
import type { RawSection } from '../foliate-view';
import type { Dictionaries, DictionaryResult } from '../lookup/DictionaryService';
import { dictionaryName } from '../lookup/DictionaryService';
import type { ReaderContext } from '../ReaderContext';
import { getReadingUnits } from '../tts/tts-blocks';
import { contextAround, type EntryContext } from './entry-context';
import { newRecallEntry, ownRecallEntry, type RecallHit, type RecallPlace, sentenceAround } from './new-entry';
import { openRecallEntryEditor } from './RecallEntryEditor';
import { openRecallEntryView } from './RecallEntryView';
import { openRecallExport } from './RecallExportModal';
import { RecallIndex, type RecallIndexHost } from './RecallIndex';
import { type RecallSectionKey, renderRecallList } from './RecallListPane';
import { RECALL_SHOWN_EVENT, RecallMarks, recallShown, setRecallShown } from './RecallMarks';
import { openNewRecallEntry } from './RecallNewEntry';
import { openRecallReview } from './RecallReviewDialog';
import { openRecallMenu } from './recall-menu';

/** What the Look-up dialog needs of the recall list. */
export interface RecallAccess {
  /** Is the recall list turned on? Off, the Look-up dialog has no recall button. */
  readonly enabled: boolean;
  /** The entry the selection is the same thing as, or null. `headword` is the dictionary form that answered. */
  find(term: string, place: RecallPlace, headword?: string): Promise<RecallEntry | null>;
  /** Save a new entry from the selection and what the dictionaries said. */
  add(term: string, place: RecallPlace, hits: readonly DictionaryResult[]): Promise<RecallEntry>;
  /**
   * Open the entry view, for an entry already in the list. `onChanged` runs after a save or a delete, from the view or
   * the editor its Edit opens. `onLeft` runs when **Go to** or **Find all** takes the reader into the book, so a dialog
   * the view was opened from can close too. Closing it any other way comes back to that dialog. `place` is where the
   * reader selected it, which the view offers as a sentence for **Fill in the blank** when it is somewhere else.
   */
  openEntry(entry: RecallEntry, onChanged: () => void, onLeft?: () => void, place?: RecallPlace): void;
  /** Open the entry editor, for an entry just added that needs finishing. `onChanged` runs after a save or a delete. */
  openEditor(entry: RecallEntry, onChanged: () => void): void;
}

/** What only this collaborator, and the index it owns, need of the view. */
export interface RecallHost extends RecallIndexHost {
  registerEvent(ref: EventRef): void;
  /** The book's contents, which name the Recall list tab's chapter headers. */
  readonly tocItems: readonly TocItemLike[];
  /** The book's title, which names the exported note and its deck. */
  bookTitle(): string;
}

/** Book search, as **Find all** uses it: a list of places shown as its results. See `SearchController.showPlaces`. */
export interface PlaceFinder {
  showPlaces(
    query: string,
    places: readonly { cfi: string; excerpt: string; chapterTitle: string; chapterHref: string }[]
  ): void;
}

/** What the recall list holds at a mark or a note: the entry that is its text, and the entries inside it. */
export interface RecallAtMark {
  own: RecallEntry | null;
  inside: RecallEntry[];
}

/** How much of an entry's text a menu item shows. */
const MENU_CHARS = 40;

function clipped(text: string): string {
  return text.length > MENU_CHARS ? `${text.slice(0, MENU_CHARS)}…` : text;
}

/** The words of `text`, lower-cased, one space apart, so a phrase can be looked for in a passage's words. */
function wordsOf(text: string): string {
  return ` ${text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .join(' ')} `;
}

/**
 * Where the entries last selected for a review are kept on this device, with the book's path after it. The value
 * keeps the feature's first name, so a device that already has a list keeps it.
 */
const LAST_SELECTED_KEY = 'orbis-recall-chosen';

const EMPTY: RecallState = { entries: [], settings: { ...DEFAULT_RECALL_SETTINGS }, reviews: [], sets: [] };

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
    private readonly search: PlaceFinder,
    /** The book's annotation notes, one of which may be on an entry's own text. See `noteOn`. */
    private readonly notes: () => readonly Note[],
    /** The review's setting: which kinds of card it shows. */
    private readonly settings: () => Pick<
      OrbisPluginSettings,
      | 'recallEnabled'
      | 'recallCards'
      | 'recallBlankFrom'
      | 'recallShuffleAll'
      | 'recallExportSameFolderAsBook'
      | 'recallExportFolder'
      | 'recallDeckTag'
    >,
    /** Keep the plugin's settings, after the review's start page changes **Shuffle all the cards** in them. */
    private readonly saveSettings: () => Promise<void>
  ) {
    this.index = new RecallIndex(ctx, host, () => {
      this.paintPane();
      this.marks.refresh();
      for (const changed of this.watchers) changed();
    });
    this.marks = new RecallMarks(ctx, {
      enabled: () => this.enabled,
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

  /** Is the recall list turned on? Off, nothing is read, searched for, drawn or offered. See `setEnabled`. */
  get enabled(): boolean {
    return this.settings().recallEnabled === true;
  }

  /**
   * The recall list was turned on or off, here or on another device. On, the book's list is read and searched for as
   * when a book opens. Off, the search stops, the entries drawn in the book go and the entry view closes. The files
   * are kept. The Navigator's tab is the view's to hide (`OrbisReaderView.applyRecallEnabled`).
   */
  setEnabled(on: boolean): void {
    if (on) {
      void this.current();
      return;
    }
    this.index.dispose();
    this.state = EMPTY;
    this.loadedFor = null;
    this.watchers.clear();
    this.closeView?.();
    this.marks.refresh();
  }

  /** The book's recall list, read if this book has not been read yet. Null when no book is open or it is off. */
  private async current(): Promise<{ book: TFile; state: RecallState } | null> {
    const book = this.ctx.currentFile;
    if (!book || !this.enabled) return null;
    if (this.loadedFor !== normalizePath(book.path)) await this.read(book);
    return { book, state: this.state };
  }

  private async read(book: TFile | null): Promise<void> {
    if (!book || !this.enabled) return;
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

  /** Where each entry was saved from. None while the recall list is off. */
  async sources(): Promise<RecallEntry['source'][]> {
    return (await this.current())?.state.entries.map((e) => e.source) ?? [];
  }

  /** Put each entry in the chapter looked up for it, after the table of contents changed (`BookToc`). */
  async refile(chapters: ChaptersAt): Promise<void> {
    const open = await this.current();
    const moved = (open?.state.entries ?? []).flatMap((e) => {
      const source = inChapter(e.source, e.source.cfiRange, chapters);
      return source === e.source ? [] : [{ ...e, source }];
    });
    if (open && moved.length) this.setState(await saveRecallEntries(this.ctx.app, open.book, moved));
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
      status: (entry) =>
        cardsFor(entry, this.rules()).length ? statusOf(entry.id, this.state.reviews, Date.now()) : null,
      open: (entry) => this.openEntry(entry, () => {}),
      finish: (entry) => this.openEditor(entry, () => {}),
      showInBook: (entry) => {
        this.showInBook(entry.source.cfiRange);
        pane.navigated();
      },
      remove: (entry) => this.confirmDelete(entry),
      due: this.dueCount(),
      review: () => void this.review(),
      newEntry: () => this.newEntry(),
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
   * What decides each entry's cards: the kinds the settings allow, and the sentences **Fill in the blank** may use. Those
   * are the ones the reader picked and, unless the entry or the settings say otherwise, the book's search's sentences
   * before the furthest of them.
   */
  private rules(): CardRules {
    const settings = this.settings();
    return {
      allowed: cardsAllowed(settings.recallCards),
      sentences: (entry) =>
        blankSentences(entry, this.index.placesOf(entry), asBlankFrom(settings.recallBlankFrom, 'furthest')),
      entries: this.state.entries,
    };
  }

  /** How many of the book's entries are due for review now. */
  dueCount(): number {
    return dueEntries(this.state.entries, this.state.reviews, Date.now(), this.rules()).length;
  }

  /** Does the book have an entry with a card to review, due or not? */
  canReview(): boolean {
    const rules = this.rules();
    return this.state.entries.some((e) => cardsFor(e, rules).length > 0);
  }

  /** Does the book have an entry? What **Export recall list** asks before it is offered. */
  hasEntries(): boolean {
    return this.state.entries.length > 0;
  }

  /**
   * **Export recall list**: the book's entries as a note of cards for the Spaced Repetition plugin, in a dialog like
   * Save as PDF. The entries it writes are marked, so a later export adds only new ones. See `RecallExportModal.ts`.
   */
  async exportList(): Promise<void> {
    const open = await this.current();
    if (!open) return;
    const { book, state } = open;
    const settings = this.settings();
    openRecallExport({
      app: this.ctx.app,
      host: this.ctx,
      book,
      title: this.host.bookTitle() || book.basename,
      entries: state.entries,
      toc: this.host.tocItems ?? [],
      cards: {
        // The sentences the reader chose, without the book's search: a card written once is not written again, so
        // one whose sentence changed with the search would be a card the note never gets. The book's entries are
        // Multiple choice's wrong meanings.
        rules: {
          allowed: cardsAllowed(settings.recallCards),
          sentences: (e) => blankSentences(e, null, 'chosen'),
          entries: state.entries,
        },
        dictionaryLabel: (id) => this.dictionaryLabel(id),
      },
      deckTag: asDeckTag(settings.recallDeckTag),
      folder:
        settings.recallExportSameFolderAsBook !== false
          ? (book.parent?.path ?? '/')
          : settings.recallExportFolder || '/',
      markExported: async (entries) => {
        const saved = await saveRecallEntries(this.ctx.app, book, entries);
        if (this.ctx.currentFile === book) this.setState(saved);
      },
    });
  }

  /**
   * **Review**: a dialog over the book, opening on the start page, **Due today**, **All entries** or
   * **Select entries**. The answers are saved at the end of each review, or when it is closed.
   */
  async review(): Promise<void> {
    const open = await this.current();
    if (!open) return;
    const { book, state } = open;
    // The entries last selected, for each book on each device, since they change every time the reader selects.
    const lastSelectedKey = `${LAST_SELECTED_KEY}:${book.path}`;
    openRecallReview(this.ctx, {
      entries: state.entries,
      reviews: state.reviews,
      rules: this.rules(),
      shuffleAll: this.settings().recallShuffleAll === true,
      setShuffleAll: (on) => {
        // The plugin's own settings object, so the change is what `saveSettings` keeps and syncs.
        this.settings().recallShuffleAll = on;
        this.saveSettings().catch((err: unknown) => this.saveFailed(err));
      },
      toc: this.host.tocItems ?? [],
      dictionaryLabel: (id) => this.dictionaryLabel(id),
      save: (answers) => {
        addRecallReviews(this.ctx.app, book, answers).then(
          (saved) => {
            if (this.ctx.currentFile === book) this.setState(saved);
          },
          (err: unknown) => this.saveFailed(err)
        );
      },
      lastSelected: () => {
        try {
          const ids: unknown = JSON.parse(String(this.ctx.app.loadLocalStorage(lastSelectedKey) ?? '[]'));
          return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
        } catch {
          return [];
        }
      },
      setLastSelected: (ids) => this.ctx.app.saveLocalStorage(lastSelectedKey, JSON.stringify(ids)),
      context: (cfi) => this.contextOf(cfi),
      sets: state.sets,
      newSetId: () => crypto.randomUUID(),
      saveSet: async (set) => {
        const saved = await saveRecallSet(this.ctx.app, book, set);
        if (this.ctx.currentFile === book) this.setState(saved);
        return saved.sets;
      },
      // Asked here, as deleting an entry is, so the question looks the same. Null when the reader says no.
      deleteSet: async (set) => {
        const ok = await askToConfirm(this.ctx.app, {
          title: t('recall.set_delete_title'),
          message: t('recall.set_delete_named', { name: set.name }),
          confirmText: t('action.delete'),
        });
        if (!ok) return null;
        const saved = await deleteRecallSet(this.ctx.app, book, set.id);
        if (this.ctx.currentFile === book) this.setState(saved);
        return saved.sets;
      },
      // The entry view without Go to or Find all, which would leave the review. After a change, the book's entries
      // and sets as they now are.
      openEntry: (entry, changed) =>
        this.openEntry(
          entry,
          () => changed({ entries: this.state.entries, sets: this.state.sets }),
          undefined,
          undefined,
          true
        ),
      failed: (err) => this.saveFailed(err),
    });
  }

  /**
   * The book's paragraph around `cfi`, read from its chapter as a document of its own, so it is found whichever chapter
   * is on screen. Null when it cannot be read.
   */
  private async contextOf(cfi: string): Promise<EntryContext | null> {
    try {
      const at = this.ctx.foliateView?.resolveNavigation(cfi);
      if (!at) return null;
      const section = (this.ctx.bookSections as unknown as RawSection[])[at.index];
      const doc = await section?.createDocument?.();
      const range = doc ? at.anchor(doc) : null;
      return range && 'startContainer' in range ? contextAround(range) : null;
    } catch {
      return null;
    }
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
    return { ...this.placeAt(place.cfiRange), sentence };
  }

  /**
   * The chapter `cfi` is in: the contents entry it is under when its section is laid out, as Saved from has it, and
   * otherwise its section's chapter, as book search heads a result. Empty when the CFI cannot be read.
   */
  private chapterAt(cfi: string): string {
    const label = this.ctx.tocEntryAt(cfi)?.label;
    if (label) return label;
    try {
      const parsed = cfiParse(cfi);
      const first = Array.isArray(parsed) ? parsed[0] : parsed.parent[0];
      const index = first ? cfiFake.toIndex(first) : Number.NaN;
      return Number.isInteger(index) && index >= 0 ? this.ctx.chapterDisplayForSection(index) : '';
    } catch {
      return '';
    }
  }

  /** Where `cfi` is: the place, and the heading, location and page a note carries. */
  private placeAt(cfi: string): Omit<RecallEntry['source'], 'selectedText' | 'sentence'> {
    // The heading the place is under, as a note has it. See `toc-entry.ts`.
    const entry = this.ctx.tocEntryAt(cfi);
    const loc = this.ctx.getLocForCfi(cfi) ?? undefined;
    const page = this.ctx.pageForCfi(cfi)?.label;
    return {
      cfiRange: cfi,
      ...(entry?.label ? { chapter: entry.label } : {}),
      ...(entry?.href ? { chapterHref: entry.href } : {}),
      ...(loc !== undefined ? { loc } : {}),
      ...(page ? { page } : {}),
    };
  }

  /**
   * **New entry**: the new-entry editor, for an entry made from scratch at the page the reader is on. A word already
   * in the list is not made again: its entry opens instead, with a Notice saying so.
   */
  newEntry(): void {
    const book = this.ctx.currentFile;
    const cfi = this.ctx.lastLocationCfi;
    if (!book || !cfi) return;
    openNewRecallEntry(this.ctx, {
      dictionaryLabel: (id) => this.dictionaryLabel(id),
      lookUp: async (word) => {
        const hits = hitsOf(await this.define(word));
        return {
          headword: hits[0]?.headword,
          senses: hits.flatMap((h) => h.senses.map((s) => ({ dictionary: h.dictionary, ...s }))),
        };
      },
      save: async (draft) => {
        const entry = ownRecallEntry(draft, this.placeAt(cfi), crypto.randomUUID(), Date.now());
        const state = (await this.current())?.state ?? this.state;
        const same =
          entry.kind === 'term'
            ? findSame(state.entries, {
                kind: 'term',
                headword: entry.headword,
                selectedText: entry.text,
                cfiRange: cfi,
              })
            : null;
        if (same) {
          new Notice(t('recall.already_in_list', { text: same.text }));
          window.setTimeout(() => this.openEntry(same, () => {}), 0);
          return;
        }
        this.setState(await saveRecallEntry(this.ctx.app, book, entry));
        this.ctx.debug(`recall: made "${entry.text}" (${entry.kind}) from scratch`, 'annot');
      },
      failed: (err) => this.saveFailed(err),
    });
  }

  /**
   * **Add or edit recall entry for selection**, from the keyboard. It does what the Look-up button does, without the
   * dialog. It asks the dictionaries itself. A selection already in the list opens its entry's view instead.
   *
   * **An entry no dictionary answered opens the editor once saved.** A word then has no definition until the reader
   * writes one, and a passage, which the dictionaries are not asked about, has no question. A word a dictionary
   * answered is complete as it is, and a Notice says it was added.
   */
  async addSelection(term: string, place: RecallPlace, onLeft?: () => void): Promise<void> {
    // A passage keeps no definitions, so the dictionaries are not asked about one.
    const hits = kindOf(term) === 'term' ? await this.define(term) : [];
    const existing = await this.find(term, place, hits[0]?.headword);
    if (existing) {
      this.openEntry(existing, () => {}, onLeft, place);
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

  /**
   * Where an entry is in the book: every place a word was found, or where it was saved until then and for a passage.
   */
  private placesIn(entry: RecallEntry): string[] {
    const found = entry.kind === 'passage' ? null : this.index.placesOf(entry);
    return found?.length ? found.map((p) => p.cfi) : [entry.source.cfiRange];
  }

  /**
   * The entry that is the text on `cfiRange`: the same thing as the text, as a selection of it would find (`findSame`),
   * or a word or phrase found at exactly this place, whose dictionary form the text may not be.
   */
  private ownAt(cfiRange: string, text: string): RecallEntry | null {
    const entries = this.state.entries;
    const kind = kindOf(text);
    const same = (cfi: string): boolean => rangeWithin(cfi, cfiRange) && rangeWithin(cfiRange, cfi);
    return (
      findSame(entries, { kind, selectedText: text, cfiRange }) ??
      (kind === 'term' ? (entries.find((e) => e.kind === 'term' && this.placesIn(e).some(same)) ?? null) : null)
    );
  }

  /**
   * The text of each note whose own entry is `entry`, as the **Recall** button in Note View would find it, for the
   * editor's **From your note**. However the editor was opened.
   */
  private notesOn(entry: RecallEntry): string[] {
    return this.notes()
      .filter((n) => n.text?.trim() && n.selectedText?.trim())
      .filter((n) => this.ownAt(n.cfiRange, n.selectedText?.trim() ?? '') === entry)
      .map((n) => n.text.trim());
  }

  /**
   * What the recall list holds at the mark or note on `cfiRange`, whose text is `text`, for its **Recall** button.
   *
   * - **Its own entry**, as `ownAt` finds it.
   * - **The entries inside it** are those with a place inside it, other than its own: dotted words in a highlighted
   *   passage, most often. In the order they come in the book. A word the book has not been searched for yet counts
   *   when its words are in the text, as the search will find them there.
   */
  recallAt(cfiRange: string, text: string): RecallAtMark {
    const entries = this.state.entries;
    const own = this.ownAt(cfiRange, text);
    const inside: { entry: RecallEntry; at: string }[] = [];
    const words = wordsOf(text);
    for (const entry of entries) {
      if (entry === own) continue;
      const at = this.placesIn(entry).find((cfi) => rangeWithin(cfi, cfiRange));
      if (at) inside.push({ entry, at });
      else if (
        entry.kind === 'term' &&
        !this.index.placesOf(entry) &&
        words.includes(wordsOf(plainWords(entry.text)))
      ) {
        inside.push({ entry, at: cfiRange });
      }
    }
    inside.sort((a, b) => {
      try {
        return compare(a.at, b.at);
      } catch {
        return 0;
      }
    });
    return { own, inside: inside.map((i) => i.entry) };
  }

  /**
   * The **Recall** button on a mark or a note, pressed. With no entries inside the text, it opens the text's own entry,
   * or adds one, as **Add or edit recall entry for selection** does. With entries inside, a short menu by `anchor`, the
   * button, lists them, then offers to open or add the text's own. `onLeft` runs when the reader goes into the book
   * from an entry, so a dialog it was pressed in can close too.
   */
  pressRecall(cfiRange: string, text: string, anchor: DOMRect, onLeft?: () => void): void {
    const { own, inside } = this.recallAt(cfiRange, text);
    const open = (entry: RecallEntry): void => this.openEntry(entry, () => {}, onLeft);
    const add = (): void => {
      const range = this.marks.rangeOf(cfiRange);
      if (range) void this.addSelection(text, { range, cfiRange }, onLeft);
      else new Notice(t('recall.save_failed'));
    };
    if (!inside.length) {
      if (own) open(own);
      else add();
      return;
    }
    const passage = kindOf(text) === 'passage';
    const label = own
      ? passage
        ? t('recall.menu_open_passage')
        : t('recall.menu_open_named', { text: clipped(text) })
      : passage
        ? t('recall.menu_add_passage')
        : t('recall.menu_add_named', { text: clipped(text) });
    openRecallMenu(this.ctx, anchor, { inside, open, last: { label, run: () => (own ? open(own) : add()) } });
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

  /** As `RecallAccess.openEntry`, and with `stay`, for the review dialog, without **Go to** or **Find all**. */
  openEntry(entry: RecallEntry, onChanged: () => void, onLeft?: () => void, place?: RecallPlace, stay = false): void {
    const book = this.ctx.currentFile;
    if (!book) return;
    const offered = place ? this.sentenceAt(entry, place) : null;
    /** The entry as saved now, since **This sentence**'s **Add** may have saved it since the view opened. */
    const latest = (): RecallEntry => this.state.entries.find((e) => e.id === entry.id) ?? entry;
    this.closeView?.();
    const close = openRecallEntryView(
      this.ctx,
      {
        dictionaryLabel: (id) => this.dictionaryLabel(id),
        edit: () => this.openEditor(latest(), onChanged),
        remove: (deleted) =>
          this.confirmDelete(entry, () => {
            deleted();
            onChanged();
          }),
        // Whatever opened the view closes first, so nothing is left over the place it goes to.
        showInBook: stay
          ? undefined
          : (cfi) => {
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
        findAll: stay
          ? undefined
          : () => {
              onLeft?.();
              this.findAll(entry);
            },
        addSentence: offered
          ? {
              sentence: offered.sentence,
              add: async () => {
                const now = latest();
                const sentences = [...addedSentences(now), offered];
                this.setState(await saveRecallEntry(this.ctx.app, book, { ...now, sentences }));
                onChanged();
              },
            }
          : null,
        closed: () => {
          if (this.closeView === close) this.closeView = null;
        },
      },
      entry
    );
    this.closeView = close;
  }

  /**
   * The sentence at `place`, for the entry view's **This sentence**, or null when there is nothing to add: a
   * passage, **Fill in the blank** turned off, the place the entry was saved, a sentence it already has, or one where
   * the words would be most of it.
   */
  private sentenceAt(entry: RecallEntry, place: RecallPlace): BlankSentence | null {
    if (entry.kind !== 'term' || !cardsAllowed(this.settings().recallCards)('blank')) return null;
    if (rangesOverlap(place.cfiRange, entry.source.cfiRange)) return null;
    const doc = place.range.startContainer.ownerDocument;
    const sentence = (doc ? sentenceAround(getReadingUnits(doc), place.range) : '').replace(/\s+/g, ' ').trim();
    const words = place.range.toString().replace(/\s+/g, ' ').trim();
    if (!blankParts(sentence, words)) return null;
    const same = (other: string) => other.replace(/\s+/g, ' ').trim().toLowerCase() === sentence.toLowerCase();
    const has = [{ cfi: entry.source.cfiRange, sentence: entry.source.sentence }, ...addedSentences(entry)];
    if (has.some((s) => same(s.sentence) || rangesOverlap(s.cfi, place.cfiRange))) return null;
    return { cfi: place.cfiRange, sentence, words };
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
        rules: this.rules(),
        blankFrom: asBlankFrom(this.settings().recallBlankFrom, 'furthest'),
        chapterAt: (cfi) => this.chapterAt(cfi),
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
      entry,
      this.notesOn(entry)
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
