// Which table of contents the open book uses, its own or the one that Orbis built, and fixing it. See
// docs/design/table-of-contents-repair.md.

import { Notice, type TFile } from 'obsidian';
import { type BuiltToc, builtTocOf, giveBuiltToc, isPlaceHref, type TocBook, tocKeyOf } from '../built-toc';
import { actionButton } from '../controls';
import { FixTocModal } from '../FixTocModal';
import { findToc, missesChapters } from '../find-toc';
import type { HistoryHub } from '../history-hub';
import { t } from '../i18n';
import { readBuiltToc, saveBuiltToc } from '../progress';
import type { BookTocItem } from '../toc-entries';
import { setBusy } from '../ui-utils';
import { VIEW_TYPE_ORBIS } from '../view-types';
import type { AnnotationController } from './AnnotationController';
import type { BookmarkController } from './BookmarkController';
import { bookLinesOf, type LinkTarget } from './book-lines';
import { bookmarkLocCfi } from './bookmark-utils';
import { type ChaptersAt, chaptersAt } from './chapters-at';
import type { RawSection } from './foliate-view';
import type { LocationIndex } from './LocationIndex';
import type { ReaderContext } from './ReaderContext';
import type { ReaderPanels } from './ReaderPanels';
import type { RecallController } from './recall/RecallController';

/** What only this needs of the view. */
export interface BookTocHost {
  /** The table of contents in use. */
  readonly bookToc: readonly BookTocItem[];
  /** Open the book again where it is. */
  reopenBook(file: TFile): Promise<void>;
  /** The recording being made of the book, or null. */
  activeRunKey(): string | null;
}

interface Deps {
  index: LocationIndex;
  panels: ReaderPanels;
  annot: AnnotationController;
  bookmarks: BookmarkController;
  recall: RecallController;
  hub: HistoryHub;
}

/** Every entry's `href`, at every level. */
function hrefsOf(toc: readonly BookTocItem[]): string[] {
  return toc.flatMap((item) => [
    ...(typeof item.href === 'string' && item.href ? [item.href] : []),
    ...hrefsOf((item.subitems ?? []) as readonly BookTocItem[]),
  ]);
}

export class BookToc {
  /** The book's own table of contents, whichever is in use. */
  own: readonly BookTocItem[] = [];
  private built: BuiltToc | null = null;
  /** The book has been searched and has no chapters to find. */
  private searched = false;
  private searching = false;
  /** The book whose marks are all to be put in their chapters again, once it's open. */
  private changed: string | null = null;
  /** The book is being given another table of contents now. */
  private changing = false;

  constructor(
    private readonly ctx: ReaderContext,
    private readonly host: BookTocHost,
    private readonly deps: Deps
  ) {}

  /** For telling whether what was made for a table of contents was made for this one. */
  get key(): string | undefined {
    return this.built ? tocKeyOf(this.built) : undefined;
  }

  /** Only an EPUB's parts have paths to link to. */
  get canFix(): boolean {
    return this.ctx.currentFile?.extension.toLowerCase() === 'epub';
  }

  get canRestore(): boolean {
    return this.built !== null;
  }

  /** Give a book just read the table of contents built for it, if it has one. Before anything reads the book's own. */
  async apply(book: TocBook, file: TFile): Promise<void> {
    this.reset();
    this.own = book.toc ?? [];
    const kept = file.extension.toLowerCase() === 'epub' ? await readBuiltToc(this.ctx.app, file) : null;
    if (!kept) return;
    this.searched = !kept.entries.length && kept.sections === book.sections?.length;
    if (giveBuiltToc(book, kept)) this.built = kept;
    this.ctx.debug(`built table of contents: ${kept.entries.length} entries, in use: ${this.canRestore}`, 'index');
  }

  reset(): void {
    this.own = [];
    this.built = null;
    this.searched = false;
  }

  /** The location index is up, which is what says where the entries lead and what a mark's chapter is. */
  indexReady(): void {
    this.drawOffer();
    void this.refile();
  }

  // ── Fixing it ──────────────────────────────────────────────────────────────

  /**
   * The line and button at the top of the Contents tab, for a book whose table of contents doesn't lead to its
   * chapters, or the button at the end for going back to the book's own. Neither in any other book.
   */
  drawOffer(): void {
    const pane = this.deps.panels.contentsPaneEl;
    if (!pane) return;
    pane.querySelector('.orbis-toc-offer')?.remove();
    const restores = this.canRestore;
    if (!restores && !this.missesChapters()) return;
    const el = createDiv({ cls: 'orbis-toc-offer' });
    if (restores) {
      actionButton(el, { label: t('contents_tab.restore'), onClick: () => void this.restore() }).addClass(
        'orbis-toc-restore'
      );
      pane.append(el);
      return;
    }
    if (hrefsOf(this.own).length) el.createEl('p', { text: t('contents_tab.misses_chapters') });
    actionButton(el, { label: t('fix_toc.title'), onClick: () => void this.fix() });
    pane.prepend(el);
  }

  private missesChapters(): boolean {
    const { index } = this.deps;
    if (!this.canFix || this.searched || !index.isReady || !index.totalBookChars) return false;
    const starts = hrefsOf(this.own).flatMap((href) => {
      const at = index.chapterStartChar(href);
      return at === null ? [] : [at / index.totalBookChars];
    });
    return missesChapters(starts, index.totalBookWords);
  }

  /** Look for the book's chapters, and ask the reader to check them. */
  async fix(): Promise<void> {
    const file = this.ctx.currentFile;
    if (!file || !this.canFix || this.searching || this.isRecording(file)) return;
    this.searching = true;
    const sections = this.ctx.bookSections;
    const notice = new Notice(t('fix_toc.searching'), 0);
    const links = new Map<string, LinkTarget>();
    for (const href of hrefsOf(this.own)) {
      const target = this.ctx.foliateView?.resolveNavigation(href);
      if (target) links.set(href, target);
    }
    const { lines, leadsTo, starts } = await bookLinesOf(sections as unknown as readonly RawSection[], links).finally(
      () => {
        this.searching = false;
        notice.hide();
      }
    );
    if (this.ctx.bookSections !== sections) return; // the book was closed
    const found = findToc(lines, this.own, leadsTo, starts);
    this.ctx.debug(`fix table of contents: ${lines.length} lines, ${found?.entries.length ?? 0} found`, 'index');
    if (!found) {
      new Notice(t('fix_toc.none'));
      // Kept, so that the book isn't offered a search with nothing to find each time it's opened.
      if (!this.built && (await this.save(file, { sections: sections.length, entries: [] }))) this.searched = true;
      this.drawOffer();
      return;
    }
    const words = lines[lines.length - 1].words || 1;
    const dialog = new FixTocModal(
      this.ctx.app,
      { ...found, placeOf: (entry) => lines[entry.line].words / words },
      async (kept) => {
        const built = builtTocOf(found.entries, lines, sections, (entry) => kept.has(entry));
        if (!(await this.use(file, built))) return false;
        dialog.close(); // first, as an open dialog keeps the keyboard that the Contents tab asks for
        this.deps.panels.open('contents');
        return true;
      }
    );
    dialog.open();
  }

  /** Go back to the book's own table of contents. Its button is busy until the book is open again. */
  async restore(): Promise<void> {
    const file = this.ctx.currentFile;
    if (!file || !this.built || this.changing) return;
    const button = this.deps.panels.contentsPaneEl?.querySelector<HTMLElement>('.orbis-toc-restore');
    if (button) setBusy(button, true);
    if (await this.use(file, null)) this.deps.panels.open('contents');
    else if (button) setBusy(button, false);
  }

  /** Give the book another table of contents, and open it again in every tab it's in. False if it couldn't be. */
  private async use(file: TFile, built: BuiltToc | null): Promise<boolean> {
    if (this.changing || this.isRecording(file)) return false;
    this.changing = true;
    try {
      return await this.change(file, built);
    } finally {
      this.changing = false;
    }
  }

  private async change(file: TFile, built: BuiltToc | null): Promise<boolean> {
    const hrefs = hrefsOf(built?.entries ?? this.own);
    if (!(await this.save(file, built))) return false;
    const { hub } = this.deps;
    const { finishAt } = await hub.loadGoal(file.path);
    if (finishAt && !hrefs.includes(finishAt.href)) await hub.saveGoal(file, { finishAt: undefined });
    for (const tab of this.tabsOf(file)) await tab.reopen(file);
    return true;
  }

  /** This, for every tab the book is open in. */
  private tabsOf(file: TFile): BookToc[] {
    return this.ctx.app.workspace.getLeavesOfType(VIEW_TYPE_ORBIS).flatMap((leaf) => {
      const tab = (leaf.view as { bookContents?: BookToc }).bookContents;
      return tab?.ctx.currentFile?.path === file.path ? [tab] : [];
    });
  }

  /** Whether the book is being recorded, which opening it again would stop. The reader is told. */
  private isRecording(file: TFile): boolean {
    if (!this.tabsOf(file).some((tab) => tab.host.activeRunKey() !== null)) return false;
    new Notice(t('fix_toc.recording'));
    return true;
  }

  private async reopen(file: TFile): Promise<void> {
    this.changed = file.path;
    await this.host.reopenBook(file);
  }

  private async save(file: TFile, built: BuiltToc | null): Promise<boolean> {
    try {
      await saveBuiltToc(this.ctx.app, file, built);
      return true;
    } catch (e) {
      this.ctx.debug(`saveBuiltToc error: ${String(e)}`, 'index'); // the reader has been told (`tellSaveFailed`)
      return false;
    }
  }

  // ── The chapters of what's in the book ─────────────────────────────────────

  /**
   * Put the book's marks and recall entries in their chapters again: all of them when the table of contents has just
   * changed, and otherwise any from a device that had the other one.
   */
  private async refile(): Promise<void> {
    const view = this.ctx.foliateView;
    const all = this.changed !== null && this.changed === this.ctx.currentFile?.path;
    this.changed = null;
    if (!view || !this.canFix) return;
    const listed = new Set(hrefsOf(this.host.bookToc));
    const isStale = ({ chapterHref: href }: { chapterHref?: string }): boolean =>
      all || (!!href && !listed.has(href) && (this.canRestore || isPlaceHref(href)));
    const { annot, bookmarks, recall } = this.deps;
    const cfis = new Set([
      ...[...annot.highlights, ...annot.notes].filter(isStale).map((mark) => mark.cfiRange),
      ...bookmarks.all.filter(isStale).map(bookmarkLocCfi),
      ...(await recall.sources()).filter(isStale).map((source) => source.cfiRange),
    ]);
    if (!cfis.size) return;
    const closed = () => this.ctx.foliateView !== view;
    const sections = this.ctx.bookSections as unknown as readonly RawSection[];
    const chapters: ChaptersAt = await chaptersAt(cfis, view, sections, closed);
    if (closed()) return;
    annot.refile(chapters);
    bookmarks.refile(chapters);
    await recall.refile(chapters);
    this.ctx.debug(`chapters looked up again for ${chapters.size} of ${cfis.size} places`, 'annot');
  }
}
