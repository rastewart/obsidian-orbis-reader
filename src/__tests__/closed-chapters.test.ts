import { describe, expect, it } from 'vitest';
import { chapterCounts, countedNear } from '../chapters-read';
import { chapterChoices, chaptersRead, closedSpans } from '../closed-chapters';
import { shownDeviceName } from '../device-name';
import type { LocationsCache, TocEntry } from '../progress';
import { emptyHistoryFile, markSession, sessionKey, withSessions } from '../reading-history';
import { tocEntriesOf, tocHasLinks } from '../toc-entries';

const entry = (label: string, href: string, subitems?: TocEntry[]): TocEntry => ({ label, cfi: '', href, subitems });
const toc = [
  entry('Dedication', 'd'),
  entry('Part I', 'p1', [entry('One', 'c1'), entry('Two', 'c2')]),
  entry('Part II', 'p2', [entry('One', 'c3')]),
];
/** 10 locations of 250 words: a short dedication, then three chapters. */
const cache = {
  totalLocs: 10,
  sectionLocInfo: [{ startLoc: 1, locCount: 10 }],
  locNavCache: {},
  sectionWordCounts: [2500],
  sectionCharCounts: [10_000],
  tocStartFractions: { d: 0, p1: 0.1, c1: 0.1, c2: 0.4, p2: 0.7, c3: 0.7 },
} as unknown as LocationsCache;

const at = (day: number) => new Date(2026, 11, day, 9).getTime();
const read = { ...markSession(at(10), 'c2', 120), marked: undefined, readSec: 600, chapters: ['c2'] };
const file = withSessions(emptyHistoryFile('mac', ''), [
  { date: '2026-12-10', session: read },
  { date: '2026-12-02', session: markSession(at(20), 'c1', 120) },
  { date: '2026-12-20', session: markSession(at(20) + 1, 'd', 120) },
  { date: '2026-12-01', session: markSession(at(20) + 2, 'gone', 120) },
]);

describe('the chapters of a closed book', () => {
  it('are the ones the open book would count', () => {
    expect(closedSpans(toc, cache, 500).map((s) => [s.href, Math.round(s.words)])).toEqual([
      ['c1', 750],
      ['c2', 750],
      ['c3', 750],
    ]);
    expect(closedSpans(toc, null, 500)).toEqual([]);
  });

  it('follow the minimum length, in the total too, and never count an entry with no words', () => {
    const none = chapterCounts([], new Set());
    expect(closedSpans(toc, cache, 100).map((s) => s.href)).toEqual(['d', 'c1', 'c2', 'c3']);
    expect([0, 100, 500, 1000].map((min) => chaptersRead(toc, cache, none, min).total)).toEqual([4, 4, 3, 0]);
  });

  it('start at their section and anchor, not at a share of the bytes, where the position kept says which', () => {
    const at = (href: string, section: number): TocEntry => ({ label: href, href, cfi: `epubcfi(/6/${section}!/4)` });
    const book = {
      totalLocs: 4,
      sectionLocInfo: [],
      locNavCache: {},
      sectionWordCounts: [200, 800],
      sectionCharCounts: [1200, 4800],
      anchorCharOffsets: { 'b#2': 900 },
      tocStartFractions: { a: 0, b: 0.5, 'b#2': 0.6 },
    } as unknown as LocationsCache;
    const spans = closedSpans([at('a', 2), at('b', 4), at('b#2', 4)], book, 0);
    expect(spans.map((s) => [s.from, s.to, Math.round(s.words)])).toEqual([
      [0, 1200, 200],
      [1200, 2100, 150],
      [2100, 6000, 650],
    ]);
  });

  it('are offered with short ones, without the parts that hold them, and told apart by part', () => {
    expect(chapterChoices(toc).map((c) => c.href)).toEqual(['d', 'c1', 'c2', 'c3']);
    const names = chapterChoices(toc).map((c) => c.label);
    expect(new Set(names).size).toBe(4);
  });

  it('are listed as read in book order, each with its name, date and mark', () => {
    const { read: list, total } = chaptersRead(toc, cache, chapterCounts([file], new Set()), 500);
    expect(list.map((c) => [c.href, c.date, c.mark])).toEqual([
      ['d', '2026-12-20', sessionKey('mac', at(20) + 1)],
      ['c1', '2026-12-02', sessionKey('mac', at(20))],
      ['c2', '2026-12-10', null],
      ['gone', '2026-12-01', sessionKey('mac', at(20) + 2)],
    ]);
    expect(list[3]?.label).toBeNull();
    // The three that can count, the short one marked and the one no longer in the contents.
    expect(total).toBe(5);
  });

  it('count once however often they were read, and not once the session is removed', () => {
    const again = withSessions(file, [{ date: '2026-12-21', session: { ...read, start: at(21) } }]);
    const { read: list } = chaptersRead(toc, cache, chapterCounts([again], new Set([sessionKey('mac', at(20))])), 500);
    expect(list.map((c) => [c.href, c.date])).toEqual([
      ['d', '2026-12-20'],
      ['c2', '2026-12-21'],
      ['gone', '2026-12-01'],
    ]);
  });

  it('give no total without a location cache', () => {
    expect(chaptersRead(toc, null, chapterCounts([file], new Set()), 500).total).toBeNull();
  });
});

describe('a chapter marked for a chosen date', () => {
  it("can't count within 7 days of a time it counted, before or after", () => {
    const counts = chapterCounts([file], new Set()).get('c2');
    const near = (date: string) => countedNear(counts, date)?.date ?? null;
    expect(near('2026-12-03')).toBeNull();
    expect(near('2026-12-04')).toBe('2026-12-10');
    expect(near('2026-12-10')).toBe('2026-12-10');
    expect(near('2026-12-16')).toBe('2026-12-10');
    expect(near('2026-12-17')).toBeNull();
    expect(countedNear(undefined, '2026-12-10')).toBeNull();
  });
});

describe('the contents a book keeps', () => {
  const sections = [{ id: 'OEBPS/a.xhtml' }, { id: 'OEBPS/b.xhtml' }];

  it("keep each entry's link, with the start of its section", () => {
    const kept = tocEntriesOf(
      [{ label: 'B', href: 'OEBPS/b.xhtml#x', subitems: [{ label: 'C', href: null }] }],
      sections
    );
    expect(kept).toEqual([
      { label: 'B', cfi: 'epubcfi(/6/4!/4)', href: 'OEBPS/b.xhtml#x', subitems: [{ label: 'C', cfi: '' }] },
    ]);
  });

  it("use a MOBI entry's own link as its position", () => {
    expect(tocEntriesOf([{ label: 'A', href: 'kindle:pos:fid:1' }], [{ id: 0 }])[0]?.cfi).toBe('kindle:pos:fid:1');
  });

  it('say whether they have links, at any depth', () => {
    expect(tocHasLinks([{ label: 'A', cfi: 'x' }])).toBe(false);
    expect(tocHasLinks([{ label: 'A', cfi: 'x', subitems: [entry('B', 'b')] }])).toBe(true);
  });
});

describe("a device's name", () => {
  it('is its own, This device for this one with none, and the id for another', () => {
    expect(shownDeviceName('Mac', 'abc', 'abc')).toBe('Mac');
    expect(shownDeviceName('', 'abc', 'abc')).toBe('This device');
    expect(shownDeviceName(undefined, 'xyz', 'abc')).toBe('xyz');
  });
});
