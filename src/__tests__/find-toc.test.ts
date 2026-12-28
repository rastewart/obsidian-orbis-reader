import { describe, expect, it } from 'vitest';
import { chapterNumber } from '../chapter-number';
import { type FoundEntry, findToc, hasNothingNew, mayMissChapters, missesChapters, type NamedEntry } from '../find-toc';
import { bookLinesOf, linesOf, type PlacedLine } from '../reader/book-lines';

const PROSE = `<p>${'The rain went on and nobody came to the door. '.repeat(40)}</p>`;

/** A book's lines, from the HTML of each of its files. */
function book(...files: string[]): PlacedLine[] {
  const lines: PlacedLine[] = [];
  let words = 0;
  files.forEach((html, i) => {
    const own = linesOf(new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html'), i, words);
    lines.push(...own);
    const last = own[own.length - 1];
    if (last) words = last.words + last.text.split(' ').length;
  });
  return lines;
}

/** Each heading as a paragraph, with text after it. */
const chapters = (...headings: string[]): string => headings.map((h) => `<p>${h}</p>${PROSE}`).join('');

/** What was found: each label, indented by its level. */
function shown(lines: readonly PlacedLine[], toc: readonly NamedEntry[] = []): string[] | null {
  const list = (entries: readonly FoundEntry[], level: string): string[] =>
    entries.flatMap((e) => [level + e.label, ...list(e.subitems, `${level}  `)]);
  const found = findToc(lines, toc);
  return found && list(found.entries, '');
}

const named = (...labels: string[]): NamedEntry[] => labels.map((label) => ({ label }));

describe('chapterNumber', () => {
  it.each([
    ['12', 12],
    ['XII', 12],
    ['twelve', 12],
    ['Twelfth', 12],
    ['Twenty-One', 21],
    ['TWENTY - ONE', 21],
    ['twenty one', 21],
    ['sixteen', 16],
  ])('reads %s', (text, number) => {
    expect(chapterNumber(text)).toBe(number);
  });

  it.each(['', '0', '1234', 'IIX', 'storm'])('has no number for "%s"', (text) => {
    expect(chapterNumber(text)).toBeNull();
  });
});

describe('linesOf', () => {
  it('starts a line at each block and line break', () => {
    const lines = book('<div>One <p>two <b>three</b></p> four<br>five</div>');
    expect(lines.map((l) => l.text)).toEqual(['One', 'two three', 'four', 'five']);
    expect(lines.map((l) => l.words)).toEqual([0, 1, 3, 4]);
  });

  it('reads a book with a very long file', async () => {
    const doc = new DOMParser().parseFromString('a<br>'.repeat(150_000), 'text/html');
    const { lines } = await bookLinesOf([{ createDocument: () => Promise.resolve(doc) }]);
    expect(lines).toHaveLength(150_000);
  }, 60_000); // 2 seconds by itself, and several times that beside the other tests

  it('knows which line a link to its block leads to', () => {
    const lines = book('<div><p>CHAPTER<br>1</p></div><div>text</div>');
    expect(lines.map((l) => l.begins)).toEqual([true, false, true]);
  });

  it('knows a heading, and leaves out what is not shown', () => {
    const lines = book('<h2><span>One</span></h2><style>p { color: red }</style><p>two</p>');
    expect(lines.map((l) => [l.text, l.heading])).toEqual([
      ['One', true],
      ['two', false],
    ]);
  });
});

describe('mayMissChapters', () => {
  it('is a stretch without an entry over half of the book', () => {
    expect(mayMissChapters([], 50_000)).toBe(true);
    expect(mayMissChapters([0, 0.01], 50_000)).toBe(true);
    expect(mayMissChapters([0, 0.95], 50_000)).toBe(true);
    expect(mayMissChapters([0, 0.4], 50_000)).toBe(true);
    expect(mayMissChapters([0, 0.3, 0.6], 50_000)).toBe(false);
  });

  it('counts many entries that lead to one place as one', () => {
    expect(mayMissChapters(new Array(60).fill(0.02), 50_000)).toBe(true);
  });

  it('leaves out a short book', () => {
    expect(mayMissChapters([], 7999)).toBe(false);
  });
});

describe('hasNothingNew', () => {
  /** Whether the book has all that a search finds, when its own entries are these names and lead to these lines. */
  const hasAll = (lines: readonly PlacedLine[], own: ReadonlyArray<[name: string, leadsTo?: string]>): boolean => {
    const toc = own.map(([label], i) => ({ label, href: `${i}` }));
    const leadsTo = new Map<string, number>();
    own.forEach(([, text], i) => {
      const line = lines.findIndex((l) => l.text === text);
      expect(line >= 0).toBe(text !== undefined);
      if (text !== undefined) leadsTo.set(`${i}`, line);
    });
    const starts = new Map([...leadsTo].map(([href, line]) => [href, lines[line].words]));
    const found = findToc(lines, toc, leadsTo, [...starts.values()]);
    return !!found && hasNothingNew(found, lines, toc, starts);
  };
  const names = ['Rain', 'Sun', 'Wind', 'Snow', 'Fog', 'Hail'];
  const weather = book(chapters(...names));

  it('is true when each name already leads to its place', () => {
    expect(
      hasAll(
        weather,
        names.map((name) => [name, name])
      )
    ).toBe(true);
  });

  it('is false when links go to the wrong place, though together they go to every place', () => {
    const swapped = ['Sun', 'Rain', 'Wind', 'Snow', 'Fog', 'Hail'];
    expect(
      hasAll(
        weather,
        names.map((name, i) => [name, swapped[i]])
      )
    ).toBe(false);
    expect(
      hasAll(
        weather,
        names.map((name, i) => [name, names[Math.min(i + 1, 5)]])
      )
    ).toBe(false);
  });

  it.each(['Rain', 'Fog'])('is false when %s has no link that works', (unlinked) => {
    expect(
      hasAll(
        weather,
        names.map((name) => (name === unlinked ? [name] : [name, name]))
      )
    ).toBe(false);
  });

  it('is true when the book has more than was found, and false when it has less', () => {
    const numbers = Array.from({ length: 10 }, (_, i) => `Chapter ${i + 1}`);
    const lines = book(chapters('Preface', ...numbers));
    const own = (...at: string[]) => at.map((text, i): [string, string] => [`Link ${i}`, text]);
    expect(hasAll(lines, own('Preface', ...numbers))).toBe(true);
    expect(hasAll(lines, own(...numbers))).toBe(true);
    expect(hasAll(lines, own(...numbers.slice(1)))).toBe(false);
    // An entry for something else with a chapter's name, such as its notes.
    expect(hasAll(lines, [...own(...numbers), ['Chapter 3', 'Preface']])).toBe(true);
  });
});

describe('hasNothingNew, for numbered chapters with a preface', () => {
  const count = Array.from({ length: 10 }, (_, i) => i + 1);
  const roman = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
  const chapterAnd = count.map((n) => `Chapter ${n}`);

  it.each([
    ['I', roman, roman.map((n) => `Chapter ${n}`)],
    ['1. The Storm', count.map((n) => `${n}. The Storm`), chapterAnd],
    ['Chapter 1', chapterAnd, count.map(String)],
    ['Chapter One: Rain', ['One', 'Two', 'Three', 'Four'].map((n) => `Chapter ${n}: Rain`), ['1', '2', '3', '4']],
  ])('is true when entries such as %s lead to their chapters, and false when each is one off', (_, own, text) => {
    const headings = ['Preface', ...text];
    const lines = book(chapters(...headings));
    const toc = named('Preface', ...own).map((entry, i) => ({ ...entry, href: `${i}` }));
    const hasAll = (off: number): boolean => {
      const at = toc.map((__, i) => lines.findIndex((l) => l.text === headings[Math.min(i + off, own.length)]));
      const leadsTo = new Map(at.map((line, i) => [`${i}`, line]));
      const starts = new Map(at.map((line, i) => [`${i}`, lines[line].words]));
      const found = findToc(lines, toc, leadsTo);
      expect(found?.numbered).toBe(own.length);
      return !!found && hasNothingNew(found, lines, toc, starts);
    };
    expect(hasAll(0)).toBe(true);
    expect(hasAll(1)).toBe(false);
  });

  /** Whether a book of `length` chapters has them all, when its own entries are `own` and lead to these headings. */
  const hasThem = (length: number, own: ReadonlyArray<[name: string, leadsTo: string]>): boolean => {
    const lines = book(chapters('Preface', ...chapterAnd.slice(0, length), 'Notes'));
    const toc = own.map(([label], i) => ({ label, href: `${i}` }));
    const leadsTo = new Map(own.map(([, text], i) => [`${i}`, lines.findIndex((l) => l.text === text)]));
    const found = findToc(lines, toc, leadsTo);
    expect(found?.numbered).toBe(length);
    const starts = new Map([...leadsTo].map(([href, line]) => [href, lines[line].words]));
    return !!found && hasNothingNew(found, lines, toc, starts);
  };
  const linked = (names: readonly string[], to = chapterAnd) =>
    names.map((name, i): [string, string] => [name, to[Math.min(i, names.length - 1)]]);

  it("is true when the entries with the chapters' numbers are their notes", () => {
    const titled = linked(count.map((n) => `Of storm ${n}`));
    expect(hasThem(10, [...titled, ...roman.map((n): [string, string] => [n, 'Notes'])])).toBe(true);
  });

  it('is true when a few are under the wrong number, as in a book that miscounts', () => {
    const names = [...roman];
    names[6] = 'VI';
    expect(hasThem(10, linked(names))).toBe(true);
  });

  it.each([3, 4, 5])('is false in a book of %d chapters when each link is one off', (length) => {
    const off = [...chapterAnd.slice(1, length), chapterAnd[length - 1]];
    expect(hasThem(length, [['Preface', 'Chapter 1'], ...linked(roman.slice(0, length), off)])).toBe(false);
  });

  it("does not take the number of a part for a chapter's", () => {
    expect(hasThem(6, linked(count.slice(0, 6).map((n) => `Part ${n + 3}`)))).toBe(true);
  });
});

describe('missesChapters', () => {
  /** Whether chapters are missed when the book's own entries lead to these lines, by their text. */
  const misses = (lines: readonly PlacedLine[], ...own: string[]): boolean => {
    const at = own.map((text) => lines.findIndex((l) => l.text === text));
    expect(at).not.toContain(-1);
    const leadsTo = new Map(at.map((line, i) => [`${i}`, line]));
    const toc = own.map((_, i) => ({ label: `Link ${i}`, href: `${i}` }));
    return missesChapters(
      lines,
      toc,
      leadsTo,
      at.map((line) => lines[line].words)
    );
  };
  const tenOf = (word: string): PlacedLine[] =>
    book(chapters('Cover', ...Array.from({ length: 10 }, (_, i) => `${word} ${i + 1}`)));

  it('is true for numbered chapters when half of the book has no entry', () => {
    expect(misses(tenOf('Chapter'), 'Cover')).toBe(true);
    expect(misses(tenOf('Chapter'), 'Cover', 'Chapter 5')).toBe(true);
    expect(misses(tenOf('Chapter'), 'Cover', 'Chapter 3', 'Chapter 7')).toBe(false);
  });

  it('is true for parts only when most of the book has no entry', () => {
    expect(misses(tenOf('Part'), 'Cover')).toBe(true);
    expect(misses(tenOf('Part'), 'Cover', 'Part 5')).toBe(false);
  });

  it('is true for chapters that start again at 1 only when most of the book has no entry', () => {
    const numbers = (count: number) => Array.from({ length: count }, (_, i) => `Chapter ${i + 1}`);
    const novels = (one: string, two: string) =>
      book(
        chapters(`${one}</p><p>Chapter 1`, ...numbers(8).slice(1), `${two}</p><p>Chapter 1`, ...numbers(20).slice(1))
      );
    expect(misses(novels('The Island', 'The River'), 'The Island', 'The River')).toBe(false);
    expect(misses(novels('The Island', 'The River'), 'The Island')).toBe(true);
    expect(misses(novels('Part 1', 'Part 2'), 'Part 1', 'Part 2')).toBe(true);
    // The first chapter of another book, at the end of this one.
    expect(misses(book(chapters('Cover', ...numbers(10), 'Chapter 1')), 'Cover', 'Chapter 5')).toBe(true);
  });

  it('is false for a book with no chapters to find', () => {
    expect(misses(book(`<p>Cover</p>${PROSE.repeat(20)}`), 'Cover')).toBe(false);
  });

  it('is false when the table of contents already has most of what is in the text', () => {
    const lines = book(chapters('Chapter 1', 'Chapter 2', 'Chapter 3') + PROSE.repeat(6) + chapters('Chapter 4'));
    expect(misses(lines, 'Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4')).toBe(false);
    expect(misses(lines, 'Chapter 1')).toBe(true);
  });

  it('is true for names with links that go elsewhere only when most of the book has no entry', () => {
    const names = ['Rain', 'Sun', 'Wind', 'Snow', 'Fog', 'Hail'];
    const lines = book(chapters(...names));
    const linkedTo = (...at: number[]) =>
      missesChapters(
        lines,
        names.map((label) => ({ label })),
        new Map(),
        at.map((i) => lines[i * 2].words)
      );
    expect(linkedTo(0)).toBe(true);
    expect(linkedTo(0, 2)).toBe(false);
  });
});

describe('findToc, by number', () => {
  it('finds chapters in plain paragraphs', () => {
    expect(shown(book(chapters('Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4')))).toEqual([
      'Chapter 1',
      'Chapter 2',
      'Chapter 3',
      'Chapter 4',
    ]);
  });

  it.each([
    ['Roman numerals', ['CHAPTER I', 'CHAPTER II', 'CHAPTER III', 'CHAPTER IV']],
    ['words', ['Chapter One', 'Chapter Two', 'Chapter Three', 'Chapter Four']],
    ['another word', ['Letter 1', 'Letter 2', 'Letter 3', 'Letter 4']],
    ['numbers alone', ['1', '2', '3', '4']],
  ])('finds %s', (_, headings) => {
    expect(shown(book(chapters(...headings)))).toEqual(headings);
  });

  it('leaves out what is around a number', () => {
    expect(shown(book(chapters('— Chapter 1 —', '— Chapter 2 —', '— Chapter 3 —')))).toEqual([
      'Chapter 1',
      'Chapter 2',
      'Chapter 3',
    ]);
    expect(shown(book(chapters('* 1 *', '* 2 *', '* 3 *')))).toEqual(['1', '2', '3']);
  });

  it('keeps a title on the same line', () => {
    const headings = ['Chapter 1: The Storm', 'Chapter 2 The Harbor', 'Chapter 3. A Long Way Home'];
    expect(shown(book(chapters(...headings)))).toEqual([
      'Chapter 1. The Storm',
      'Chapter 2. The Harbor',
      'Chapter 3. A Long Way Home',
    ]);
  });

  it('takes the title from the next line', () => {
    const lines = book(chapters('Chapter 1</p><p>The Storm', 'Chapter 2<br>The Harbor', 'CHAPTER<br>3</p><p>Home'));
    expect(shown(lines)).toEqual(['Chapter 1. The Storm', 'Chapter 2. The Harbor', 'CHAPTER 3. Home']);
  });

  it('takes a title in quotation marks, and not speech', () => {
    const next = ['The Storm', '"The Long Way Home"', '“Come in,”', '"Who is there?"', '‘Harbor Lights’', '“No—”'];
    expect(shown(book(chapters(...next.map((line, i) => `${i + 1}</p><p>${line}`))))).toEqual([
      '1. The Storm',
      '2. "The Long Way Home"',
      '3',
      '4',
      '5. ‘Harbor Lights’',
      '6',
    ]);
  });

  it('takes no title from a sentence, or when few chapters have one', () => {
    const speech = book(chapters('1</p><p>“Come in.”', '2</p><p>It rained.', '3</p><p>and so it went'));
    expect(shown(speech)).toEqual(['1', '2', '3']);
    expect(shown(book(chapters('1', '2</p><p>Boston', '3', '4')))).toEqual(['1', '2', '3', '4']);
  });

  it('needs a heading for a number and a title', () => {
    const titles = ['01 The Storm', '02 The Harbor', '03 Home'];
    expect(shown(book(titles.map((h) => `<h2>${h}</h2>${PROSE}`).join('')))).toEqual([
      '01. The Storm',
      '02. The Harbor',
      '03. Home',
    ]);
    expect(shown(book(chapters(...titles)))).toBeNull();
  });

  it('takes no sentence for a chapter', () => {
    expect(shown(book(chapters('Chapter 1 was hard', 'Chapter 2 was harder', 'Chapter 3 is this one')))).toBeNull();
  });

  it('puts chapters in their parts', () => {
    const lines = book(chapters('Part One</p><p>Chapter 1', 'Chapter 2', 'Part Two</p><p>Chapter 1', 'Chapter 2'));
    expect(shown(lines)).toEqual(['Part One', '  Chapter 1', '  Chapter 2', 'Part Two', '  Chapter 1', '  Chapter 2']);
  });

  it('adds a prologue and an epilogue', () => {
    const lines = book(
      chapters('Prologue', 'Part 1</p><p>Chapter 1', 'Part 2</p><p>Chapter 2', 'Chapter 3', 'Epilogue')
    );
    expect(shown(lines)).toEqual([
      'Prologue',
      'Part 1',
      '  Chapter 1',
      'Part 2',
      '  Chapter 2',
      '  Chapter 3',
      'Epilogue',
    ]);
  });

  it.each(['BOOK', 'Part', 'Section'])('takes the parts of a book with no chapters: %s', (word) => {
    const parts = ['I', 'II', 'III', 'IV'].map((n) => `${word} ${n}`);
    expect(shown(book(chapters('Prologue', ...parts, 'Epilogue')))).toEqual(['Prologue', ...parts, 'Epilogue']);
    const page = parts.map((p) => `<p>${p}</p>`).join('');
    expect(findToc(book(page, chapters(...parts)), [])?.entries.map((e) => e.line)).toEqual([4, 6, 8, 10]);
  });

  it('leaves out a printed list of the parts, however short or spread out', () => {
    const parts = ['Part One', 'Part Two', 'Part Three'];
    const lead = '<p>What comes before it</p>';
    const page = parts.map((p) => `<p>${p}</p>`).join('');
    const spread = parts.map((p) => `<p>${p}</p>${'<p>The name of a chapter in it</p>'.repeat(30)}`).join('');
    const text = parts.map((p) => `<p>${p}</p>${PROSE.repeat(8)}`).join('');
    for (const list of [page, spread]) {
      const lines = book(lead + list + PROSE, text);
      expect(shown(lines)).toEqual(parts);
      expect(findToc(lines, [])?.entries.map((e) => lines[e.line].section)).toEqual([1, 1, 1]);
    }
  });

  it.each([
    ['the last', ['Part 1', 'Part 2', 'Part 4']],
    ['the second', ['Part 1', 'Part 3', 'Part 4']],
  ])('leaves out the whole of a printed list when %s of its parts has no heading', (_, parts) => {
    const page = ['Part 1', 'Part 2', 'Part 3'].map((p) => `<p>${p}</p>`).join('');
    const text = parts.map((p) => `<p>${p}</p>${PROSE.repeat(8)}`).join('');
    expect(shown(book(`${page}${PROSE}`, text))).toEqual(parts);
    expect(shown(book(`<p>Prologue</p>${PROSE}${page}${PROSE}`, text))).toEqual(['Prologue', ...parts]);
  });

  it('takes no parts in a book whose own table of contents leads to a picture before each chapter', async () => {
    const files = Array.from({ length: 12 }, (_, i) => [
      '<img src="title.png">',
      `${i % 4 ? '' : `<p>Part ${i / 4 + 1}</p>`}${PROSE.repeat(4)}`,
    ]).flat();
    const sections = files.map((html) => ({
      createDocument: () => Promise.resolve(new DOMParser().parseFromString(html, 'text/html')),
    }));
    const toc = named(...'abcdefghijkl').map((entry, i) => ({ ...entry, href: `${i}` }));
    const linked = new Map(toc.map(({ href }, i) => [href, { index: i * 2, anchor: () => 0 }]));
    const { lines, leadsTo, starts } = await bookLinesOf(sections, linked);
    expect(leadsTo.size).toBe(0);
    expect(starts.size).toBe(12);
    expect(findToc(lines, toc, leadsTo, [...starts.values()])).toBeNull();
    expect(findToc(lines, toc, leadsTo, [0])?.entries).toHaveLength(3);
  });

  it('takes the parts of each volume, which start again at 1', () => {
    const parts = ['Book 1', 'Book 2', 'Book 3', 'Book 1', 'Book 2', 'Book 3'];
    expect(shown(book(chapters(...parts)))).toEqual(parts);
  });

  it('takes no parts in a book whose own table of contents already covers it', () => {
    const lines = book(chapters('Part 1', 'Part 2', 'Part 3', 'Part 4'));
    const toc = [
      { label: 'Rain', href: 'a' },
      { label: 'Sun', href: 'b' },
    ];
    const last = lines.length - 1;
    expect(
      findToc(
        lines,
        toc,
        new Map([
          ['a', 0],
          ['b', Math.floor(last / 2)],
        ])
      )
    ).toBeNull();
    expect(
      findToc(
        lines,
        toc,
        new Map([
          ['a', 0],
          ['b', 0],
        ])
      )?.entries
    ).toHaveLength(4);
  });

  it('takes no parts that are too few, in no order or all in one place', () => {
    expect(shown(book(chapters('Part 1', 'Part 2')))).toBeNull();
    expect(shown(book(chapters('Part 5', 'Part 2', 'Part 9', 'Part 4')))).toBeNull();
    expect(shown(book(chapters('Part 1', 'Part 2', 'Part 3') + PROSE.repeat(20)))).toBeNull();
  });

  it('leaves out a printed list of the parts of a book with chapters', () => {
    const page = '<p>Part 1</p><p>Part 2</p><p>Part 3</p>';
    const text = chapters('Part 1</p><p>1', '2', 'Part 2</p><p>3', '4', 'Part 3</p><p>5', '6');
    expect(shown(book(page + PROSE, text))).toEqual([
      'Part 1',
      '  1',
      '  2',
      'Part 2',
      '  3',
      '  4',
      'Part 3',
      '  5',
      '  6',
    ]);
  });

  it('takes no parts that all come after the last chapter, such as the sections of a license', () => {
    const long = (...headings: string[]) => headings.map((h) => `<p>${h}</p>${PROSE.repeat(4)}`).join('');
    const own = ['Chapter 1', 'Chapter 2', 'Chapter 3', 'Chapter 4', 'Chapter 5', 'Epilogue'];
    const license = ['Section 1. Terms', 'Section 2. Information', 'Section 3. Donations', 'Section 4. Contact'];
    expect(shown(book(long(...own), chapters(...license)))).toEqual(own);
    // More sections than parts, and the book's parts are still the ones kept.
    const lines = book(long('Part 1</p><p>Chapter 1', 'Chapter 2', 'Part 2</p><p>Chapter 3'), chapters(...license));
    expect(shown(lines)).toEqual(['Part 1', '  Chapter 1', '  Chapter 2', 'Part 2', '  Chapter 3']);
  });

  it('allows a chapter that is missing or numbered wrong', () => {
    const headings = [1, 2, 3, 4, 6, 7, 8, 9].map((n) => `Chapter ${n}`);
    expect(shown(book(chapters(...headings)))).toEqual(headings);
  });

  it('leaves out a printed contents page', () => {
    const page = [1, 2, 3, 4, 5].map((n) => `<p>Chapter ${n}</p>`).join('');
    const headings = [1, 2, 3, 4, 5].map((n) => `Chapter ${n}`);
    expect(shown(book(page, chapters(...headings)))).toEqual(headings);
    expect(findToc(book(page, chapters(...headings)), [])?.entries[0].line).toBe(5);
  });

  it('keeps a first part and chapter that come straight after one', () => {
    const page = ['One', 'Two', 'Three', 'Four'].map((n) => `<p>Part ${n}</p>`).join('');
    const text = chapters('Part One</p><p>1', '2', 'Part Two</p><p>3', '4');
    expect(shown(book(page + text))).toEqual(['Part One', '  1', '  2', 'Part Two', '  3', '  4']);
  });

  it('takes no line from partway through a paragraph, which a link could not lead to', () => {
    const lines = book(chapters('Chapter 1', 'Chapter 2', 'The end of a page<br>Chapter 2', 'Chapter 3'));
    expect(shown(lines)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3']);
  });

  it('takes no page numbers left in the text', () => {
    expect(shown(book(chapters('3', '4', '5', '6', '7')))).toBeNull();
  });

  it('takes no numbered list in one chapter', () => {
    expect(shown(book(chapters('1', '2', '3') + PROSE.repeat(4)))).toBeNull();
  });

  it('takes no numbers in no order, or too few', () => {
    expect(shown(book(chapters('Day 1', 'Day 9', 'Day 4', 'Day 30', 'Day 2')))).toBeNull();
    expect(shown(book(chapters('Chapter 1', 'Chapter 2')))).toBeNull();
    expect(shown([])).toBeNull();
  });
});

describe('findToc, by name', () => {
  const names = ['The Storm', 'The Harbor', 'A Stranger', 'The Letter', 'Home'];

  it('finds each name in the text, however it is punctuated', () => {
    const lines = book(chapters('THE STORM', 'The Harbor.', 'A stranger', '“The Letter”', 'Home'));
    expect(shown(lines, named(...names))).toEqual(names);
  });

  it('comes before chapters by number', () => {
    const lines = book(chapters('Chapter 1</p><p>The Storm', '2</p><p>The Harbor', '3', '4</p><p>Home', '5'));
    const toc = named('Chapter 1: The Storm', 'Chapter 2: The Harbor', 'Chapter 4: Home', 'The End');
    expect(shown(lines, toc)).toEqual(['Chapter 1: The Storm', 'Chapter 2: The Harbor', 'Chapter 4: Home']);
    expect(findToc(lines, toc)?.unplaced).toBe(1);
  });

  it('gives way to many more chapters by number, when its own names cover little of the book', () => {
    const numbers = Array.from({ length: 14 }, (_, i) => `Chapter ${i + 1}`);
    const front = ['Etymology', 'Extracts', 'Preface', 'A Note', 'Thanks'];
    const lines = book(chapters(...front, ...numbers, 'The End'));
    const names = [...front, 'The End'];
    const found = (...own: string[]) => {
      const leadsTo = new Map(own.map((text) => [text, lines.findIndex((l) => l.text === text)]));
      const toc = names.map((label) => ({ label, href: label }));
      return findToc(lines, toc, leadsTo)?.entries.map((e) => e.label);
    };
    expect(found(...names)).toEqual(numbers);
    expect(found(...names, 'Chapter 4', 'Chapter 9')).toEqual(names);
  });

  it('keeps names that cover the book, however many numbers are under them', () => {
    const names = ['Rain', 'Sun', 'Wind', 'Snow', 'Fog', 'Hail'];
    const sections = book(chapters(...names.flatMap((name) => [`${name}</p><p>1`, '2', '3'])));
    expect(findToc(sections, named(...names))?.entries.map((e) => e.label)).toEqual(names);
    const numbers = Array.from({ length: 12 }, (_, i) => `Chapter ${i + 1}`);
    const novels = book(chapters(...names.flatMap((name) => [`${name}</p><p>Chapter 1`, ...numbers.slice(1)])));
    expect(findToc(novels, named(...names))?.entries.map((e) => e.label)).toEqual(names);
  });

  it('finds a name on several lines', () => {
    const lines = book(
      chapters('1</p><p>The Storm<br>That Came<br>At Night', '2</p><p>The Harbor', '3</p><p>Home', 'End')
    );
    const toc = named('1. The Storm That Came at Night', '2. The Harbor', '3. Home', 'End');
    expect(findToc(lines, toc)?.entries.map((e) => lines[e.line].text)).toEqual(['1', '2', '3', 'End']);
  });

  it('looks past a printed contents page', () => {
    const page = names.map((n) => `<p>${n}</p>`).join('');
    const lines = book(page, chapters(...names));
    expect(findToc(lines, named(...names))?.entries.map((e) => lines[e.line].section)).toEqual([1, 1, 1, 1, 1]);
  });

  it('keeps the levels, and gives up the place of a name that is not there', () => {
    const lines = book(chapters('The Storm', 'The Harbor', 'A Stranger', 'The Letter'));
    const toc = [
      { label: 'Volume One', subitems: named('The Storm', 'The Harbor') },
      { label: 'A Stranger', subitems: named('The Letter') },
    ];
    expect(shown(lines, toc)).toEqual(['The Storm', 'The Harbor', 'A Stranger', '  The Letter']);
  });

  it('is not put off by a name that is only at the end', () => {
    const lines = book(chapters(...names, 'Thanks'));
    expect(shown(lines, named('Thanks', ...names))).toEqual(names);
  });

  // The heading says "Dedicated to" or "With thanks to", so the name isn't there, but the book's own link goes to it.
  describe('with links of its own', () => {
    const headings = ['Dedicated to', 'The Storm', 'The Harbor', 'A Stranger', 'Home', 'With thanks to'];
    const lines = book(chapters(...headings));
    const lineOf = (heading: string): number => lines.findIndex((line) => line.text === heading);
    const linked = (...entries: [label: string, heading: string][]) => {
      const toc = entries.map(([label], i) => ({ label, href: String(i) }));
      const found = findToc(lines, toc, new Map(entries.map(([, heading], i) => [String(i), lineOf(heading)])));
      return { entries: found?.entries.map((e) => [e.label, lines[e.line].text]), unplaced: found?.unplaced };
    };
    const broken = (label: string): [string, string] => [label, 'Dedicated to'];

    it('keeps one that works, for a name that is not in the text', () => {
      const toc = [...['The Storm', 'The Harbor', 'A Stranger', 'Home'].map(broken)];
      expect(linked(...toc, ['Thanks', 'With thanks to'])).toEqual({
        entries: [
          ['The Storm', 'The Storm'],
          ['The Harbor', 'The Harbor'],
          ['A Stranger', 'A Stranger'],
          ['Home', 'Home'],
          ['Thanks', 'With thanks to'],
        ],
        unplaced: 0,
      });
    });

    it('leaves out one that goes where others do, or out of order', () => {
      const names = ['The Storm', 'The Harbor', 'A Stranger', 'Home'];
      expect(linked(broken('Dedication'), ...names.map(broken)).unplaced).toBe(1);
      expect(linked(['The End', 'With thanks to'], ...names.map(broken)).unplaced).toBe(1);
      expect(linked(...names.map(broken), ['Thanks', 'The Harbor']).unplaced).toBe(1);
    });
  });

  it('takes no list that still leaves most of the book out', () => {
    const lines = book(`${chapters('Foreword', 'Preface')}${PROSE.repeat(30)}${chapters('Notes', 'Index')}`);
    expect(shown(lines, named('Foreword', 'Preface', 'Notes', 'Index'))).toBeNull();
  });
});
