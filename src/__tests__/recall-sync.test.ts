import { describe, expect, it } from 'vitest';
import type { RecallEntry, RecallReview, RecallSet } from '../recall/recall-entry';
import {
  type DeviceRecallFile,
  entryDeletion,
  entryRecord,
  newestOtherVersion,
  ownReviews,
  rebuildRecall,
  reviewsRecord,
  setDeletion,
  setRecord,
  settingsRecord,
  usableRecallRecord,
  withRecallChanges,
} from '../sync/recall';
import type { SyncVersion } from '../sync/records';

const at = (minute: number, clock = 0): SyncVersion => ({
  at: `2026-12-01T10:${String(minute).padStart(2, '0')}:00.000Z`,
  clock,
});
const entry = (id: string, createdAt: number, extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id,
  text: id,
  kind: 'term',
  source: { cfiRange: `epubcfi(/6/4!/4/${createdAt})`, selectedText: id, sentence: `${id}.` },
  senses: [],
  createdAt,
  ...extra,
});
const review = (entryId: string, atMs: number): RecallReview => ({
  entryId,
  at: atMs,
  card: 'meaning',
  result: 'good',
});
const file = (device: string, records: DeviceRecallFile['records']): DeviceRecallFile => ({
  version: 1,
  device,
  records,
});
const ids = (files: DeviceRecallFile[]) => rebuildRecall(files).entries.map((e) => e.id);

describe('rebuildRecall: entries', () => {
  it('is empty with no files, and the switch is off', () => {
    expect(rebuildRecall([])).toEqual({
      entries: [],
      settings: { addAutomatically: false, sentencesAnywhere: false },
      reviews: [],
      sets: [],
    });
  });

  it('keeps entries added on two devices while apart, in creation order', () => {
    const mac = file('mac', [entryRecord(entry('b', 2), 'mac', at(1))]);
    const phone = file('phone', [entryRecord(entry('a', 1), 'phone', at(2))]);
    expect(ids([mac, phone])).toEqual(['a', 'b']);
  });

  it('lets the newest edit of an entry win', () => {
    const mac = file('mac', [entryRecord(entry('a', 1, { notes: 'old' }), 'mac', at(1))]);
    const phone = file('phone', [entryRecord(entry('a', 1, { notes: 'new' }), 'phone', at(2))]);
    expect(rebuildRecall([mac, phone]).entries[0].notes).toBe('new');
    expect(rebuildRecall([phone, mac]).entries[0].notes).toBe('new');
  });

  it('removes an entry whose deletion is newest, and keeps one edited after it was deleted', () => {
    const mac = file('mac', [entryRecord(entry('a', 1), 'mac', at(1)), entryRecord(entry('b', 2), 'mac', at(5))]);
    const phone = file('phone', [entryDeletion('a', 'phone', at(2)), entryDeletion('b', 'phone', at(3))]);
    expect(ids([mac, phone])).toEqual(['b']);
  });

  it('skips an entry it cannot read', () => {
    const bad = { ...entryRecord(entry('a', 1), 'mac', at(1)), item: { id: 'a' } };
    expect(ids([file('mac', [bad])])).toEqual([]);
  });

  it('keeps a question and answer the reader wrote, and skips a kind it does not know', () => {
    const card = entryRecord(entry('c', 1, { kind: 'card', own: true, notes: 'An answer' }), 'mac', at(1));
    const later = entryRecord(entry('l', 2, { kind: 'later' as RecallEntry['kind'] }), 'mac', at(1));
    expect(ids([file('mac', [card, later])])).toEqual(['c']);
  });

  it('gives the same result for the files in any order', () => {
    const a = file('a', [entryRecord(entry('x', 1), 'a', at(1)), reviewsRecord([review('x', 5)], 'a', at(2))]);
    const b = file('b', [
      entryRecord(entry('x', 1, { notes: 'b' }), 'b', at(1)),
      reviewsRecord([review('x', 5)], 'b', at(2)),
    ]);
    expect(JSON.stringify(rebuildRecall([a, b]))).toBe(JSON.stringify(rebuildRecall([b, a])));
  });
});

describe('rebuildRecall: settings', () => {
  it('takes the newest switch from any device', () => {
    const mac = file('mac', [settingsRecord({ addAutomatically: true, sentencesAnywhere: false }, 'mac', at(1))]);
    const phone = file('phone', [
      settingsRecord({ addAutomatically: false, sentencesAnywhere: false }, 'phone', at(2)),
    ]);
    expect(rebuildRecall([mac, phone]).settings.addAutomatically).toBe(false);
    expect(rebuildRecall([mac]).settings.addAutomatically).toBe(true);
  });
});

describe('rebuildRecall: reviews', () => {
  it("adds every device's reviews together, in the order they happened", () => {
    const mac = file('mac', [entryRecord(entry('a', 1), 'mac', at(1)), reviewsRecord([review('a', 30)], 'mac', at(3))]);
    const phone = file('phone', [reviewsRecord([review('a', 10), review('a', 50)], 'phone', at(2))]);
    expect(rebuildRecall([mac, phone]).reviews.map((r) => r.at)).toEqual([10, 30, 50]);
  });

  it('leaves out the reviews of a deleted entry', () => {
    const mac = file('mac', [entryDeletion('a', 'mac', at(4)), entryRecord(entry('b', 2), 'mac', at(1))]);
    const phone = file('phone', [
      entryRecord(entry('a', 1), 'phone', at(1)),
      reviewsRecord([review('a', 10), review('b', 20)], 'phone', at(2)),
    ]);
    expect(rebuildRecall([mac, phone]).reviews.map((r) => r.entryId)).toEqual(['b']);
  });
});

describe('rebuildRecall: sets', () => {
  const set = (id: string, createdAt: number, entryIds: string[], name = id): RecallSet => ({
    id,
    name,
    entryIds,
    createdAt,
  });
  const sets = (files: DeviceRecallFile[]) => rebuildRecall(files).sets;
  const entries = [entryRecord(entry('a', 1), 'mac', at(1)), entryRecord(entry('b', 2), 'mac', at(1))];

  it('keeps sets saved on two devices, in the order they were made', () => {
    const mac = file('mac', [...entries, setRecord(set('later', 20, ['a']), 'mac', at(2))]);
    const phone = file('phone', [setRecord(set('first', 10, ['b']), 'phone', at(3))]);
    expect(sets([mac, phone]).map((s) => s.id)).toEqual(['first', 'later']);
  });

  it('lets the newest change to a set win, its name and its entries', () => {
    const mac = file('mac', [...entries, setRecord(set('s', 1, ['a'], 'Old'), 'mac', at(2))]);
    const phone = file('phone', [setRecord(set('s', 1, ['a', 'b'], 'New'), 'phone', at(3))]);
    expect(sets([mac, phone])).toEqual([set('s', 1, ['a', 'b'], 'New')]);
  });

  it('removes a set whose deletion is newest, and keeps its entries', () => {
    const mac = file('mac', [...entries, setRecord(set('s', 1, ['a']), 'mac', at(2))]);
    const phone = file('phone', [setDeletion('s', 'phone', at(3))]);
    expect(sets([mac, phone])).toEqual([]);
    expect(ids([mac, phone])).toEqual(['a', 'b']);
  });

  it('leaves a deleted entry out of a set, and keeps the set', () => {
    const mac = file('mac', [...entries, setRecord(set('s', 1, ['a', 'b']), 'mac', at(2))]);
    const phone = file('phone', [entryDeletion('a', 'phone', at(3))]);
    expect(sets([mac, phone])).toEqual([set('s', 1, ['b'])]);
  });

  it('skips a set it cannot read', () => {
    const damaged = { ...setRecord(set('s', 1, ['a']), 'mac', at(2)), item: { id: 's', name: 's', entryIds: [3] } };
    expect(sets([file('mac', [...entries, damaged])])).toEqual([]);
  });
});

describe('ownReviews', () => {
  it("is only this device's reviews, without those of entries that are gone", () => {
    const files = [
      file('mac', [reviewsRecord([review('a', 1), review('gone', 2)], 'mac', at(1))]),
      file('phone', [reviewsRecord([review('a', 3)], 'phone', at(1))]),
    ];
    expect(ownReviews(files, 'mac', new Set(['a']))).toEqual([review('a', 1)]);
    expect(ownReviews(files, 'tablet', new Set(['a']))).toEqual([]);
  });
});

describe('withRecallChanges', () => {
  it('replaces the record each change supersedes, by kind and id', () => {
    const before = [
      entryRecord(entry('a', 1), 'mac', at(1)),
      settingsRecord({ addAutomatically: true, sentencesAnywhere: false }, 'mac', at(1)),
    ];
    const after = withRecallChanges(before, [entryDeletion('a', 'mac', at(2))]);
    expect(after).toHaveLength(2);
    expect(after.find((r) => r.type === 'recall')?.deleted).toBe(true);
  });
});

describe('usableRecallRecord', () => {
  it('refuses a reviews record whose reviews are not a list, and anything without a version', () => {
    expect(usableRecallRecord({ ...reviewsRecord([], 'mac', at(1)), item: { a: 1 } })).toBe(false);
    expect(usableRecallRecord({ id: 'a', type: 'recall', device: 'mac', deleted: false })).toBe(false);
    expect(usableRecallRecord(null)).toBe(false);
    expect(usableRecallRecord(entryRecord(entry('a', 1), 'mac', at(1)))).toBe(true);
  });
});

describe('newestOtherVersion', () => {
  it('is the newest version written by any other device', () => {
    const files = [
      file('mac', [entryRecord(entry('a', 1), 'mac', at(9))]),
      file('phone', [entryRecord(entry('b', 1), 'phone', at(3)), entryRecord(entry('c', 1), 'phone', at(4))]),
    ];
    expect(newestOtherVersion(files, 'mac')).toEqual(at(4));
    expect(newestOtherVersion(files, 'phone')).toEqual(at(9));
    expect(newestOtherVersion([files[0]], 'mac')).toBeNull();
  });
});
