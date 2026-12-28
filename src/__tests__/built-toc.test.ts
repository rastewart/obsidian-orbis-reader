// A built table of contents, used by a book that foliate reads and follows as it does any other.

import { EPUB } from 'foliate-js/epub.js';
import { TOCProgress } from 'foliate-js/progress.js';
import { describe, expect, it } from 'vitest';
import { anchorCharOffsets, anchorTextStarts } from '../book-chapters';
import { builtTocOf, giveBuiltToc, keptToc, parseBuiltToc, tocKeyOf } from '../built-toc';
import { type FoundEntry, findToc } from '../find-toc';
import type { TocEntry } from '../progress';
import { anchorElement } from '../reader/book-anchor';
import { blockAt, bookLinesOf, type LinkTarget, linesOf, type PlacedLine } from '../reader/book-lines';
import type { RawSection } from '../reader/foliate-view';
import { entryAt } from '../reader/search-utils';
import type { BookTocItem } from '../toc-entries';
import { markTocSections, type TocItemLike, topLevelChapters } from '../toc-utils';

const PROSE = `<p>${'The rain went on and nobody came to the door. '.repeat(40)}</p>`;
const page = (body: string): string =>
  `<html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title></head><body>${body}</body></html>`;

/** Three chapters in two files, the second file starting partway through the second one, and one table entry. */
const FILES: Record<string, string> = {
  'META-INF/container.xml': `<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>
    <rootfile full-path="OPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  'OPS/book.opf': `<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="i">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="i">1</dc:identifier><dc:title>B</dc:title>
    </metadata><manifest><item id="n" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
    <item id="a" href="part 1.xhtml" media-type="application/xhtml+xml"/>
    <item id="b" href="two.xhtml" media-type="application/xhtml+xml"/></manifest>
    <spine><itemref idref="a"/><itemref idref="b"/></spine></package>`,
  'OPS/nav.xhtml': `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body>
    <nav epub:type="toc"><ol><li><a href="part%201.xhtml#top">Start</a></li></ol></nav></body></html>`,
  'OPS/part 1.xhtml': page(`<p id="top">Chapter 1</p>${PROSE}<p>Chapter 2</p>${PROSE}`),
  'OPS/two.xhtml': page(`${PROSE}<table><tr><td>Chapter 3</td></tr></table>${PROSE}`),
};

/** What foliate's EPUB has that these tests use, which its declaration leaves out. */
interface OpenBook {
  toc?: BookTocItem[] | null;
  sections: Array<{ id: string; createDocument(): Promise<Document> }>;
  resolveHref(href: string): unknown;
  splitTOCHref(href: string): unknown[];
  getTOCFragment(doc: Document, id: string): Element | null;
}

async function openBook() {
  const book = (await new EPUB({
    loadText: async (name: string) => FILES[name] ?? null,
    loadBlob: async () => new Blob([]),
    getSize: (name: string) => FILES[name]?.length ?? 0,
  }).init()) as OpenBook;
  const docs = await Promise.all(book.sections.map((s) => s.createDocument()));
  const lines: PlacedLine[] = [];
  let words = 0;
  docs.forEach((doc, i) => {
    lines.push(...linesOf(doc, i, words));
    const last = lines[lines.length - 1];
    words = last.words + last.text.split(' ').length;
  });
  const found = findToc(lines, book.toc ?? [])?.entries ?? [];
  return { book, docs, lines, found, built: builtTocOf(found, lines, book.sections) };
}

describe('builtTocOf', () => {
  it('links to a file for a chapter that starts it, and to a place in it for any other', async () => {
    const { built, book } = await openBook();
    expect(built.sections).toBe(2);
    expect(built.entries.map((e) => [e.label, e.href?.replace(/\d+$/, 'N'), e.cfi])).toEqual([
      ['Chapter 1', 'OPS/part 1.xhtml', 'epubcfi(/6/2!/4)'],
      ['Chapter 2', 'OPS/part 1.xhtml#orbis-at-N', 'epubcfi(/6/2!/4)'],
      ['Chapter 3', 'OPS/two.xhtml#orbis-at-N', 'epubcfi(/6/4!/4)'],
    ]);
    expect(book.sections.map((s) => s.id)).toEqual(['OPS/part 1.xhtml', 'OPS/two.xhtml']);
  });

  it('leaves out what the reader cleared, and moves up what was under it', () => {
    const lines = [0, 5, 9].map((at) => ({ at, section: 0 }) as PlacedLine);
    const entry = (label: string, line: number, subitems: FoundEntry[] = []): FoundEntry => ({ label, line, subitems });
    const found = [entry('Part 1', 0, [entry('One', 1), entry('Two', 2)])];
    const kept = builtTocOf(found, lines, [{ id: 'a.xhtml' }], (e) => e.label !== 'Part 1');
    expect(kept.entries.map((e) => [e.label, e.subitems])).toEqual([
      ['One', undefined],
      ['Two', undefined],
    ]);
  });
});

describe('giveBuiltToc', () => {
  it('lets foliate follow each entry to its heading', async () => {
    const { book, docs, built } = await openBook();
    expect(giveBuiltToc(book, built)).toBe(true);
    const at = (book.toc ?? []).map((item) => {
      const place = book.resolveHref(String(item.href)) as { index: number; anchor: (doc: Document) => Element | 0 };
      const el = place.anchor(docs[place.index]);
      return [place.index, el ? el.textContent : el];
    });
    expect(at).toEqual([
      [0, 0],
      [0, 'Chapter 2'],
      [1, 'Chapter 3'],
    ]);
  });

  it('names the chapter on the page by it', async () => {
    const { book, docs, lines, built } = await openBook();
    giveBuiltToc(book, built);
    const progress = new TOCProgress();
    await progress.init({
      toc: (book.toc ?? []) as Array<{ label: string; href: string }>,
      ids: book.sections.map((s) => s.id),
      splitHref: book.splitTOCHref.bind(book),
      getFragment: book.getTOCFragment.bind(book),
    });
    const named = lines.map((line) => {
      const range = docs[line.section].createRange();
      range.selectNodeContents(blockAt(docs[line.section], line.at) as Element);
      return [line.text.slice(0, 9), (progress.getProgress(line.section, range) as BookTocItem | null)?.label];
    });
    expect(named).toEqual([
      ['Chapter 1', 'Chapter 1'],
      ['The rain ', 'Chapter 1'],
      ['Chapter 2', 'Chapter 2'],
      ['The rain ', 'Chapter 2'],
      ['The rain ', 'Chapter 2'],
      ['Chapter 3', 'Chapter 3'],
      ['The rain ', 'Chapter 3'],
    ]);
  });

  // One recording track, export row and stop for Next chapter each. All in one file, as these books often are.
  it('has a row for each chapter in a part, and one for a chapter with its sections', async () => {
    const { book } = await openBook();
    const file = 'OPS/two.xhtml';
    const entry = (label: string, at: number, subitems: TocEntry[] = []): TocEntry => ({
      label,
      cfi: '',
      href: `${file}#orbis-at-${at}`,
      ...(subitems.length ? { subitems } : {}),
    });
    const rowsOf = (entries: TocEntry[]): string[] => {
      expect(giveBuiltToc(book, { sections: 2, entries })).toBe(true);
      const toc = book.toc as TocItemLike[];
      markTocSections(toc, () => 1);
      return topLevelChapters(toc).map((row) => row.label);
    };
    expect(
      rowsOf([
        entry('VOLUME I', 1, [entry('CHAPTER I', 2), entry('CHAPTER II', 3)]),
        entry('Volume II. The River', 4, [entry('CHAPTER III', 5)]),
      ])
    ).toEqual(['VOLUME I', 'CHAPTER I', 'CHAPTER II', 'Volume II. The River', 'CHAPTER III']);
    expect(
      rowsOf([
        entry('Chapter 1. Money', 1, [entry('Saving', 2), entry('Spending', 3)]),
        entry('A Book of Days', 4, [entry('Morning', 5), entry('Evening', 6)]),
      ])
    ).toEqual(['Chapter 1. Money', 'A Book of Days']);
  });

  it("follows the book's own links as before", async () => {
    const { book, docs, built } = await openBook();
    giveBuiltToc(book, built);
    const place = book.resolveHref('OPS/part%201.xhtml#top') as { index: number; anchor: (doc: Document) => Element };
    expect([place.index, place.anchor(docs[0]).id]).toEqual([0, 'top']);
    expect(book.getTOCFragment(docs[0], 'top')?.id).toBe('top');
  });

  it('is not used for a book with other parts', async () => {
    const { book, built } = await openBook();
    const own = book.toc;
    expect(giveBuiltToc(book, { ...built, sections: 3 })).toBe(false);
    expect(giveBuiltToc(book, { ...built, entries: [{ label: 'x', cfi: '', href: 'gone.xhtml' }] })).toBe(false);
    expect(book.toc).toBe(own);
  });
});

describe('a place in a file', () => {
  const read = (body: string, type: DOMParserSupportedType = 'text/html'): Document =>
    new DOMParser().parseFromString(page(body), type);

  it('is the same heading in the page on screen and the copy that exports read', () => {
    const body = '<script>let a = 1;</script><p>Some <b>text</b></p><table><tr><td>Chapter 2</td></tr></table>';
    const copy = read(body, 'application/xhtml+xml');
    const shown = read(body);
    shown.querySelector('script')?.remove();
    const { at } = linesOf(copy, 0, 0)[1];
    expect([copy, shown].map((doc) => anchorElement(doc, `orbis-at-${at}`)?.textContent)).toEqual([
      'Chapter 2',
      'Chapter 2',
    ]);
    // What a path through the elements would have got wrong.
    expect(shown.querySelector('tbody')).not.toBeNull();
    expect(copy.querySelector('tbody')).toBeNull();
  });

  it('is found again when the page is drawn again, and is nothing past the end', () => {
    const doc = read('<p>One</p><p>Two</p>');
    expect(blockAt(doc, 3)?.textContent).toBe('Two');
    doc.body.innerHTML = '<div>One</div><div>Two</div>';
    expect(blockAt(doc, 3)?.localName).toBe('div');
    expect(blockAt(doc, 6)).toBeNull();
  });

  it('sizes and names a chapter like an id does', () => {
    const doc = read('<p>One one</p><p id="two">Two</p><p>text</p>');
    const both = ['two', 'orbis-at-6'];
    expect([...anchorCharOffsets(doc, both).values()]).toEqual([7, 7]);
    expect([...anchorTextStarts(doc, both).values()]).toEqual([7, 7]);
    const entries = [
      { label: 'One', href: 'a', fragment: '' },
      { label: 'Two', href: 'a#orbis-at-6', fragment: 'orbis-at-6' },
    ];
    const inBlock = (n: number) => doc.querySelectorAll('p')[n].firstChild as Node;
    expect([0, 1, 2].map((n) => entryAt(doc, inBlock(n), 1, entries)?.label)).toEqual(['One', 'Two', 'Two']);
  });
});

describe("the book's own links", () => {
  const docOf = (body: string) => async () => new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html');
  const sections = [
    { createDocument: docOf('<p>One <b id="in">two</b></p><p><a id="empty"></a>Three</p><p id="last">Four</p>') },
    { createDocument: docOf('<img src="map.png">') },
    { createDocument: docOf('<img src="top.png"><p>Five</p>') },
  ] as unknown as RawSection[];

  it('lead to the line they are in or at the start of, and to none on a page without text', async () => {
    const byId = (index: number, id: string) => ({ index, anchor: (doc: Document) => doc.getElementById(id) });
    const links = new Map<string, LinkTarget>([
      ['in', byId(0, 'in')],
      ['empty', byId(0, 'empty')],
      ['last', byId(0, 'last')],
      ['not there', byId(0, 'gone')],
      ['map', { index: 1, anchor: () => 0 }],
      ['file', { index: 2, anchor: () => 0 }],
    ]);
    const { lines, leadsTo } = await bookLinesOf(sections, links);
    expect(Object.fromEntries([...leadsTo].map(([href, line]) => [href, lines[line].text]))).toEqual({
      in: 'One two',
      empty: 'Three',
      last: 'Four',
      'not there': 'One two',
      file: 'Five',
    });
  });
});

describe('what .orbis holds', () => {
  const entry = { label: 'One', cfi: '', href: 'a.xhtml' };
  const built = { sections: 1, entries: [entry] };

  it('is read only when it is one', () => {
    expect(parseBuiltToc(built)).toEqual(built);
    for (const bad of [undefined, null, 'x', [], {}, { sections: 1 }]) {
      expect(parseBuiltToc(bad)).toBeNull();
    }
    expect(parseBuiltToc({ sections: 1, entries: [{ label: 'One' }] })).toBeNull();
    expect(parseBuiltToc({ sections: 1, entries: [{ ...entry, subitems: [null] }] })).toBeNull();
  });

  it('says that a book was searched when it has no entries, and the book keeps its own', async () => {
    const none = { sections: 2, entries: [] };
    expect(parseBuiltToc(none)).toEqual(none);
    const own = [{ label: 'Start', cfi: '', href: 'a.xhtml' }];
    expect(keptToc({ toc: own, builtToc: none })).toEqual(own);
    const { book } = await openBook();
    expect(giveBuiltToc(book, none)).toBe(false);
  });

  it("is shown in place of the book's own", () => {
    const own = [{ label: 'Start', cfi: '', href: 'a.xhtml' }];
    expect(keptToc({ toc: own, builtToc: built })).toEqual([entry]);
    expect(keptToc({ toc: own })).toEqual(own);
    expect(keptToc({})).toEqual([]);
  });

  it('has a key that follows its links, not its names', () => {
    const other = { ...built, entries: [entry, { ...entry, href: 'a.xhtml#orbis-at-9' }] };
    expect(tocKeyOf({ ...built, entries: [{ ...entry, label: 'Uno' }] })).toBe(tocKeyOf(built));
    expect(tocKeyOf(other)).not.toBe(tocKeyOf(built));
  });
});
