// The open book's recall list, with what it holds, adding to it from a selection, and the entry editor.
//
// A reader collaborator. The Look-up dialog reaches it through `RecallAccess`, and the command **Add selection to
// recall list** through the view. The rules are `recall/` and `sync/recall.ts`, and the files `recall-store.ts`.
// See docs/design/look-up-recall-list.md.

import { type EventRef, Notice, normalizePath, type TFile } from 'obsidian';
import { t } from '../../i18n';
import { findSame, kindOf, type RecallEntry } from '../../recall/recall-entry';
import { deleteRecallEntry, RECALL_CHANGED_EVENT, readRecall, saveRecallEntry } from '../../recall/recall-store';
import type { RecallState } from '../../sync/recall';
import { LANDING_FLASH_COLOR } from '../flash-target';
import type { Dictionaries, DictionaryResult } from '../lookup/DictionaryService';
import { dictionaryName } from '../lookup/DictionaryService';
import type { ReaderContext } from '../ReaderContext';
import { getReadingUnits } from '../tts/tts-blocks';
import { newRecallEntry, type RecallHit, type RecallPlace, sentenceAround } from './new-entry';
import { openRecallEntryEditor } from './RecallEntryEditor';

/** What the Look-up dialog needs of the recall list. */
export interface RecallAccess {
  /** The entry the selection is the same thing as, or null. `headword` is the dictionary form that answered. */
  find(term: string, place: RecallPlace, headword?: string): Promise<RecallEntry | null>;
  /** Save a new entry from the selection and what the dictionaries said. */
  add(term: string, place: RecallPlace, hits: readonly DictionaryResult[], automatic: boolean): Promise<RecallEntry>;
  /** Is the book's switch for adding automatically on? */
  addsAutomatically(): Promise<boolean>;
  /** Open the entry editor. `onChanged` runs after a save or a delete. */
  openEditor(entry: RecallEntry, onChanged: () => void): void;
}

/** What only this collaborator needs of the view. */
export interface RecallHost {
  registerEvent(ref: EventRef): void;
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

  constructor(
    private readonly ctx: ReaderContext,
    private readonly host: RecallHost,
    private readonly dictionaries: Dictionaries
  ) {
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
    this.state = state;
    this.loadedFor = normalizePath(book.path);
  }

  async find(term: string, place: RecallPlace, headword?: string): Promise<RecallEntry | null> {
    const open = await this.current();
    if (!open) return null;
    const kind = kindOf(term);
    return findSame(open.state.entries, { kind, headword, selectedText: term, cfiRange: place.cfiRange });
  }

  async addsAutomatically(): Promise<boolean> {
    return (await this.current())?.state.settings.addAutomatically ?? false;
  }

  async add(
    term: string,
    place: RecallPlace,
    hits: readonly DictionaryResult[],
    automatic: boolean
  ): Promise<RecallEntry> {
    const open = await this.current();
    if (!open) throw new Error('no book open');
    const entry = newRecallEntry({
      id: crypto.randomUUID(),
      selectedText: term.trim().replace(/\s+/g, ' '),
      source: this.sourceOf(place),
      hits: hitsOf(hits),
      automatic,
      now: Date.now(),
    });
    this.state = await saveRecallEntry(this.ctx.app, open.book, entry);
    this.ctx.debug(
      `recall: added "${entry.text}" (${entry.kind}, ${automatic ? 'automatically' : 'pressed'})`,
      'annot'
    );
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
   * **Add selection to recall list**, from the keyboard. It does what the Look-up button does, without the dialog. It asks
   * the dictionaries itself. A selection already in the list opens its entry instead.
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
      this.openEditor(existing, () => {});
      return;
    }
    try {
      const entry = await this.add(term, place, hits, false);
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

  openEditor(entry: RecallEntry, onChanged: () => void): void {
    const book = this.ctx.currentFile;
    if (!book) return;
    openRecallEntryEditor(
      this.ctx,
      {
        dictionaryLabel: (id) => {
          const service = this.dictionaries.all.find((d) => d.source.id === id);
          return service ? dictionaryName(service.source) : id;
        },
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
          this.state = await saveRecallEntry(this.ctx.app, book, edited);
          onChanged();
        },
        remove: async () => {
          this.state = await deleteRecallEntry(this.ctx.app, book, entry.id);
          onChanged();
        },
        showInBook: (cfi) => this.showInBook(cfi),
        failed: (err) => {
          this.ctx.debug(`recall: could not save — ${String(err)}`, 'annot');
          new Notice(t('recall.save_failed'));
        },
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

  /** Forget the list when the book closes. */
  dispose(): void {
    this.state = EMPTY;
    this.loadedFor = null;
  }
}
