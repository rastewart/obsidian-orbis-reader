// The Library, from the reader: a book with no title note is cataloged in one step, and its reading status and rating
// are set and cleared from the book, each written to its title note.

import type { Page } from '../cdp';
import {
  closeBooks,
  closeEveryTab,
  copyVaultFile,
  listLines,
  makeVaultFolder,
  noticeCount,
  noticesSince,
  onSpine,
  openBook,
  openFromShelf,
  openInNewTab,
  orbisCommands,
  otherShelves,
  pickRow,
  readVaultFile,
  removeVaultPath,
  runCommand,
  setNoteProperties,
  setPluginSetting,
  shelfNow,
  shelfPlaces,
  showAll,
  spineColors,
  useNativeMenus,
  vaultFiles,
  writeCover,
  writeVaultFile,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect, until } from '../runner';

const TITLES = 'Library/Titles';
/** Title notes for the reading list, apart from the ones cataloging writes. */
const LISTED = 'Library/Listed';
/** Title notes for the bookshelf. */
const SHELVED = 'Library/Shelved';

/** A title note's frontmatter value for `key`, as written, or undefined. */
const property = (text: string, key: string) =>
  new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(text)?.[1]?.trim().replace(/^"|"$/g, '');

/** Opens the Library on a dashboard with one bookshelf of made-up titles. */
async function openShelf(page: Page, titles: number, count: number | undefined): Promise<void> {
  await page.run(makeVaultFolder, SHELVED);
  for (let i = 0; i < titles; i++) {
    const n = String(i).padStart(3, '0');
    const note = `---\norbis_title_note: true\norbis_note: title\ntitle: Shelf book ${n}\nkind: book\ntags:\n  - e2e-shelf\n---\n`;
    await page.run(writeVaultFile, `${SHELVED}/${n}.md`, note);
  }
  await page.run(setPluginSetting, 'libraryEnabled', true);
  await page.run(setPluginSetting, 'librarySetupDone', true);
  await page.run(setPluginSetting, 'libraryCollections', [
    {
      id: 'e2e-shelf',
      name: 'Shelf',
      ruleSets: [{ match: 'all', rules: [{ field: 'file.tag', op: 'is', value: 'e2e-shelf' }] }],
    },
  ]);
  await page.run(setPluginSetting, 'libraryDashboards', [
    {
      id: 'e2e-shelves',
      name: 'Shelves',
      widgets: [
        {
          id: 'w',
          kind: 'titles',
          collection: 'e2e-shelf',
          view: 'bookshelf',
          expandedView: 'bookshelf',
          count,
          enabled: true,
        },
      ],
    },
  ]);
  await page.run(closeEveryTab);
  expect(await page.run(runCommand, 'orbis-reader:orbis-open-the-library'), 'the Library was not offered');
  await until(
    () => page.run(shelfNow),
    (now) => now.drawn > 0,
    8000,
    'the Library shows no bookshelf'
  );
  // The welcome dialog opens a moment after the first view of a session, and would take the focus.
  await new Promise((r) => setTimeout(r, 2500));
  await dismissDialogs(page);
}

export const libraryTests: E2eTest[] = [
  {
    name: 'a book is cataloged, and its status and rating set from the reader',
    async run({ page, golden }) {
      await page.run(makeVaultFolder, TITLES);
      await page.run(setPluginSetting, 'libraryRecordsFolder', TITLES);
      await page.run(setPluginSetting, 'librarySetupDone', true);
      await page.run(setPluginSetting, 'libraryEnabled', true);

      const book = 'fixtures/resilience/Catalog Copy.epub';
      await page.run(copyVaultFile, 'fixtures/footnotes.epub', book, null);
      await page.run(openBook, book, 30_000);
      await dismissDialogs(page);

      // One step, no dialog: the title note is written in the folder for new title notes.
      let from = await page.run(noticeCount);
      expect(await page.run(runCommand, 'orbis-reader:orbis-catalog-this-book'), 'Catalog this book was not offered');
      const said = await page.run(noticesSince, from, 'Cataloged', 5000);
      expect(
        said.some((n) => n.startsWith('Cataloged ')),
        `cataloging said ${JSON.stringify(said)}`
      );
      const [note] = await until(
        () => page.run(vaultFiles).then((f) => f.filter((p) => p.startsWith(`${TITLES}/`) && p.endsWith('.md'))),
        (f) => f.length === 1,
        10_000,
        'cataloging wrote no title note'
      );
      // Asked of the palette, not run: once Obsidian has indexed the new note, the book is no longer uncataloged.
      await until(
        () => page.run(orbisCommands),
        (offered) => !offered.some((c) => c.id === 'orbis-reader:orbis-catalog-this-book'),
        10_000,
        'Catalog this book is still offered for a book that now has a title note'
      );
      const dates = (text: string) =>
        text
          .replace(/\b\d{4}-\d{2}-\d{2}(T[\d:.]+Z?)?\b/g, '<date>')
          .replace(/^(added|created|modified):.*$/gm, '$1: <date>');
      golden('catalog-title-note.md', dates(await page.run(readVaultFile, note)));

      // Reading status, from the book.
      from = await page.run(noticeCount);
      expect(await page.run(runCommand, 'orbis-reader:orbis-set-reading-status'), 'Set reading status was not offered');
      await page.run(pickRow, 'read');
      expect(
        (await page.run(noticesSince, from, 'Reading status set', 5000)).includes('Reading status set to read'),
        'setting the status said nothing'
      );
      await until(
        () => page.run(readVaultFile, note),
        (t) => property(t, 'reading_status') === 'read',
        5000,
        'the title note does not say the book was read'
      );

      // A rating, then the same rating again, which clears it.
      from = await page.run(noticeCount);
      expect(await page.run(runCommand, 'orbis-reader:orbis-rate-this-book'), 'Rate this book was not offered');
      await page.run(pickRow, '4');
      await until(
        () => page.run(readVaultFile, note),
        (t) => property(t, 'rating') === '4',
        5000,
        'the rating was not written'
      );
      await page.run(runCommand, 'orbis-reader:orbis-rate-this-book');
      await page.run(pickRow, '4');
      const notices = await page.run(noticesSince, from, 'Rating cleared', 5000);
      expect(
        notices.includes('Rated 4 out of 5') && notices.includes('Rating cleared'),
        `rating said ${JSON.stringify(notices)}`
      );
      await until(
        () => page.run(readVaultFile, note),
        (t) => !property(t, 'rating'),
        5000,
        'the rating was not cleared'
      );
      await page.run(closeBooks);
    },
  },
  {
    name: "a reading list's widget follows its title notes, in sight or behind another tab",
    async run({ page }) {
      const day = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
      const [reading, read] = [`${LISTED}/Still Reading.md`, `${LISTED}/Already Read.md`];
      const note = (title: string, status: string) =>
        `---\norbis_title_note: true\norbis_note: title\ntitle: ${title}\nkind: book\ntags:\n  - e2e-list\n${status}---\n`;
      await page.run(makeVaultFolder, LISTED);
      await page.run(writeVaultFile, reading, note('Still Reading', 'reading_status: reading\n'));
      await page.run(writeVaultFile, read, note('Already Read', `reading_status: read\ndate_read: ${day(0)}\n`));

      await page.run(setPluginSetting, 'historyEnabled', true);
      await page.run(setPluginSetting, 'libraryEnabled', true);
      await page.run(setPluginSetting, 'librarySetupDone', true);
      await page.run(setPluginSetting, 'libraryCollections', [
        {
          id: 'e2e-list',
          name: 'Test list',
          ruleSets: [{ match: 'all', rules: [{ field: 'file.tag', op: 'is', value: 'e2e-list' }] }],
          readingGoal: { from: day(-2), by: day(30) },
        },
      ]);
      await page.run(setPluginSetting, 'libraryDashboards', [
        {
          id: 'e2e-dashboard',
          name: 'Test',
          widgets: [{ id: 'w', kind: 'titles', collection: 'e2e-list', view: 'list', enabled: true }],
        },
      ]);
      const line = (start: string, what: string) =>
        until(
          () => page.run(listLines),
          (lines) => lines.length === 1 && lines[0].startsWith(start),
          8000,
          what
        );
      expect(await page.run(runCommand, 'orbis-reader:orbis-open-the-library'), 'the Library was not offered');
      await line('1 of 2 read', 'the widget does not show the reading list');
      // The Library repaints for the first change after it opens, whatever it is, which would hide a change it skips.
      await page.run(setNoteProperties, reading, { comment: 'unrelated' });
      await new Promise((r) => setTimeout(r, 1500));

      await page.run(setNoteProperties, reading, { reading_status: 'read', date_read: day(0) });
      await line('2 of 2 read', 'the widget did not follow a status set while it was in sight');

      // Behind another tab: the change is made while nothing can be drawn, and shows once the Library is back.
      await page.run(openInNewTab, read);
      await page.run(setNoteProperties, reading, { reading_status: 'reading' });
      await new Promise((r) => setTimeout(r, 1500));
      await page.run(runCommand, 'orbis-reader:orbis-open-the-library');
      await line('1 of 2 read', 'the widget did not follow a status set while it was hidden');

      await page.run(setNoteProperties, reading, { tags: ['another'] });
      await line('1 of 1 read', 'the widget did not follow a tag taken off a note');
      await page.run(removeVaultPath, LISTED);
    },
  },
  {
    name: 'a bookshelf shows the cover of a book you select, and the keyboard goes along it',
    async run({ page }) {
      await openShelf(page, 60, 30);
      const start = await page.run(shelfNow);
      expect(start.shelves === 1 && start.out === null, `at first: ${JSON.stringify(start)}`);
      expect(start.tabStops === 1, `Tab stops ${start.tabStops} times on one shelf`);

      // A second book on the same shelf: the first is put back, and only one is ever out.
      for (const title of ['Shelf book 003', 'Shelf book 002']) {
        await page.run(onSpine, title, 'select');
        await until(
          () => page.run(shelfNow),
          (now) => now.out === title && now.panels === 1 && now.inView,
          4000,
          `${title} did not come out`
        );
      }
      await page.run(onSpine, 'Shelf book 002', 'select');
      await until(
        () => page.run(shelfNow),
        (now) => now.out === null && now.panels === 0,
        4000,
        'selecting the cover did not put the book back'
      );

      await page.run(onSpine, 'Shelf book 002', 'focus');
      const at = async (key: 'ArrowRight' | 'ArrowLeft' | 'Home' | 'End', want: string) => {
        await page.press(key);
        const now = await page.run(shelfNow);
        expect(now.focus === want && now.focusInView, `${key} went to ${JSON.stringify(now)}, not ${want}`);
      };
      await at('ArrowRight', 'Shelf book 003');
      await at('ArrowLeft', 'Shelf book 002');
      await at('End', 'Shelf book 029');
      await at('ArrowRight', 'Shelf book 029');
      await at('Home', 'Shelf book 000');
      await page.press('Enter');
      const out = await until(
        () => page.run(shelfNow),
        (now) => now.out === 'Shelf book 000',
        4000,
        'Enter did not take the book out'
      );
      expect(out.file === null, `Enter opened ${out.file}`);
      await page.press('Escape');
      await until(
        () => page.run(shelfNow),
        (now) => now.out === null && now.focus === 'Shelf book 000',
        4000,
        'Escape did not put the book back'
      );

      await page.run(onSpine, 'Shelf book 001', 'select');
      await until(
        () => page.run(shelfNow),
        (now) => now.out === 'Shelf book 001',
        4000,
        'Shelf book 001 did not come out'
      );
      // The select that closes the menu does nothing else. The next one puts the book back.
      await new Promise((r) => setTimeout(r, 700)); // fully open, so nothing is moving
      await page.run(useNativeMenus, false);
      const { more, empty } = await page.run(shelfPlaces);
      const menus = () => page.run(() => document.querySelectorAll('.menu').length);
      await page.click(more.x, more.y);
      await until(menus, (n) => n === 1, 3000, 'the menu did not open');
      await new Promise((r) => setTimeout(r, 500)); // a select right after it opens doesn't close it
      await page.click(empty.x, empty.y);
      await until(menus, (n) => n === 0, 3000, 'the menu did not close');
      await new Promise((r) => setTimeout(r, 500));
      expect((await page.run(shelfNow)).out === 'Shelf book 001', 'closing the menu put the book back');
      await page.click(empty.x, empty.y);
      await until(
        () => page.run(shelfNow),
        (now) => now.out === null && now.panels === 0,
        4000,
        'selecting the empty shelf did not put the book back'
      );
      await page.run(useNativeMenus, null);
      await page.run(onSpine, 'Shelf book 001', 'select');
      await until(
        () => page.run(shelfNow),
        (now) => now.out === 'Shelf book 001',
        4000,
        'Shelf book 001 did not come out again'
      );
      await page.run(openFromShelf);
      await until(
        () => page.run(shelfNow),
        (now) => now.file === `${SHELVED}/001.md`,
        5000,
        "the panel's button did not open the title note"
      );
      await page.run(removeVaultPath, SHELVED);
    },
  },
  {
    name: 'the spines on a bookshelf take their colors from the covers',
    async run({ page }) {
      await openShelf(page, 4, undefined);
      const drawn = await page.run(spineColors);
      const covers: [string, string][] = [
        ['#ffffff', '#c01020'],
        ['#103080', '#ffffff'],
      ];
      for (const [i, cover] of [...covers, null].entries()) {
        await page.run(writeCover, `${SHELVED}/${i}.png`, cover);
        await page.run(setNoteProperties, `${SHELVED}/00${i}.md`, { cover: `[[${SHELVED}/${i}.png]]` });
      }
      const now = await until(
        () => page.run(spineColors),
        (now) => now['Shelf book 000']?.color === '#c01020' && now['Shelf book 001']?.color === '#103080',
        8000,
        'the spines did not take the colors of their covers'
      );
      for (const title of ['Shelf book 002', 'Shelf book 003'])
        expect(
          now[title].color === drawn[title].color,
          `${title} went from ${drawn[title].color} to ${now[title].color}`
        );

      for (const [title, cover] of [
        ['Shelf book 000', 'image'],
        ['Shelf book 002', 'drawn'],
      ]) {
        await page.run(onSpine, title, 'select');
        await until(
          async () => [(await page.run(shelfNow)).out, (await page.run(spineColors))[title]?.cover],
          ([out, shows]) => out === title && shows === cover,
          4000,
          `${title} did not show its cover as ${cover}`
        );
      }
      await page.run(removeVaultPath, SHELVED);
    },
  },
  {
    name: 'Show all on a bookshelf fills several shelves, and a book moves only its own shelf',
    async run({ page }) {
      // With no limit on the titles, the page of shelves is still offered.
      await openShelf(page, 200, undefined);
      const long = await page.run(shelfNow);
      expect(long.drawn < 150, `the long shelf has all of its books on the page: ${long.drawn}`);
      expect(await page.run(showAll), 'Show all was not offered');
      const all = await until(
        () => page.run(shelfNow),
        (now) => now.shelves > 3 && now.emptyInView === 0,
        5000,
        'Show all did not show several shelves'
      );
      expect(all.drawn < 200, `every book is on the page: ${all.drawn}`);

      const before = await page.run(otherShelves, 'Shelf book 002');
      expect(before.length > 10, `only ${before.length} books on the other shelves`);
      await page.run(onSpine, 'Shelf book 002', 'select');
      await until(
        () => page.run(shelfNow),
        (now) => now.out === 'Shelf book 002' && now.inView,
        4000,
        'the book did not come out'
      );
      const after = await page.run(otherShelves, 'Shelf book 002');
      expect(after.join() === before.join(), 'books on the other shelves moved');

      // Down to the next shelf, and to the last book, which wasn't on the page before.
      await page.run(onSpine, 'Shelf book 000', 'focus');
      await page.press('ArrowDown');
      const down = await page.run(shelfNow);
      expect(down.focusShelf === 1 && down.focusInView, `ArrowDown went to ${JSON.stringify(down)}`);
      for (let i = 0; i < all.shelves; i++) await page.press('ArrowDown');
      await page.press('End');
      const last = await page.run(shelfNow);
      expect(last.focus === 'Shelf book 199' && last.focusInView, `the last book: ${JSON.stringify(last)}`);
      expect(last.emptyInView === 0, `${last.emptyInView} shelves on the screen have no books`);
      await page.run(removeVaultPath, SHELVED);
    },
  },
];
