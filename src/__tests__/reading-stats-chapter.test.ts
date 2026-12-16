// Which chapter the progress indicator counts: the one at the top of the page.
//
// Found on Android: on the page before a chapter break, the chapter-locations mode read 1 / 4 — the NEXT chapter's
// first location — where this chapter's 5 / 5 belonged. foliate's page entry (`tocItemHref`) is the last heading
// starting at or before the page's end, which there is already the next chapter's.

import { describe, expect, it } from 'vitest';
import type { ReaderContext } from '../reader/ReaderContext';
import { ReadingStats } from '../reader/ReadingStats';
import type { StatsHost } from '../reader/StatsHost';

const STARTS: Record<string, number> = { 'ch1.html': 50, 'ch2.html': 60 };

/** A book with page numbers, for the page tests: the page at the top, and each chapter's span of pages. */
interface Pages {
  display: 'pages' | 'locations' | 'both';
  at: { position: number; label: string };
  total: number;
  spans: Record<string, { first: number; last: number }>;
}

function statsAt(
  page: { loc: number; topEntry: string; foliateEntry: string },
  mode = 'chapter-locs',
  pages: Pages | null = null
): ReadingStats {
  const ctx = {
    app: { loadLocalStorage: () => null },
    bookSections: [{ size: 500 }, { size: 500 }],
    currentSectionIndex: 0,
    lastCfi: 'epubcfi(/6/2!/4/2/1:0)',
    lastLocation: { current: page.loc, total: 113 },
    tocItemHref: page.foliateEntry,
    tocEntryAt: () => ({ href: page.topEntry, label: '' }),
    debug: () => {},
  } as unknown as ReaderContext;
  const host = {
    sectionLocInfo: [
      { startLoc: 1, locCount: 59 },
      { startLoc: 60, locCount: 54 },
    ],
    totalBookSize: 1000,
    totalBookChars: 1000,
    totalBookWords: 200,
    sectionWordCounts: [100, 100],
    sectionCharCounts: [500, 500],
    locWordCounts: new Map(),
    sectionHrefMap: new Map(),
    tocItems: [
      { href: 'ch1.html', label: 'One' },
      { href: 'ch2.html', label: 'Two' },
    ],
    tocStartFractions: new Map([
      ['ch1.html', 0.44],
      ['ch2.html', 0.53],
    ]),
    hrefToSectionIndex: (href: string | undefined) => (href === 'ch2.html' ? 1 : 0),
    chapterStartLoc: (href: string) => STARTS[href] ?? null,
    sectionStartLoc: () => null,
    pageForCfi: () => pages?.at ?? null,
    pageTotal: () => pages?.total ?? null,
    chapterPageSpan: (href: string) => pages?.spans[href] ?? null,
    sectionPageSpan: () => null,
    pageDisplay: pages?.display ?? 'pages',
    progressModeSetting: mode,
    progressModesConfig: () => undefined,
    persistProgressMode: () => {},
    todayReading: () => null,
    finishGoal: () => null,
    recentBookMin: () => null,
    setFocusProgressText: () => {},
    statsPaneEl: null,
    isStatsPaneOpen: () => false,
  } as unknown as StatsHost;
  const stats = new ReadingStats(ctx, host);
  stats.initModeFromSettings();
  stats.setFraction(0.52);
  return stats;
}

describe('ReadingStats chapter locations', () => {
  it('counts the chapter at the top of the page, not the one whose heading foliate saw at its end', () => {
    expect(statsAt({ loc: 59, topEntry: 'ch1.html', foliateEntry: 'ch2.html' }).formatLocLabel()).toBe(
      '📑 loc. 10 of 10'
    );
  });

  it('counts a new chapter from 1 on the page it starts', () => {
    expect(statsAt({ loc: 60, topEntry: 'ch2.html', foliateEntry: 'ch2.html' }).formatLocLabel()).toBe(
      '📑 loc. 1 of 54'
    );
  });
});

describe('ReadingStats page numbers', () => {
  const top = { loc: 59, topEntry: 'ch1.html', foliateEntry: 'ch2.html' };
  const pages = (display: Pages['display']): Pages => ({
    display,
    at: { position: 14, label: 'xii' },
    total: 41,
    spans: { 'ch1.html': { first: 12, last: 19 } },
  });

  it('shows page numbers in the position modes when the setting is Page numbers', () => {
    expect(statsAt(top, 'book-locs', pages('pages')).formatLocLabel()).toBe('📖 p. xii of 41');
    expect(statsAt(top, 'chapter-locs', pages('pages')).formatLocLabel()).toBe('📑 p. 3 of 8');
  });

  it('shows locations when the setting is Locations, or the book has no page numbers', () => {
    expect(statsAt(top, 'book-locs', pages('locations')).formatLocLabel()).toBe('📖 loc. 59 of 113');
    expect(statsAt(top, 'book-locs', null).formatLocLabel()).toBe('📖 loc. 59 of 113');
  });

  it('adds the page stops after the location stops when the setting is Both', () => {
    const stats = statsAt(top, 'chapter-locs', pages('both'));
    expect(stats.formatLocLabel()).toBe('📑 loc. 10 of 10');
    stats.cycleProgressMode();
    expect(stats.formatLocLabel()).toBe('📖 p. xii of 41');
    stats.cycleProgressMode();
    expect(stats.formatLocLabel()).toBe('📑 p. 3 of 8');
    stats.cycleProgressMode();
    expect(stats.formatLocLabel()).toMatch(/^📖 /); // on to the book's time remaining
  });

  it('skips the page stops in a book without page numbers, even with Both', () => {
    const stats = statsAt(top, 'chapter-locs', { ...pages('both'), total: 0, at: null as never });
    stats.cycleProgressMode();
    expect(stats.formatLocLabel()).not.toMatch(/p\./);
  });

  it('skips a page stop with no page here, rather than show the location before it again', () => {
    // A cover before page i: no page in the book or the chapter.
    const cover = statsAt(top, 'chapter-locs', { ...pages('both'), at: null as never });
    cover.cycleProgressMode();
    expect(cover.formatLocLabel()).not.toMatch(/loc\.|p\./); // straight on to the book's time remaining
    // A page in the book, but none worked out for the chapter.
    const noSpan = statsAt(top, 'chapter-locs', { ...pages('both'), spans: {} });
    noSpan.cycleProgressMode();
    expect(noSpan.formatLocLabel()).toBe('📖 p. xii of 41');
    noSpan.cycleProgressMode();
    expect(noSpan.formatLocLabel()).not.toMatch(/^📑/);
  });

  it('shows a page stop left over from another book, or from Both, as its position mode', () => {
    expect(statsAt(top, 'book-page-numbers', null).formatLocLabel()).toBe('📖 loc. 59 of 113');
    expect(statsAt(top, 'chapter-page-numbers', pages('locations')).formatLocLabel()).toBe('📑 loc. 10 of 10');
    expect(statsAt(top, 'chapter-page-numbers', pages('pages')).formatLocLabel()).toBe('📑 p. 3 of 8');
  });
});
