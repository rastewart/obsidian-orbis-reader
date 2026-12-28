// Every place each of the open book's recall list entries appears, found once in the background and kept.
//
// A reader collaborator owned by `RecallController`. The rules are `recall/recall-index.ts`, the search
// `find-places.ts`, and the files `recall/recall-index-store.ts`. See docs/design/look-up-recall-list.md, Every
// place it appears.

import { fake as cfiFake } from 'foliate-js/epubcfi.js';
import type { TFile } from 'obsidian';
import { getOrCreateDeviceId } from '../../device-store';
import type { RecallEntry } from '../../recall/recall-entry';
import {
  type FoundPlace,
  missingKeys,
  ownResults,
  RECALL_RULES_VERSION,
  type RecallIndexResult,
  searchKey,
  usableResults,
} from '../../recall/recall-index';
import { readRecallIndexFiles, writeRecallIndexFile } from '../../recall/recall-index-store';
import type { ReaderContext } from '../ReaderContext';
import { entryAt } from '../search-utils';
import { sha256Hex } from '../tts/asset-integrity';
import { type ChapterAt, placesInDocument, wantedFor } from './find-places';

/** What only the index needs of the view. */
export interface RecallIndexHost {
  /** The open book's file as the reader read it, so hashing it needs no second read. Null before a book is open. */
  readonly bookBlob: Blob | null;
  /** Which built table of contents the book uses (`tocKeyOf`), or undefined for its own. */
  readonly tocKey: string | undefined;
}

type RawSection = { cfi?: string; createDocument?(): Promise<Document> };

/**
 * How long after the book opens before the first search, so it does not compete with the first pages. Results already
 * saved are read without waiting.
 */
const START_DELAY_MS = 3000;
/** How long after the last new result before this device's file is saved, so a run of new entries is one write. */
const SAVE_DELAY_MS = 10_000;

/** Wait for the main thread to be idle, so a section is searched between page turns, never during one. */
function idle(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window.requestIdleCallback === 'function')
      window.requestIdleCallback(() => resolve(), { timeout: 2000 });
    else window.setTimeout(resolve, 50);
  });
}

export class RecallIndex {
  /** The book the results are for. A different book starts afresh. */
  private book: TFile | null = null;
  private hash: Promise<string | null> | null = null;
  private entries: readonly RecallEntry[] = [];
  /** Every usable result, from every device's file and from this device's searches since it last saved. */
  private known = new Map<string, FoundPlace[]>();
  /** This device's file as last read or written. */
  private own: RecallIndexResult[] = [];
  /** Found since this device last saved. */
  private found: RecallIndexResult[] = [];
  private running = false;
  private again = false;
  private startAt = 0;
  private saveTimer: number | null = null;
  /** Bumped when the book changes or closes, so a search under way stops. */
  private generation = 0;

  constructor(
    private readonly ctx: ReaderContext,
    private readonly host: RecallIndexHost,
    /** Called when results arrive, so what shows them can redraw. */
    private readonly onFound: () => void
  ) {}

  /** The places an entry appears, in reading order, or null for a passage and while it has not been searched for. */
  placesOf(entry: RecallEntry): FoundPlace[] | null {
    const key = searchKey(entry);
    return key ? (this.known.get(key) ?? null) : null;
  }

  /** The book's entries, as they now are. Any that no device has searched for are searched for in the background. */
  update(book: TFile, entries: readonly RecallEntry[]): void {
    if (this.book?.path !== book.path) {
      this.flush();
      this.reset();
      this.book = book;
      this.startAt = Date.now() + START_DELAY_MS;
    }
    this.entries = entries;
    void this.run();
  }

  /** One search at a time. A change while one runs is searched for once it ends. */
  private async run(): Promise<void> {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.again = false;
        await this.pass();
      } while (this.again);
    } catch (err) {
      this.ctx.debug(`recall index: ${String(err)}`, 'annot');
    } finally {
      this.running = false;
    }
  }

  private async pass(): Promise<void> {
    const generation = this.generation;
    const book = this.book;
    if (!book || !this.entries.some((e) => searchKey(e))) return;
    const hash = await this.hashOf(book);
    if (!hash || generation !== this.generation) return;

    // Every device's file each time, so results another device sent are used rather than searched for again.
    const files = await readRecallIndexFiles(this.ctx.app, book.path);
    if (generation !== this.generation) return;
    const me = getOrCreateDeviceId(this.ctx.app);
    this.own = files.find((f) => f.device === me)?.results ?? [];
    this.known = usableResults(files, hash);
    for (const result of this.found) this.known.set(result.key, result.places);
    const missing = missingKeys(this.entries, this.known);
    // Results may have arrived from another device, or an entry's words changed back to some already found.
    this.onFound();
    if (!missing.length) {
      if (this.ownHasUnused()) this.scheduleSave();
      return;
    }

    // What is saved is read at once. Only searching waits for the first pages.
    const wait = this.startAt - Date.now();
    if (wait > 0) await new Promise((r) => window.setTimeout(r, wait));
    if (generation !== this.generation) return;
    const started = Date.now();
    const wanted = wantedFor(missing);
    const places = new Map<string, FoundPlace[]>(missing.map((k) => [k, []]));
    const sections = this.ctx.bookSections as unknown as RawSection[];
    for (let i = 0; i < sections.length; i++) {
      const section = sections[i];
      if (!section.createDocument) continue;
      await idle();
      if (generation !== this.generation) return;
      try {
        const doc = await section.createDocument();
        const chapterAt = this.chapters(i, doc);
        for (const [key, list] of placesInDocument(doc, section.cfi ?? cfiFake.fromIndex(i), wanted, chapterAt)) {
          places.get(key)?.push(...list);
        }
      } catch (err) {
        this.ctx.debug(`recall index: section ${i} — ${String(err)}`, 'annot');
      }
    }
    if (generation !== this.generation) return;
    for (const [key, list] of places) {
      this.found.push({ key, rules: RECALL_RULES_VERSION, hash, places: list });
      this.known.set(key, list);
    }
    this.ctx.debug(
      `recall index: searched ${missing.length} in ${sections.length} sections, ${Date.now() - started}ms`,
      'annot'
    );
    this.onFound();
    this.scheduleSave();
  }

  /**
   * The chapter each place in section `i` falls under, as book search heads its results: the contents entry the
   * place is in, and otherwise the section's own chapter.
   */
  private chapters(i: number, doc: Document): ChapterAt {
    const entries = this.ctx.contentsEntriesInSection(i);
    const chapter = this.ctx.chapterDisplayForSection(i);
    const chapterHref = this.ctx.exactHrefForSection(i) || `section:${i}`;
    return (node, offset) => {
      const entry = entries.length ? entryAt(doc, node, offset, entries) : null;
      const label = entry?.label ?? chapter;
      return { ...(label ? { chapter: label } : {}), chapterHref: entry?.href ?? chapterHref };
    };
  }

  /**
   * The SHA-256 hash of the book file, and which table of contents it uses when that isn't its own. Made once per book
   * from the bytes the reader already read. Null if the book cannot be read, in which case nothing is searched for.
   */
  private hashOf(book: TFile): Promise<string | null> {
    this.hash ??= (async () => {
      try {
        const blob = this.ctx.currentFile === book ? this.host.bookBlob : null;
        const bytes = blob ? await blob.arrayBuffer() : await this.ctx.app.vault.adapter.readBinary(book.path);
        const hash = await sha256Hex(bytes);
        // The places found name their chapters, so another table of contents needs them found again.
        return this.host.tocKey ? `${hash}-${this.host.tocKey}` : hash;
      } catch (err) {
        this.ctx.debug(`recall index: could not hash the book — ${String(err)}`, 'annot');
        return null;
      }
    })();
    return this.hash;
  }

  /** Does this device's file hold results no entry uses now? They are dropped at the next save. */
  private ownHasUnused(): boolean {
    const live = this.liveKeys();
    return this.own.some((r) => !live.has(r.key));
  }

  private liveKeys(): Set<string> {
    return new Set(this.entries.map(searchKey).filter((k): k is string => !!k));
  }

  private scheduleSave(): void {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.saveTimer = null;
      void this.save();
    }, SAVE_DELAY_MS);
  }

  /**
   * Write this device's file: its own results that some entry uses, with what it found since it last saved.
   *
   * **Everything it writes is taken before it waits**, so a book closing or changing while it saves cannot empty it.
   */
  private async save(): Promise<void> {
    const book = this.book;
    const pending = this.hash;
    const own = this.own;
    const found = this.found;
    const live = this.liveKeys();
    if (!book || !pending) return;
    const hash = await pending;
    if (!hash) return;
    const results = ownResults(own, found, live, hash);
    try {
      await writeRecallIndexFile(this.ctx.app, book, results);
      if (book !== this.book) return;
      this.own = results;
      this.found = this.found.filter((r) => !found.includes(r));
    } catch (err) {
      this.ctx.debug(`recall index: could not save — ${String(err)}`, 'annot');
    }
  }

  /** Save now, if a save is waiting: the book is closing. */
  private flush(): void {
    if (this.saveTimer === null) return;
    window.clearTimeout(this.saveTimer);
    this.saveTimer = null;
    void this.save();
  }

  private reset(): void {
    this.generation++;
    this.book = null;
    this.hash = null;
    this.entries = [];
    this.known = new Map();
    this.own = [];
    this.found = [];
  }

  /** The book closed: save what is waiting, and stop any search. */
  dispose(): void {
    this.flush();
    this.reset();
  }
}
