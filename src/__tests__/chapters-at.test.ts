// The chapter of a mark, looked up again after the book's table of contents changed.

import { fromRange as cfiFromRange, parse as cfiParse, toRange as cfiToRange } from 'foliate-js/epubcfi.js';
import { TOCProgress } from 'foliate-js/progress.js';
import { describe, expect, it } from 'vitest';
import { anchorElement } from '../reader/book-anchor';
import { hardenBookHtml, parseBookHtml } from '../reader/book-html-guard';
import { linesOf } from '../reader/book-lines';
import { chaptersAt, inChapter } from '../reader/chapters-at';
import type { FoliateViewEl, RawSection } from '../reader/foliate-view';

const BODY =
  '<script>let a;</script><p>Chapter 1</p><p>One text</p><table><tr><td>Chapter 2</td></tr><tr><td>Two text</td></tr></table>';
const SOURCE = `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>${BODY}</body></html>`;

const source = () => new DOMParser().parseFromString(SOURCE, 'application/xhtml+xml');
const shown = parseBookHtml(hardenBookHtml(SOURCE)) as Document;

/** The place a mark on `text` is saved as, from the page on screen. */
function markOn(text: string): string {
  const el = Array.from(shown.querySelectorAll('p, td')).find((e) => e.textContent === text);
  const range = shown.createRange();
  range.selectNodeContents(el as Element);
  return cfiFromRange(range);
}

async function bookView(): Promise<Pick<FoliateViewEl, 'resolveNavigation' | 'getProgressOf'>> {
  const toc = linesOf(source(), 0, 0)
    .filter((line) => line.text.startsWith('Chapter'))
    .map((line) => ({ label: line.text, href: `a.xhtml#orbis-at-${line.at}` }));
  const progress = new TOCProgress();
  await progress.init({
    toc,
    ids: ['a.xhtml'],
    splitHref: (href) => href.split('#'),
    getFragment: (doc, id) => anchorElement(doc, id),
  });
  return {
    resolveNavigation: (cfi) =>
      cfi === 'gone' ? undefined : { index: 0, anchor: (doc) => cfiToRange(doc, cfiParse(cfi)) },
    getProgressOf: (index, range) => ({
      tocItem: progress.getProgress(index, range) as { label?: string; href?: string } | null,
    }),
  };
}

describe('chaptersAt', () => {
  const sections: RawSection[] = [{ createDocument: async () => source() }];

  it('finds the chapter of a place on the page, which has elements the file does not', async () => {
    const [one, two] = [markOn('One text'), markOn('Two text')];
    const found = await chaptersAt([one, two, 'gone'], await bookView(), sections, () => false);
    expect([found.get(one)?.label, found.get(two)?.label, found.has('gone')]).toEqual([
      'Chapter 1',
      'Chapter 2',
      false,
    ]);
    // The page's place, read in the file as it is, isn't the passage.
    expect(shown.querySelector('tbody')).not.toBeNull();
    expect(source().querySelector('tbody')).toBeNull();
  });

  it('finds nothing once the book is closed, or in a part that cannot be read', async () => {
    const one = markOn('One text');
    expect((await chaptersAt([one], await bookView(), sections, () => true)).size).toBe(0);
    const broken: RawSection[] = [{ createDocument: () => Promise.reject(new Error('no file')) }];
    expect((await chaptersAt([one], await bookView(), broken, () => false)).size).toBe(0);
  });
});

describe('inChapter', () => {
  const mark = { id: 'a', chapter: 'Start', chapterHref: 'a.xhtml' };
  const at = (entry: { label: string; href: string } | null) => new Map([['x', entry]]);

  it('gives a mark the chapter looked up for it', () => {
    const moved = inChapter(mark, 'x', at({ label: 'Two', href: 'b' }));
    expect(moved).toEqual({ id: 'a', chapter: 'Two', chapterHref: 'b' });
    expect(inChapter(mark, 'x', at(null))).toEqual({ id: 'a' });
  });

  it('gives the same mark back when nothing changes or nothing was found', () => {
    expect(inChapter(mark, 'x', at({ label: 'Start', href: 'a.xhtml' }))).toBe(mark);
    expect(inChapter(mark, 'other', at({ label: 'Two', href: 'b' }))).toBe(mark);
  });
});
