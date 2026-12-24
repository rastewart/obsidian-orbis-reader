// The Library, from the reader: a book with no title note is cataloged in one step, and its reading status and rating
// are set and cleared from the book, each written to its title note.

import {
  closeBooks,
  copyVaultFile,
  listLines,
  makeVaultFolder,
  noticeCount,
  noticesSince,
  openBook,
  openInNewTab,
  orbisCommands,
  pickRow,
  readVaultFile,
  removeVaultPath,
  runCommand,
  setNoteProperties,
  setPluginSetting,
  vaultFiles,
  writeVaultFile,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect, until } from '../runner';

const TITLES = 'Library/Titles';
/** Title notes for the reading list, apart from the ones cataloging writes. */
const LISTED = 'Library/Listed';

/** A title note's frontmatter value for `key`, as written, or undefined. */
const property = (text: string, key: string) =>
  new RegExp(`^${key}:[ \\t]*(.*)$`, 'm').exec(text)?.[1]?.trim().replace(/^"|"$/g, '');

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
];
