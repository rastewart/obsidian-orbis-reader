// The questions the reader asks of a book's page numbers — here, finding a page by the label a link or Go to gives.
// See src/reader/BookPages.ts.

import { describe, expect, it } from 'vitest';
import { BookPages, type PageSource } from '../reader/BookPages';
import type { PageStart } from '../reader/page-index';

function pagesOf(labels: string[], ready = true): BookPages {
  const pages: PageStart[] = labels.map((label, i) => ({
    label,
    cfi: `epubcfi(/6/${2 * i + 2}!/4/2/1:0)`,
    char: i * 10,
  }));
  const source: PageSource = {
    isReady: ready,
    pages,
    sectionCharCounts: [],
    anchorCharOffsets: new Map(),
    totalBookChars: 0,
    hrefToSectionIndex: () => -1,
    pageTargets: () => new Map(),
  };
  return new BookPages(source);
}

describe('BookPages.find', () => {
  it('finds a page by its label, in any case, and as a citation writes it', () => {
    const book = pagesOf(['i', 'xii', '1', '12', '[42]']);
    expect(book.find('12')?.label).toBe('12');
    expect(book.find('XII')?.label).toBe('xii');
    expect(book.find('p. 12')?.label).toBe('12');
    expect(book.find('[42]')?.label).toBe('[42]');
  });

  it('finds nothing for a page the book does not have, or before the index is up', () => {
    expect(pagesOf(['1', '2']).find('17')).toBeNull();
    expect(pagesOf(['1', '2']).find('34%')).toBeNull();
    expect(pagesOf(['1', '2'], false).find('1')).toBeNull();
  });
});

describe('BookPages.linkTarget', () => {
  it('goes to a page by its label, and says so when the book has no such page', () => {
    const book = pagesOf(['xii', '1', '12']);
    expect(book.linkTarget('12')).toEqual({ kind: 'page', destination: 'epubcfi(/6/6!/4/2/1:0)' });
    expect(book.linkTarget('17')).toEqual({ kind: 'missing' });
  });

  it('reads an old page= as a location in a book without page numbers', () => {
    expect(pagesOf([]).linkTarget('47')).toEqual({ kind: 'loc', loc: 47 });
  });

  it('says at once that a book without page numbers has no page xii, rather than waiting for a location', () => {
    expect(pagesOf([]).linkTarget('xii')).toEqual({ kind: 'missing' });
    expect(pagesOf([]).linkTarget('0')).toEqual({ kind: 'missing' });
  });

  it('waits for the index', () => {
    expect(pagesOf(['1'], false).linkTarget('1')).toEqual({ kind: 'wait' });
  });
});
