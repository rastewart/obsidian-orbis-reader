import { type App, TFile } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listsMarkedRead } from '../history-lists';
import { markBookFinished } from '../mark-finished';
import { localDate } from '../reading-history';
import * as lists from '../reading-lists';

vi.mock('../library/title-note', () => ({ titleNoteFor: () => note }));
const histories = vi.hoisted(() => ({ files: [] as unknown[] }));
vi.mock('../history-store', () => ({ readBookHistories: () => Promise.resolve(histories.files) }));

const NOTE = 'library/A.md';
const file = (path: string): TFile => Object.assign(new TFile(), { path, extension: path.split('.').pop() });
const note = file(NOTE);
const book = file('a.epub');

/** A vault with one title note, whose metadata cache keeps `values` whatever is written to `fm`. */
function vault(values: Record<string, unknown>): { app: App; fm: Record<string, unknown> } {
  const cached = { orbis_note: 'title', title: 'A', ...values };
  const fm = { ...cached };
  const app = {
    vault: {
      getAbstractFileByPath: () => note,
      getMarkdownFiles: () => [note],
      getFiles: () => [note, book],
    },
    metadataCache: { getFileCache: () => ({ frontmatter: cached }) },
    fileManager: {
      processFrontMatter: async (_note: TFile, change: (fm: Record<string, unknown>) => void) => change(fm),
    },
  } as unknown as App;
  return { app, fm };
}

beforeEach(() => vi.useFakeTimers({ now: new Date(2026, 11, 22, 9) }));
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  histories.files = [];
});

describe('a book marked finished with the Library on', () => {
  /** The note's status and date read after the book is marked, with what its `.orbis` holds and its note's date. */
  const statusAfter = async (
    status: string,
    date: string,
    orbis: { finished?: string[]; historyRemoved?: string[] } = {},
    dateRead = ''
  ): Promise<unknown[]> => {
    const { app, fm } = vault({ reading_status: status, date_read: dateRead });
    const goal = { ...orbis, finished: [...(orbis.finished ?? []), date] };
    const hub = { markFinished: () => Promise.resolve(true), goalOf: () => goal };
    const plugin = { app, history: hub, settings: { historyEnabled: true, libraryEnabled: true } };
    await markBookFinished(plugin as never, book, hub as never, date);
    return [fm.reading_status, fm.date_read];
  };

  it('marks its note read on the date', async () => {
    expect(await statusAfter('interested', '2026-06-01')).toEqual(['read', '2026-06-01']);
    expect(await statusAfter('reading', localDate(Date.now()))).toEqual(['read', '2026-12-22']);
  });

  /** Another device's history of the book, with `sec` read on `date`. */
  const readOn = (date: string, sec: number): void => {
    histories.files = [
      { deviceId: 'phone', days: { [date]: { sessions: [{ start: 1, readSec: sec, listenSec: 0 }] } } },
    ];
  };

  it('marks a book finished days ago read, with no reading since', async () => {
    readOn('2026-12-20', 1800);
    expect(await statusAfter('reading', '2026-12-20')).toEqual(['read', '2026-12-20']);
  });

  it('marks a second time through read as well, and keeps the first date', async () => {
    const before = { finished: ['2025-03-01'] };
    expect(await statusAfter('reading', '2026-12-20', before, '2025-03-01')).toEqual(['read', '2025-03-01']);
  });

  it('leaves a book read since the date alone, as it is being read again', async () => {
    readOn('2026-12-21', 1800);
    expect(await statusAfter('reading', '2026-06-01')).toEqual(['reading', '']);
  });

  it('leaves a book finished later than the date alone', async () => {
    expect(await statusAfter('reading', '2026-06-01', { finished: ['2026-09-01'] })).toEqual(['reading', '']);
    expect(await statusAfter('reading', '2026-06-01', {}, '2026-09-01')).toEqual(['reading', '2026-09-01']);
  });

  it("compares the note's date as far as it was written, and ignores text that isn't a date", async () => {
    for (const typed of ['March 2025', 'Dec 20, 2026', '2026-12-20T09:00', '2026', 'soon'])
      expect(await statusAfter('reading', '2026-12-20', {}, typed)).toEqual(['read', typed]);
    for (const typed of ['2026-09', '2026-09-01T09:00'])
      expect(await statusAfter('reading', '2026-06-01', {}, typed)).toEqual(['reading', typed]);
  });

  it('takes no notice of under a minute since the date, or of a session removed', async () => {
    readOn('2026-12-21', 40);
    expect(await statusAfter('reading', '2026-12-20')).toEqual(['read', '2026-12-20']);
    readOn('2026-12-21', 1800);
    expect(await statusAfter('reading', '2026-12-20', { historyRemoved: ['phone@1'] })).toEqual(['read', '2026-12-20']);
  });
});

describe('a reading list when a book is marked read', () => {
  it('counts the book on the date it was finished, before the metadata cache has it', () => {
    const { app } = vault({ reading_status: 'interested', date_read: '' });
    const counted: unknown[] = [];
    vi.spyOn(lists, 'readingListsOf').mockImplementation((_lists, _notes, override) => {
      counted.push(override?.member.dateRead);
      return [];
    });
    const goal = { id: 'c', name: 'C', readingGoal: { from: '2026-12-01', by: '2026-12-31' } };
    const settings = { historyEnabled: true, libraryEnabled: true, libraryCollections: [goal] };
    listsMarkedRead(app, settings, NOTE, '2026-06-01');
    expect(counted).toEqual(['', '2026-06-01']);
  });
});
