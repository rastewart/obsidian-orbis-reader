// The download history's files, and whether a deleted book's data stays.

import { type App, TFile } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getOrCreateDeviceId } from '../device-store';
import { refreshRollup } from '../history-store';
import { type DownloadRecord, downloadList } from '../sources/download-history';
import {
  forgetDownload,
  keepsDataOf,
  markRemoved,
  markReturned,
  moveDownload,
  moveDownloadsUnder,
  readDownloads,
  recordDownload,
} from '../sources/download-store';

const PATH = 'Downloads/Sample.epub';
const place = { syncFolder: 'sync' };
const record = (over: Partial<DownloadRecord> = {}): DownloadRecord => ({
  title: 'Sample',
  authors: [],
  feedId: 'local',
  feedName: 'Local feed',
  url: 'https://books.example/1.epub',
  ext: 'epub',
  size: 10,
  downloaded: 100,
  path: PATH,
  ...over,
});

/** A vault held in memory, whose index lists every file. */
function vault(files: Record<string, string> = {}) {
  const held = new Map(Object.entries(files));
  const stored = new Map<string, unknown>();
  const asFile = (path: string) =>
    Object.assign(new TFile(), { path, name: path.split('/').pop() ?? '', stat: { mtime: 1, size: 1, ctime: 1 } });
  const app = {
    loadLocalStorage: (key: string) => stored.get(key) ?? null,
    saveLocalStorage: (key: string, value: unknown) => stored.set(key, value),
    vault: {
      getFiles: () => [...held.keys()].map(asFile),
      getAbstractFileByPath: (path: string) => (held.has(path) ? asFile(path) : null),
      adapter: {
        exists: async (path: string) => held.has(path),
        read: async (path: string) => held.get(path) ?? '',
        write: async (path: string, text: string) => {
          held.set(path, text);
        },
        mkdir: async () => {},
      },
    },
  } as unknown as App;
  return { app, held };
}

const other = (change: unknown): string => JSON.stringify({ version: 1, deviceId: 'other', records: { a: change } });
const OTHER = 'sync/orbis-downloads.other.json';

describe("the download history's files", () => {
  it('follows a book that is removed, returned, moved and forgotten', async () => {
    const { app } = vault({ [PATH]: 'book' });
    const list = async () => downloadList(await readDownloads(app, place));
    await recordDownload(app, place, record());
    await markRemoved(app, place, PATH);
    expect((await list())[0].removed).toBe(true);
    await markReturned(app, place, PATH);
    // When it was removed stays, for a device that meets the deletion late.
    expect((await list())[0]).toEqual({ ...record(), removedAt: expect.any(Number) as number });
    await moveDownload(app, place, PATH, 'Shelf/Sample.epub');
    expect((await list())[0].path).toBe('Shelf/Sample.epub');
    await forgetDownload(app, place, 'Shelf/Sample.epub');
    expect(await list()).toEqual([]);
  });

  it("writes only this device's file, and nothing when there is nothing to say", async () => {
    const { app, held } = vault({ [OTHER]: other({ at: 1, record: record() }) });
    const before = held.get(OTHER);
    await markReturned(app, place, PATH);
    await moveDownload(app, place, 'Elsewhere.epub', 'Else.epub');
    expect([...held.keys()]).toEqual([OTHER]);
    await markRemoved(app, place, PATH);
    expect(held.get(OTHER)).toBe(before);
    expect(held.size).toBe(2);
    expect(downloadList(await readDownloads(app, place, false))[0].removed).toBe(true);
  });

  it('takes the books that are gone along with a renamed folder, and leaves the ones that are followed', async () => {
    const { app } = vault({ 'Downloads/Here.epub': 'book' });
    await recordDownload(app, place, record({ path: 'Downloads/Here.epub' }));
    await recordDownload(app, place, record({ removed: true }));
    await moveDownloadsUnder(app, place, 'Downloads', 'Shelf');
    const paths = downloadList(await readDownloads(app, place)).map((r) => r.path);
    expect(paths.sort()).toEqual(['Downloads/Here.epub', 'Shelf/Sample.epub']);
  });
});

describe("a deleted book's data", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('goes at once for a book that was not downloaded, or one with no other device', async () => {
    const { app } = vault();
    expect(await keepsDataOf(app, place, 'Mine.epub')).toBe(false);
    await recordDownload(app, place, record());
    expect(await keepsDataOf(app, place, PATH)).toBe(false);
  });

  it('stays for a book removed on purpose, and for one downloaded again since', async () => {
    const { app, held } = vault();
    await recordDownload(app, place, record());
    await markRemoved(app, place, PATH);
    expect(await keepsDataOf(app, place, PATH)).toBe(true);
    await markReturned(app, place, PATH);
    held.set(PATH, 'book');
    expect(await keepsDataOf(app, place, PATH)).toBe(true);
  });

  it("stays when another device's mark arrives after the deletion", async () => {
    const { app, held } = vault({ [OTHER]: other({ at: 1, record: record() }) });
    const kept = keepsDataOf(app, place, PATH);
    await vi.advanceTimersByTimeAsync(12_000);
    held.set(OTHER, other({ at: 2, record: record({ removed: true }) }));
    await vi.advanceTimersByTimeAsync(3000);
    expect(await kept).toBe(true);
  });

  it('stays when the book was downloaded again before its deletion got here, and only that once', async () => {
    const now = Date.now();
    const back = record({ removedAt: now - 5000 });
    const { app } = vault({ [OTHER]: other({ at: 2, record: back }) });
    // The book itself is large, and still on its way.
    expect(await keepsDataOf(app, place, PATH)).toBe(true);
    const later = keepsDataOf(app, place, PATH);
    await vi.advanceTimersByTimeAsync(32_000);
    expect(await later).toBe(false);
  });

  it('goes when a book that came back here is deleted, or long after its removal', async () => {
    const { app } = vault({ [OTHER]: other({ at: 2, record: record({ removedAt: Date.now() - 5000 }) }) });
    await markReturned(app, place, PATH);
    const deleted = keepsDataOf(app, place, PATH);
    await vi.advanceTimersByTimeAsync(32_000);
    expect(await deleted).toBe(false);
    const old = vault({ [OTHER]: other({ at: 2, record: record({ removedAt: Date.now() - 25 * 3_600_000 }) }) });
    const longAfter = keepsDataOf(old.app, place, PATH);
    await vi.advanceTimersByTimeAsync(32_000);
    expect(await longAfter).toBe(false);
  });

  it('goes when a book moved to where a removed one was is deleted', async () => {
    const { app } = vault();
    await recordDownload(app, place, record());
    await markRemoved(app, place, PATH);
    // The other book was never downloaded, so only the removed one has a record.
    await moveDownload(app, place, 'Shelf/Other.epub', PATH);
    expect(await keepsDataOf(app, place, PATH)).toBe(false);
  });

  it('keeps the time of a removal through a second download, and through a change that had not seen it', async () => {
    const { app, held } = vault();
    await recordDownload(app, place, record());
    await markRemoved(app, place, PATH);
    await recordDownload(app, place, record({ downloaded: 900 }));
    const [now] = downloadList(await readDownloads(app, place));
    expect(now.removed).toBe(undefined);
    expect(now.removedAt).toBeGreaterThan(0);
    // Deleted in the file list on this device, which made the removal itself.
    expect(await keepsDataOf(app, place, PATH)).toBe(false);
    const id = Object.keys(await readDownloads(app, place))[0];
    const stale = { at: Date.now() + 5000, record: record() };
    held.set(OTHER, JSON.stringify({ version: 1, deviceId: 'other', records: { [id]: stale } }));
    expect(downloadList(await readDownloads(app, place))[0]).toEqual(now);
  });

  it('goes after 30 seconds with no mark', async () => {
    const { app } = vault({ [OTHER]: other({ at: 1, record: record() }) });
    let answer: boolean | null = null;
    void keepsDataOf(app, place, PATH).then((kept) => {
      answer = kept;
    });
    await vi.advanceTimersByTimeAsync(27_000);
    expect(answer).toBe(null);
    await vi.advanceTimersByTimeAsync(5000);
    expect(answer).toBe(false);
  });
});

describe('the reading history totals', () => {
  it('keep a removed download, drop a deleted book, and take back one whose mark came late', async () => {
    const { app, held } = vault();
    const id = getOrCreateDeviceId(app);
    const history = (path: string) => `Downloads/!orbis-data/${path}.history.${id}.json`;
    const session = { start: 1, end: 61_000, readSec: 60, listenSec: 0 };
    held.set(
      history('Sample.epub'),
      JSON.stringify({ version: 1, deviceId: id, deviceName: '', days: { '2026-12-26': { sessions: [session] } } })
    );
    await recordDownload(app, place, record());
    const books = async () => {
      await refreshRollup(app, place);
      const text = held.get(`sync/orbis-history.${id}.json`);
      return text ? Object.keys((JSON.parse(text) as { books: object }).books) : [];
    };
    expect(await books()).toEqual([]);
    await markRemoved(app, place, PATH);
    expect(await books()).toEqual([PATH]);
    expect(await refreshRollup(app, place)).toBe(null);
    await forgetDownload(app, place, PATH);
    held.delete(history('Sample.epub'));
    expect(await books()).toEqual([]);
  });
});
