// Which table of contents the open book uses: its own, or the one the reader had Orbis build. See
// docs/design/build-table-of-contents.md.

import type { TFile } from 'obsidian';
import { type BuiltToc, giveBuiltToc, type TocBook, tocKeyOf } from '../built-toc';
import { readBuiltToc } from '../progress';
import type { BookTocItem } from '../toc-entries';
import type { ReaderContext } from './ReaderContext';

export class BookToc {
  /** The book's own table of contents, whichever is in use. */
  own: readonly BookTocItem[] = [];
  private built: BuiltToc | null = null;

  constructor(private readonly ctx: ReaderContext) {}

  /** For telling whether what was measured for a table of contents was measured for this one. */
  get key(): string | undefined {
    return this.built ? tocKeyOf(this.built) : undefined;
  }

  /** Give a book just read the table of contents built for it, if it has one. Before anything reads the book's own. */
  async apply(book: TocBook, file: TFile): Promise<void> {
    this.own = book.toc ?? [];
    this.built = null;
    // Only an EPUB's parts have paths to link to.
    const built = file.extension.toLowerCase() === 'epub' ? await readBuiltToc(this.ctx.app, file) : null;
    if (!built) return;
    if (giveBuiltToc(book, built)) this.built = built;
    this.ctx.debug(
      this.built ? 'built table of contents in use' : 'built table of contents is for another file',
      'index'
    );
  }

  reset(): void {
    this.own = [];
    this.built = null;
  }
}
