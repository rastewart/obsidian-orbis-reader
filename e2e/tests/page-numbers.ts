// A printed edition's page numbers, as the location index finds them in a real book in the real reader: every page of
// the list placed, "of N", and the page at the top of a chapter. See docs/design/page-numbers.md; the books are in
// `scripts/fixtures/books.ts`. The unit tests (`page-index.test.ts`) check the same books under jsdom; this checks that
// foliate in Obsidian agrees, the top of the page included.

import {
  annotationRowPositions,
  closeBooks,
  dropStoredPages,
  generateNotes,
  goToLocation,
  markParagraphs,
  openBook,
  openOrbisLink,
  pageBreaksShown,
  pageNumbers,
  readerShows,
  setDeviceValue,
  setSettingLive,
  storedPages,
  tapProgressChip,
  turnTo,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/page-numbers.epub';

const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
const NUMBERED = Array.from({ length: 41 }, (_, i) => String(i + 1)).filter((l) => l !== '17');

/** Opens a book and waits for its location index, which the page numbers come from. */
async function openIndexed(page: Parameters<E2eTest['run']>[0]['page'], path: string): Promise<void> {
  await page.run(openBook, path, 30_000);
  await dismissDialogs(page);
  await page.run(pageNumbers, 30_000);
}

const row = (rows: [string, string | null][], name: string) => rows.find(([label]) => label === name)?.[1];

type Shown = Awaited<ReturnType<typeof pageBreaksShown>>;

/** The page breaks on screen, once `done` holds: a setting changed live reloads the sections, which takes a moment. */
async function breaksWhen(page: Parameters<E2eTest['run']>[0]['page'], done: (s: Shown) => boolean): Promise<Shown> {
  let last: Shown | null = null;
  for (let wait = 0; wait < 40; wait++) {
    try {
      last = await page.run(pageBreaksShown);
      if (done(last)) return last;
    } catch {
      /* between sections while they reload */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`the page breaks did not settle: ${JSON.stringify(last?.marks.map((m) => m.label))}`);
}

export const pageNumberTests: E2eTest[] = [
  {
    name: 'a book with page numbers has every page of its list, and the page at the top of each chapter',
    async run({ page }) {
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      const found = await page.run(pageNumbers, 30_000);
      expect(
        found.labels.join(' ') === [...ROMAN, ...NUMBERED, '[42]'].join(' '),
        `the pages were ${found.labels.join(' ')}`
      );
      expect(found.total === 41, `"of N" was ${found.total}, not 41`);
      // A chapter that opens a page, one that starts partway down page 24, and one wholly on page 31.
      for (const [file, label] of [
        ['chapter-1.xhtml', '1'],
        ['chapter-3.xhtml', '24'],
        ['chapter-4.xhtml', '31'],
        ['chapter-5.xhtml', '32'],
      ]) {
        await page.run(turnTo, file, 0);
        const { top } = await page.run(pageNumbers, 5_000);
        expect(top === label, `at the top of ${file} the page was ${top}, not ${label}`);
      }
      // Reopened, from the cache: the same pages.
      await page.run(closeBooks);
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      const again = await page.run(pageNumbers, 30_000);
      expect(again.labels.length === found.labels.length, `reopened, it had ${again.labels.length} pages`);
    },
  },
  {
    name: 'an EPUB 2 book has the page numbers of its NCX, and a broken page list gives none',
    async run({ page }) {
      await page.run(openBook, 'fixtures/page-numbers-ncx.epub', 30_000);
      await dismissDialogs(page);
      const ncx = await page.run(pageNumbers, 30_000);
      expect(ncx.labels.join(' ') === 'i ii 1 2 3 4 5 6 7 8', `the NCX book's pages were ${ncx.labels.join(' ')}`);
      expect(ncx.total === 8, `the NCX book's "of N" was ${ncx.total}`);
      await page.run(openBook, 'fixtures/broken-page-list.epub', 30_000);
      await dismissDialogs(page);
      const broken = await page.run(pageNumbers, 30_000);
      expect(broken.labels.length === 0, `the broken list gave ${broken.labels.length} pages`);
      expect(broken.total === null, `the broken list gave "of ${broken.total}"`);
    },
  },
  {
    name: 'the reader shows page numbers: the indicator, the Stats tab, the contents and Go to',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await openIndexed(page, BOOK);
      await page.run(turnTo, 'chapter-3.xhtml', 0);
      const shows = await page.run(readerShows);
      expect(shows.chip === '📖 p. 24 of 41', `the indicator showed "${shows.chip}"`);
      expect(shows.spoken === 'page 24 of 41 in the book', `the indicator was read as "${shows.spoken}"`);
      expect(row(shows.stats, 'Page') === '24 of 41', `the Stats tab's Page row was "${row(shows.stats, 'Page')}"`);
      const chapterPage = row(shows.stats, 'Chapter page');
      expect(chapterPage === '1 of 8', `the Stats tab's Chapter page row was "${chapterPage}"`);
      expect(row(shows.stats, 'Location') != null, 'the Stats tab lost its Location row');
      // Each entry with the page it begins on, as the book's own contents page prints them.
      for (const [entry, label] of [
        ['Contents', 'iii'],
        ['Foreword', 'iv'],
        ['Chapter One: The Pilot House', '1'],
        ['Chapter Three: The Ferry Timetable', '24'],
        ['Chapter Four: An Interval', '31'],
        ['Index', '40'],
        ['About This Edition', '[42]'],
      ]) {
        expect(
          row(shows.contents, entry) === label,
          `${entry} showed page ${row(shows.contents, entry)}, not ${label}`
        );
      }

      const roman = await page.run(goToLocation, 'XII', 'page');
      expect(roman.choice, 'Go to offered no Page / Location choice');
      expect(!roman.open, `Go to page xii was refused: "${roman.hint}"`);
      // The screen the page starts on: in Paged mode its top can still be on the page before, as with a location.
      const landed = await page.run(pageNumbers, 5_000);
      expect(landed.top === 'xii' || landed.top === 'xi', `Go to page XII landed on page ${landed.top}`);
      const missing = await page.run(goToLocation, '17', 'page');
      expect(missing.open && /no page 17/.test(missing.hint), `Go to page 17 said "${missing.hint}"`);
      const mid = await page.run(goToLocation, '31', 'page');
      expect(!mid.open, `Go to page 31 was refused: "${mid.hint}"`);
      const landed31 = await page.run(pageNumbers, 5_000);
      expect(landed31.top === '31' || landed31.top === '30', `Go to page 31 landed on page ${landed31.top}`);
    },
  },
  {
    name: 'Both adds the page stops to the cycle, and Locations shows no page numbers',
    async run({ page }) {
      await page.run(setDeviceValue, 'pageNumbersOrLocations', 'both');
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await openIndexed(page, BOOK);
      await page.run(turnTo, 'chapter-3.xhtml', 0);
      const seen: string[] = [(await page.run(readerShows)).chip];
      for (let tap = 0; tap < 3; tap++) {
        await page.run(tapProgressChip);
        seen.push((await page.run(readerShows)).chip);
      }
      expect(
        /^📖 loc\. /.test(seen[0]) &&
          /^📑 loc\. /.test(seen[1]) &&
          seen[2] === '📖 p. 24 of 41' &&
          seen[3] === '📑 p. 1 of 8',
        `the cycle went ${seen.join(' → ')}`
      );

      await page.run(setDeviceValue, 'pageNumbersOrLocations', 'locations');
      await openIndexed(page, BOOK);
      await page.run(turnTo, 'chapter-3.xhtml', 0);
      const shows = await page.run(readerShows);
      // The chapter's page stop, left from the cycle above, shows as its position mode.
      expect(/^📑 loc\. /.test(shows.chip), `with Locations the indicator showed "${shows.chip}"`);
      expect(
        shows.contents.every(([, label]) => label === null),
        'with Locations the contents showed page numbers'
      );
      expect(row(shows.stats, 'Page') === '24 of 41', 'with Locations the Stats tab lost its Page row');
      const bar = await page.run(goToLocation, '', undefined);
      expect(bar.choice && /approximate/.test(bar.hint), `with Locations Go to opened on "${bar.hint}"`);

      await openIndexed(page, 'fixtures/broken-page-list.epub');
      const none = await page.run(readerShows);
      expect(
        none.contents.every(([, label]) => label === null),
        'a book without page numbers showed some'
      );
      expect(!none.stats.some(([label]) => label === 'Page'), 'a book without page numbers had a Page row');
      const plain = await page.run(goToLocation, '', undefined);
      expect(!plain.choice, 'a book without page numbers offered Page in Go to');
    },
  },
  {
    name: 'Show page breaks in the text draws | p. 3 › where each page begins, and leaves the text as it was',
    async run({ page }) {
      await page.run(setDeviceValue, 'pageNumbersOrLocations', 'pages');
      await openIndexed(page, BOOK);
      await page.run(turnTo, 'chapter-1.xhtml', 0);
      const off = await breaksWhen(page, () => true);
      expect(off.marks.length === 0, `off by default, ${off.marks.length} page breaks were drawn`);

      // Turned on in Settings: the open book follows, without being reopened.
      await page.run(setSettingLive, 'showPageBreaks', true);
      const on = await breaksWhen(page, (s) => s.marks.length > 0);
      const want = ['1', '2', '3', '4', '5', '6', '7', '8'].map((l) => `| p. ${l} ›`);
      expect(
        on.marks.map((m) => m.label).join(' ') === want.join(' '),
        `chapter one's page breaks were ${on.marks.map((m) => m.label).join(' ')}`
      );
      // Page 3 starts partway through a paragraph: drawn there, inline, small and muted.
      const three = on.marks.find((m) => m.label === '| p. 3 ›');
      expect(!!three && three.drawn !== 'none' && three.drawn !== 'normal', `page 3 drew "${three?.drawn}"`);
      expect(three?.display === 'inline', `page 3 was drawn ${three?.display}, not inline`);
      expect(three?.opacity === '0.5', `page 3 was drawn at opacity ${three?.opacity}`);
      expect(!!three?.smaller, 'page 3 was drawn no smaller than the text');
      expect(on.text === off.text, "the page breaks changed the section's text");

      // Never with Locations.
      await page.run(setSettingLive, 'pageNumbersOrLocations', 'locations');
      const locs = await breaksWhen(page, (s) => s.marks.length === 0);
      expect(locs.text === off.text, "with Locations the section's text changed");

      await page.run(setSettingLive, 'pageNumbersOrLocations', 'pages');
      await breaksWhen(page, (s) => s.marks.length === want.length);
      await page.run(setSettingLive, 'showPageBreaks', false);
      await breaksWhen(page, (s) => s.marks.length === 0);
    },
  },
  {
    name: 'a passage selection stores the page it begins on, and gets it back on open if it was lost',
    async run({ page }) {
      await page.run(setDeviceValue, 'pageNumbersOrLocations', 'pages');
      await openIndexed(page, BOOK);
      // The section with enough paragraphs after the front matter: numbered pages.
      await page.run(markParagraphs, [0, 2], 300, 2);
      const made = await page.run(storedPages);
      expect(made.length >= 2, `there were ${made.length} marks`);
      expect(
        made.every((m) => m.stored !== null && m.stored === m.now),
        `the marks stored ${JSON.stringify(made)}`
      );

      // Rewritten without the field, as an older version on another device would: the next open puts it back.
      await page.run(dropStoredPages);
      expect(
        (await page.run(storedPages)).every((m) => m.stored === null),
        'the stored pages were not dropped'
      );
      await page.run(closeBooks);
      await openIndexed(page, BOOK);
      const back = await page.run(storedPages);
      expect(
        back.length === made.length && back.every((m) => m.stored !== null && m.stored === m.now),
        `reopened, the marks stored ${JSON.stringify(back)}`
      );

      const withPages = await page.run(generateNotes, 'notes/Page Numbers (pages).md');
      expect(
        back.every((m) => withPages.includes(`[p. ${m.stored}](obsidian://orbis-nav`)),
        `the note's links did not say the pages ${JSON.stringify(back.map((m) => m.stored))}`
      );

      // The Annotations tab says the page, as the setting asks; with Locations, the location.
      const rows = await page.run(annotationRowPositions);
      expect(
        rows.length >= 2 && rows.every((r, i) => r === `p. ${back[i].stored}`),
        `the Annotations tab showed ${JSON.stringify(rows)} for pages ${JSON.stringify(back.map((m) => m.stored))}`
      );
      await page.run(setDeviceValue, 'pageNumbersOrLocations', 'locations');
      await openIndexed(page, BOOK);
      const locRows = await page.run(annotationRowPositions);
      // A generated note's links say the page with Page numbers, the location with Locations.
      const withLocs = await page.run(generateNotes, 'notes/Page Numbers (locations).md');
      expect(/\[loc\. \d+\]\(obsidian:\/\/orbis-nav/.test(withLocs), 'with Locations the note linked no location');
      expect(!/\[p\. /.test(withLocs), 'with Locations the note linked a page');
      expect(
        locRows.length >= 2 && locRows.every((r) => /^loc\. \d+$/.test(r)),
        `with Locations it showed ${JSON.stringify(locRows)}`
      );
    },
  },
  {
    name: 'a page= link goes to that page, and to a location in a book without page numbers',
    async run({ page }) {
      await page.run(setDeviceValue, 'progressMode', 'book-locs');
      await openIndexed(page, BOOK);
      const link = (p: string, book = BOOK) =>
        `obsidian://orbis-nav?file=${encodeURIComponent(book)}&page=${encodeURIComponent(p)}`;
      // The screen the page starts on: its top can still be on the page before, as with Go to.
      for (const [asked, landed] of [
        ['24', ['24', '23']],
        ['XII', ['xii', 'xi']],
        ['p. 31', ['31', '30']],
      ] as const) {
        await page.run(openOrbisLink, link(asked));
        await new Promise((r) => setTimeout(r, 1500));
        const { top } = await page.run(pageNumbers, 5_000);
        expect((landed as readonly string[]).includes(top ?? ''), `page=${asked} landed on page ${top}`);
      }

      // A book without page numbers: page= is a location, as it once meant.
      const plain = 'fixtures/broken-page-list.epub';
      await openIndexed(page, plain);
      await page.run(openOrbisLink, link('3', plain));
      await new Promise((r) => setTimeout(r, 1500));
      const at = await page.run(readerShows);
      expect(
        /loc\. [1-3] of/.test(at.chip) || /\b3\b/.test(at.chip),
        `page=3 in a book without page numbers showed "${at.chip}"`
      );
    },
  },
];
