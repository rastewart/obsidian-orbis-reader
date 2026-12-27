// The download history: what each device wrote, merged, and what can be done with a book.

import { describe, expect, it } from 'vitest';
import type { BookSource } from '../settings';
import {
  changedRecords,
  type DownloadChanges,
  type DownloadFile,
  type DownloadRecord,
  downloadFeeds,
  downloadList,
  downloadRow,
  fits,
  isRemoved,
  mergeDownloads,
  recordOf,
  restoredAddress,
  savedRecord,
  settleDownloadFile,
  shownDownloads,
  storedAddress,
} from '../sources/download-history';

const feed = {
  id: 'local',
  name: 'Local feed',
  url: 'https://books.example/opds',
  enabled: true,
  builtin: false,
} as BookSource;

const record = (over: Partial<DownloadRecord> = {}): DownloadRecord => ({
  title: 'Sample',
  authors: ['Jane Doe'],
  feedId: 'local',
  feedName: 'Local feed',
  url: 'https://books.example/1.epub',
  ext: 'epub',
  size: 10,
  downloaded: 100,
  path: 'Downloads/Sample.epub',
  ...over,
});
const file = (deviceId: string, records: DownloadChanges): DownloadFile => ({ version: 1, deviceId, records });
const paths = (changes: DownloadChanges) => downloadList(changes).map((r) => r.path);

describe('the download history across devices', () => {
  it('takes the newest change to a record, and a removed one stays removed', () => {
    const phone = file('phone', { a: { at: 1, record: record() }, b: { at: 5, record: record({ path: 'B.epub' }) } });
    const laptop = file('laptop', { a: { at: 2, record: record({ removed: true }) }, b: { at: 4 } });
    const merged = mergeDownloads([phone, laptop]);
    expect(isRemoved(merged, 'Downloads/Sample.epub')).toBe(true);
    expect(paths(merged)).toContain('B.epub');
    expect(paths(mergeDownloads([laptop, file('phone', { b: { at: 3, record: record() } })]))).toEqual([
      'Downloads/Sample.epub',
    ]);
  });

  it('lists the newest download first, and a path once', () => {
    const merged = mergeDownloads([
      file('phone', { a: { at: 1, record: record({ downloaded: 100 }) } }),
      file('laptop', {
        b: { at: 2, record: record({ downloaded: 200, title: 'Again' }) },
        c: { at: 2, record: record({ downloaded: 150, path: 'C.epub' }) },
      }),
    ]);
    expect(downloadList(merged).map((r) => r.title)).toEqual(['Again', 'Sample']);
  });

  it('makes a change newer than the one it follows, whatever the clock says', () => {
    const held = { a: { at: 5000, record: record() } };
    const written = changedRecords(held, () => null, 100);
    expect(written).toEqual({ a: { at: 5001 } });
    expect(downloadList(mergeDownloads([file('phone', held), file('laptop', written)]))).toEqual([]);
  });

  it('gives a book downloaded to the same path its old record, no longer marked as removed', () => {
    const held = { a: { at: 1, record: record({ removed: true }) } };
    expect(savedRecord(held, record({ downloaded: 300 }), 300, 'new')).toEqual({
      a: { at: 300, record: record({ downloaded: 300 }) },
    });
    expect(Object.keys(savedRecord(held, record({ path: 'Other.epub' }), 300, 'new'))).toEqual(['new']);
  });

  it('leaves out what is not a record, and a path that climbs out of the vault', () => {
    const read = settleDownloadFile({
      deviceId: 'phone',
      records: {
        good: { at: 1, record: { ...record(), removed: 'yes' } },
        gone: { at: 2 },
        climbs: { at: 1, record: record({ path: '../../outside.epub' }) },
        scheme: { at: 1, record: record({ url: 'file:///etc/hosts' }) },
        undated: { record: record() },
        nonsense: 'text',
      },
    });
    expect(read?.records).toEqual({ good: { at: 1, record: record() }, gone: { at: 2 } });
    expect(settleDownloadFile([])).toBe(null);
    expect(settleDownloadFile(null)).toBe(null);
  });
});

describe('a download address', () => {
  it('is kept without its username, password or key, and gets them back from the feed', () => {
    const url = 'https://me:s3cret@books.example/get/1.epub?id=1&apikey=abc123';
    const saved = recordOf(
      { book: { ...record(), url, label: '' }, source: feed, path: 'Downloads/Sample.epub', size: 5 },
      100
    );
    expect(JSON.stringify(saved)).not.toMatch(/s3cret|abc123|me:/);
    expect(restoredAddress(saved.url, 'https://me:s3cret@books.example/opds?apikey=abc123')).toBe(url);
  });

  it('is unusable when the feed no longer has them, or is on another server', () => {
    const withUser = storedAddress('https://me:pw@books.example/1.epub');
    const withKey = storedAddress('https://books.example/1.epub?token=abc');
    expect(restoredAddress(withUser, 'https://books.example/opds')).toBe(null);
    expect(restoredAddress(withUser, 'https://me:pw@other.example/opds')).toBe(null);
    expect(restoredAddress(withKey, 'https://books.example/opds')).toBe(null);
    expect(restoredAddress(withKey, 'https://other.example/opds?token=abc')).toBe(null);
    expect(restoredAddress('https://cdn.example/1.epub', 'https://books.example/opds')).toBe(
      'https://cdn.example/1.epub'
    );
  });
});

describe('what can be done with a book in the history', () => {
  const actions = (row: ReturnType<typeof downloadRow>) =>
    (['remove', 'again', 'clear'] as const).filter((action) => fits(row, action));

  it('offers to remove a book that is here, and never its record', () => {
    expect(actions(downloadRow(record(), true, [feed]))).toEqual(['remove']);
    // The mark can arrive before the deletion it is for.
    expect(downloadRow(record({ removed: true }), true, [feed]).state).toBe('here');
  });

  it('offers to download one that is gone, and to remove its record', () => {
    const removed = downloadRow(record({ removed: true }), false, [feed]);
    expect([removed.state, actions(removed)]).toEqual(['removed', ['again', 'clear']]);
    expect(downloadRow(record(), false, [feed]).state).toBe('missing');
  });

  it('says why a book cannot be downloaded again', () => {
    const off = downloadRow(record(), false, [{ ...feed, enabled: false }]);
    expect([off.again, actions(off)]).toEqual(['no-feed', ['clear']]);
    expect(downloadRow(record(), false, []).again).toBe('no-feed');
    const signedIn = record({ url: storedAddress('https://me:pw@books.example/1.epub') });
    expect(downloadRow(signedIn, false, [feed]).again).toBe('no-address');
  });
});

describe('finding a book in the history', () => {
  const other = { ...feed, id: 'other', name: 'Another feed' };
  const rows = [
    record({ title: 'The Long Road', authors: ['Brontë, Anna'], downloaded: 4, path: '4' }),
    record({ title: 'Harbor', authors: ['Jane Doe'], downloaded: 3, path: '3', feedId: 'other' }),
    record({ title: 'A Boat', authors: [], downloaded: 2, path: '2' }),
    record({ title: 'Zebra', authors: ['Adams, Zed'], downloaded: 1, path: '1', feedId: 'other' }),
  ].map((r) => downloadRow(r, true, [feed, other]));
  const shown = (over: object) =>
    shownDownloads(rows, { query: '', feedId: '', sort: 'date', desc: true, ...over }).map((row) => row.record.path);

  it('finds every word in the title or an author, whatever the case, order or accents', () => {
    expect(shown({})).toEqual(['4', '3', '2', '1']);
    expect(shown({ query: ' bronte  ROAD ' })).toEqual(['4']);
    expect(shown({ query: 'doe jane' })).toEqual(['3']);
    expect(shown({ query: 'doe zebra' })).toEqual([]);
  });

  it('shows one feed, named as it is now', () => {
    expect(shown({ feedId: 'other' })).toEqual(['3', '1']);
    expect(downloadFeeds(rows)).toEqual([
      { id: 'other', name: 'Another feed' },
      { id: 'local', name: 'Local feed' },
    ]);
  });

  it('sorts by title without its article, by last name with no author last, and by feed', () => {
    expect(shown({ sort: 'title', desc: false })).toEqual(['2', '3', '4', '1']);
    expect(shown({ sort: 'author', desc: false })).toEqual(['1', '4', '3', '2']);
    expect(shown({ sort: 'source', desc: false })).toEqual(['3', '1', '4', '2']);
  });

  it('turns each order round, with no author still last and books alike still newest first', () => {
    expect(shown({ sort: 'date', desc: false })).toEqual(['1', '2', '3', '4']);
    expect(shown({ sort: 'title', desc: true })).toEqual(['1', '4', '3', '2']);
    expect(shown({ sort: 'author', desc: true })).toEqual(['3', '4', '1', '2']);
    expect(shown({ sort: 'source', desc: true })).toEqual(['4', '2', '3', '1']);
  });
});
