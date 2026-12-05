import type { App, TFile } from 'obsidian';
import { describe, expect, it } from 'vitest';
import type { RecallEntry, RecallReview } from '../recall/recall-entry';
import {
  addRecallReviews,
  deleteRecallEntry,
  RECALL_CHANGED_EVENT,
  readRecall,
  rebuildRecallFile,
  recallDeviceFilePath,
  recallFileParts,
  recallFilePath,
  saveRecallEntry,
  saveRecallSettings,
} from '../recall/recall-store';
import { type DeviceRecallFile, entryRecord, type RecallState, reviewsRecord } from '../sync/recall';

const DEVICE = 'thismac00001';
const OTHER = 'thephone0001';
const book = { path: 'Books/Sample.epub', name: 'Sample.epub' } as TFile;

/** An in-memory vault: the slice of the adapter the recall files use, and this device's id. */
function fakeApp() {
  const files = new Map<string, string>();
  const dirs = new Set<string>();
  const events: unknown[][] = [];
  const app = {
    vault: {
      adapter: {
        // A folder exists once something is in it, as it does in a real vault.
        exists: async (path: string) =>
          files.has(path) || dirs.has(path) || [...files.keys()].some((p) => p.startsWith(`${path}/`)),
        read: async (path: string) => {
          const v = files.get(path);
          if (v === undefined) throw new Error(`not found: ${path}`);
          return v;
        },
        write: async (path: string, data: string) => {
          files.set(path, data);
        },
        mkdir: async (path: string) => {
          dirs.add(path);
        },
        list: async (path: string) => {
          const prefix = `${path}/`;
          return {
            files: [...files.keys()].filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/')),
            folders: [],
          };
        },
      },
    },
    workspace: { trigger: (...args: unknown[]) => events.push(args) },
    loadLocalStorage: () => DEVICE,
    saveLocalStorage: () => {},
  } as unknown as App;
  return { app, files, events };
}

const entry = (id: string, createdAt = 1): RecallEntry => ({
  id,
  text: id,
  kind: 'term',
  source: { cfiRange: `epubcfi(/6/4!/4/${createdAt})`, selectedText: id, sentence: `${id}.` },
  senses: [],
  createdAt,
});
const review = (entryId: string, at: number): RecallReview => ({ entryId, at, card: 'meaning', result: 'good' });
const version = (minute: number) => ({ at: `2026-12-01T09:${String(minute).padStart(2, '0')}:00.000Z`, clock: 0 });
const combined = (files: Map<string, string>): RecallState =>
  JSON.parse(files.get(recallFilePath(book.path)) ?? '{}') as RecallState;
/** This device's own recall file, as written. */
const mineIn = (files: Map<string, string>): DeviceRecallFile =>
  JSON.parse(files.get(recallDeviceFilePath(book.path, DEVICE)) ?? '{}') as DeviceRecallFile;

describe('recall file names', () => {
  it('puts the files beside the book, in its data folder', () => {
    expect(recallDeviceFilePath(book.path, DEVICE)).toBe(`Books/!orbis-data/Sample.epub.recall.${DEVICE}.json`);
    expect(recallFilePath(book.path)).toBe('Books/!orbis-data/Sample.epub.recall.json');
    expect(recallFilePath('Top.epub')).toBe('!orbis-data/Top.epub.recall.json');
  });

  it('knows a device file from its name, and nothing else', () => {
    expect(recallFileParts(`Books/!orbis-data/Sample.epub.recall.${OTHER}.json`)).toEqual({
      bookPath: 'Books/Sample.epub',
      device: OTHER,
    });
    expect(recallFileParts(`!orbis-data/Top.epub.recall.${OTHER}.json`)).toEqual({
      bookPath: 'Top.epub',
      device: OTHER,
    });
    expect(recallFileParts('Books/!orbis-data/Sample.epub.recall.json')).toBeNull();
    expect(recallFileParts(`Books/!orbis-data/Sample.epub.recall-index.${OTHER}.json`)).toBeNull();
    expect(recallFileParts(`Books/!orbis-data/Sample.epub.marks.${OTHER}.json`)).toBeNull();
  });
});

describe('saving', () => {
  it("writes the change to this device's file and rebuilds the combined file", async () => {
    const { app, files, events } = fakeApp();
    const state = await saveRecallEntry(app, book, entry('obdurate'));
    expect(state.entries.map((e) => e.id)).toEqual(['obdurate']);
    const mine = mineIn(files);
    expect(mine.device).toBe(DEVICE);
    expect(mine.records).toHaveLength(1);
    expect(combined(files).entries.map((e) => e.id)).toEqual(['obdurate']);
    expect(events).toContainEqual([RECALL_CHANGED_EVENT, book.path]);
  });

  it("keeps one record per entry in this device's file, the latest", async () => {
    const { app, files } = fakeApp();
    await saveRecallEntry(app, book, entry('a'));
    await saveRecallEntry(app, book, { ...entry('a'), notes: 'edited' });
    const mine = mineIn(files);
    expect(mine.records).toHaveLength(1);
    expect((await readRecall(app, book)).entries[0].notes).toBe('edited');
  });

  it('runs two saves made at once one after the other, so neither loses the other', async () => {
    const { app } = fakeApp();
    await Promise.all([saveRecallEntry(app, book, entry('a', 1)), saveRecallEntry(app, book, entry('b', 2))]);
    expect((await readRecall(app, book)).entries.map((e) => e.id)).toEqual(['a', 'b']);
  });

  it('deletes an entry', async () => {
    const { app } = fakeApp();
    await saveRecallEntry(app, book, entry('a'));
    const state = await deleteRecallEntry(app, book, 'a');
    expect(state.entries).toEqual([]);
  });

  it('saves the switch for adding automatically', async () => {
    const { app } = fakeApp();
    expect((await readRecall(app, book)).settings.addAutomatically).toBe(false);
    await saveRecallSettings(app, book, { addAutomatically: true, sentencesAnywhere: false });
    expect((await readRecall(app, book)).settings.addAutomatically).toBe(true);
  });
});

describe('reviews', () => {
  it("adds a review's answers to this device's own", async () => {
    const { app } = fakeApp();
    await saveRecallEntry(app, book, entry('a'));
    await addRecallReviews(app, book, [review('a', 10)]);
    const state = await addRecallReviews(app, book, [review('a', 20)]);
    expect(state.reviews.map((r) => r.at)).toEqual([10, 20]);
  });

  it("drops the reviews of a deleted entry from this device's record at its next save", async () => {
    const { app, files } = fakeApp();
    await saveRecallEntry(app, book, entry('a'));
    await saveRecallEntry(app, book, entry('b', 2));
    await addRecallReviews(app, book, [review('a', 10), review('b', 11)]);
    await deleteRecallEntry(app, book, 'a');
    await addRecallReviews(app, book, [review('b', 20)]);
    const mine = mineIn(files);
    const own = mine.records.find((r) => r.type === 'recallReviews')?.item as RecallReview[];
    expect(own.map((r) => r.entryId)).toEqual(['b', 'b']);
  });
});

describe('another device', () => {
  it("rebuilds the combined file from another device's records, and only when it differs", async () => {
    const { app, files } = fakeApp();
    await saveRecallEntry(app, book, entry('a', 1));
    files.set(
      recallDeviceFilePath(book.path, OTHER),
      JSON.stringify({
        version: 1,
        device: OTHER,
        records: [entryRecord(entry('b', 2), OTHER, version(1)), reviewsRecord([review('b', 5)], OTHER, version(2))],
      })
    );
    expect(await rebuildRecallFile(app, book)).toBe(true);
    expect(combined(files).entries.map((e) => e.id)).toEqual(['a', 'b']);
    expect(combined(files).reviews).toHaveLength(1);
    expect(await rebuildRecallFile(app, book)).toBe(false);
  });

  it('skips a file it cannot read, and a damaged record', async () => {
    const { app, files } = fakeApp();
    files.set(recallDeviceFilePath(book.path, OTHER), '{ not json');
    files.set(
      recallDeviceFilePath(book.path, 'tablet000001'),
      JSON.stringify({
        version: 1,
        device: 'tablet000001',
        records: [null, entryRecord(entry('c'), 'tablet000001', version(3))],
      })
    );
    expect((await readRecall(app, book)).entries.map((e) => e.id)).toEqual(['c']);
  });

  it('writes nothing for a book with no recall files', async () => {
    const { app, files } = fakeApp();
    expect(await rebuildRecallFile(app, book)).toBe(false);
    expect(files.size).toBe(0);
  });

  it("reads only this book's files, not another format's of the same name", async () => {
    const { app, files } = fakeApp();
    files.set(
      `Books/!orbis-data/Sample.azw3.recall.${OTHER}.json`,
      JSON.stringify({ version: 1, device: OTHER, records: [entryRecord(entry('x'), OTHER, version(1))] })
    );
    expect((await readRecall(app, book)).entries).toEqual([]);
  });
});
