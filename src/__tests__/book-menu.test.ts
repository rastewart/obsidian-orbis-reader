import { describe, expect, it, vi } from 'vitest';
import { addBookMenuItems, type BookMenuHost } from '../book-menu';

vi.mock('../library/title-note', () => ({ titleNoteFor: () => null }));

/** The menu as a list: each item's title, its icon and whether it's grayed, with `—` for a separator. */
function menuOf(settings: Record<string, unknown>, host: Partial<BookMenuHost> = {}): string[] {
  const rows: string[] = [];
  const menu = {
    addSeparator() {
      rows.push('—');
      return menu;
    },
    addItem(build: (item: unknown) => void) {
      const row = { title: '', icon: '', disabled: false };
      const item = {
        setTitle: (v: string) => ((row.title = v), item),
        setIcon: (v: string) => ((row.icon = v), item),
        setDisabled: (v: boolean) => ((row.disabled = v), item),
        onClick: () => item,
      };
      build(item);
      rows.push(`${row.title} [${row.icon}]${row.disabled ? ' (grayed)' : ''}`);
      return menu;
    },
  };
  addBookMenuItems(menu as never, {
    app: {} as never,
    plugin: { settings } as never,
    file: { path: 'Books/sample.epub' } as never,
    toc: () => [],
    overflow: null,
    recall: { enabled: false, hasEntries: () => false, exportList: async () => {} },
    debug: () => {},
    bookLoaded: () => true,
    hasMarks: true,
    openRecordings: () => {},
    openNotes: () => {},
    generateNotes: () => {},
    saveAnnotationsAsPdf: () => {},
    openRecordsSettings: () => {},
    openBookExport: () => {},
    saveBookAsPdf: () => {},
    ...host,
  });
  return rows;
}

/** Listening, Annotations and Conversions, which every book's menu ends with. */
const TAIL = [
  '—',
  'Manage recordings and mixes… [headphones]',
  '—',
  'Open notes [file-text]',
  'Generate notes… [orbis-annotations]',
  'Save annotations as PDF… [orbis-annotations]',
  'Reading record settings… [database]',
  '—',
  'Save as Markdown… [orbis-conversion]',
  'Save as PDF… [orbis-conversion]',
];

describe("the book's ⋯ menu", () => {
  it('has Show reading data, then Listening, Annotations and Conversions, with every switch off', () => {
    expect(menuOf({})).toEqual(['—', 'Show reading data [book-open]', ...TAIL]);
  });

  it('adds the reading streaks and goals group under Show reading data, with Mark as finished while the Library is off', () => {
    expect(menuOf({ historyEnabled: true }).slice(0, 5)).toEqual([
      '—',
      'Show reading data [book-open]',
      '—',
      'Set a finish-by date… [calendar-clock]',
      'Mark as finished [calendar-clock]',
    ]);
  });

  it('leaves Mark as finished to Set reading status… while the Library is on, and puts the Library after it', () => {
    expect(menuOf({ historyEnabled: true, libraryEnabled: true }).slice(0, 9)).toEqual([
      '—',
      'Show reading data [book-open]',
      '—',
      'Set a finish-by date… [calendar-clock]',
      '—',
      'Catalog this book [library]',
      'Set reading status… [flag]',
      'Rate this book… [star]',
      '—',
    ]);
  });

  it('grays Save annotations as PDF with nothing marked, and offers the recall list grayed with no entries', () => {
    const rows = menuOf(
      {},
      { hasMarks: false, recall: { enabled: true, hasEntries: () => false, exportList: async () => {} } }
    );
    expect(rows).toContain('Save annotations as PDF… [orbis-annotations] (grayed)');
    expect(rows[rows.indexOf('Save annotations as PDF… [orbis-annotations] (grayed)') + 1]).toBe(
      'Export recall list… [orbis-recall] (grayed)'
    );
  });
});
