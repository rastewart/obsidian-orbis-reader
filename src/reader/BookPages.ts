// The questions the reader asks of a book's page numbers, answered from the location index's pages.
//
// See docs/design/page-numbers.md. The index finds where each page starts (`page-index`, `LocationIndex`); this
// answers from it: whether the book has page numbers, the page at a position, "of N", a chapter's pages, and the page
// a contents entry begins on. Kept out of `LocationIndex`, which only builds and holds the data.
//
// **A chapter's pages are found by characters**, the same counts chapter locations use (`chapterStartLoc`): the
// characters before the chapter's start, and before the next one's. The page at a position is found by CFI
// (`pageAtCfi`), as the location at a position is.

import { parseGoToInput } from '../goto-parser';
import {
  chapterPageSpan,
  type PageStart,
  type PageTarget,
  pageAtCfi,
  pageAtChar,
  pageDestination,
  pageTotal,
} from './page-index';
import { PageBreakMarkers } from './page-markers';

/** What the answers are read from: the location index. */
export interface PageSource {
  readonly isReady: boolean;
  readonly pages: readonly PageStart[];
  readonly sectionCharCounts: readonly number[];
  readonly anchorCharOffsets: ReadonlyMap<string, number>;
  readonly totalBookChars: number;
  hrefToSectionIndex(href: string): number;
  /** The page list by section, which the page breaks in the text are drawn from — before the index is up. */
  pageTargets(): Map<number, PageTarget[]>;
}

/** A span of pages, as indexes into the book's pages. */
export type PageSpan = { first: number; last: number };

export class BookPages {
  /** The page breaks in the text (`page-markers`), drawn as each section's styles are applied. */
  readonly breaks: PageBreakMarkers;

  constructor(private readonly index: PageSource) {
    this.breaks = new PageBreakMarkers(() => index.pageTargets());
  }

  /** The book's pages, in reading order; empty without page numbers. */
  get list(): readonly PageStart[] {
    return this.has ? this.index.pages : [];
  }

  /** Whether the book has page numbers: a page list with at least one target in the book. False until the index is up. */
  get has(): boolean {
    return this.index.isReady && this.index.pages.length > 0;
  }

  /**
   * The page a position is on — the last one that starts at or before it: its index among the book's pages and its
   * label. Null without page numbers, and before the first page (a cover).
   */
  at(cfi: string): { position: number; label: string } | null {
    if (!this.has) return null;
    const position = pageAtCfi(this.index.pages, cfi);
    return position === null ? null : { position, label: this.index.pages[position].label };
  }

  /** "Of N" (`pageTotal`), or null without page numbers. */
  total(): number | null {
    return this.has ? pageTotal(this.index.pages) : null;
  }

  /** A chapter's pages, from its contents entry to the next one (or the end of the book). Null for a chapter before the first page. */
  chapterSpan(href: string, nextHref: string | undefined): PageSpan | null {
    if (!this.has) return null;
    const start = this.chapterStartChar(href);
    const next = nextHref === undefined ? this.index.totalBookChars : this.chapterStartChar(nextHref);
    return start === null || next === null ? null : chapterPageSpan(this.index.pages, start, next);
  }

  /** A section's pages, for a book whose contents do not divide it into chapters. */
  sectionSpan(sIdx: number): PageSpan | null {
    if (!this.has) return null;
    const start = this.charInSection(sIdx, 0);
    const last = sIdx + 1 >= this.index.sectionCharCounts.length;
    const next = last ? this.index.totalBookChars : this.charInSection(sIdx + 1, 0);
    return start === null || next === null ? null : chapterPageSpan(this.index.pages, start, next);
  }

  /**
   * The page with a label as someone typed or linked it — exactly, then in any case, then without a `p.` in front, as
   * Go to finds one (`parseGoToInput`). Null for a label the book does not have.
   */
  find(label: string): PageStart | null {
    const pages = this.list;
    const found = parseGoToInput(
      label,
      null,
      pages.map((p) => p.label)
    );
    return found.valid && found.page !== undefined ? pages[found.page] : null;
  }

  /**
   * Where a link's `page=` goes. Nowhere yet until the index is up (`wait`). In a book with page numbers, the page with
   * that label (`find`), or `missing`. In a book without them, a location, as `page=` once meant, so an old link into
   * such a book still goes where it did, and anything that is not a location (`page=xii`) is `missing` at once rather
   * than retried until the wait gives up.
   */
  linkTarget(
    label: string
  ):
    | { kind: 'wait' }
    | { kind: 'missing' }
    | { kind: 'loc'; loc: number }
    | { kind: 'page'; destination: string | number } {
    if (!this.index.isReady) return { kind: 'wait' };
    if (!this.has) {
      const loc = Number.parseInt(label, 10);
      return loc > 0 ? { kind: 'loc', loc } : { kind: 'missing' };
    }
    const at = this.find(label);
    return at ? { kind: 'page', destination: pageDestination(at.cfi) } : { kind: 'missing' };
  }

  /** The longest page label, by characters — what the toolbar keeps room for (`widestLocLabels`). */
  longestLabel(): string | null {
    let longest: string | null = null;
    for (const { label } of this.list) if (!longest || label.length > longest.length) longest = label;
    return longest;
  }

  /** The page number a contents entry begins on, as the contents show it. */
  labelAtEntry(href: string): string | null {
    if (!this.has) return null;
    const start = this.chapterStartChar(href);
    const at = start === null ? null : pageAtChar(this.index.pages, start);
    return at === null ? null : this.index.pages[at].label;
  }

  /** Characters of the book's text before a contents entry: the sections ahead of it, and its anchor's offset. */
  private chapterStartChar(href: string): number | null {
    const sIdx = this.index.hrefToSectionIndex(href);
    return sIdx < 0 ? null : this.charInSection(sIdx, this.index.anchorCharOffsets.get(href) ?? 0);
  }

  private charInSection(sIdx: number, offset: number): number | null {
    if (sIdx >= this.index.sectionCharCounts.length) return null;
    let chars = offset;
    for (let k = 0; k < sIdx; k++) chars += this.index.sectionCharCounts[k] ?? 0;
    return chars;
  }
}
