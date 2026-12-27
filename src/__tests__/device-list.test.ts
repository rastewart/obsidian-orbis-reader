// The list of devices on the Devices settings page: which files are a device's, and what each row says.

import { describe, expect, it } from 'vitest';
import { deviceOfFile, listDevices, withMuted } from '../device-list';

const at = (date: string) => new Date(`${date}T12:00:00`).getTime();
const file = (name: string, date: string) => ({ name, stat: { mtime: at(date) } });

describe('the device that writes a file', () => {
  it('is in the name of every file kept for one device', () => {
    for (const name of [
      'A Book.location.abcdef123456.json',
      'A Book.marks.abcdef123456.json',
      'A Book.epub.history.abcdef123456.json',
      'A Book.recall.abcdef123456.json',
      'A Book.recall-index.abcdef123456.json',
      'orbis-history.abcdef123456.json',
      'orbis-rest-days.abcdef123456.json',
      'orbis-downloads.abcdef123456.json',
      'orbis-sync.devices.othertest1.abcdef123456.json',
      'orbis-sync.glossary.a.dotted.word.abcdef123456.json',
    ])
      expect(deviceOfFile(name), name).toBe('abcdef123456');
  });

  it('is nobody for any other file', () => {
    for (const name of [
      'data.json',
      'A Book.epub.orbis',
      'orbis-collection-abc.json',
      'notes.location.md',
      'x.marks.json',
    ])
      expect(deviceOfFile(name), name).toBeNull();
  });
});

describe('listDevices', () => {
  const self = { id: 'mac000', version: '0.1.14', build: 'bbb' };
  const roster = [
    { id: 'mac000', name: 'Mac', lastSeen: '2026-12-27', version: '0.1.13', build: 'aaa' },
    { id: 'phone0', name: 'Phone', lastSeen: '2026-12-26' },
    { id: 'old000', name: '', lastSeen: '2026-09-01' },
  ];
  const files = [
    file('A Book.location.phone0.json', '2026-12-20'),
    file('orbis-history.phone0.json', '2026-12-25'),
    file('A Book.location.gone00.json', '2026-06-05'),
    file('A Book.epub', '2026-12-27'),
  ];
  const rows = listDevices(roster, [{ id: 'phone0', since: '2026-12-26' }], files, self);

  it('has this device first, then the newest, with those known only by their files', () => {
    expect(rows.map((row) => row.id)).toEqual(['mac000', 'phone0', 'old000', 'gone00']);
  });

  it('dates a device by its newest file, or by its record when it has none', () => {
    expect(rows.map((row) => row.day)).toEqual(['2026-12-27', '2026-12-25', '2026-09-01', '2026-06-05']);
  });

  it('offers muting for the others that have a record, since alerts name only those', () => {
    expect(rows.map((row) => row.canMute)).toEqual([false, true, true, false]);
    expect(rows.map((row) => row.muted)).toEqual([false, true, false, false]);
  });

  it("has this device's own version, whatever its record says, and no version for one that recorded none", () => {
    expect(rows.map((row) => row.version)).toEqual(['0.1.14', undefined, undefined, undefined]);
  });

  it('has this device before it has written anything', () => {
    expect(listDevices([], [], [], self)).toMatchObject([{ id: 'mac000', isSelf: true, day: null }]);
  });
});

describe('withMuted', () => {
  it('mutes a device once, from today, and ends it', () => {
    const muted = withMuted(
      [{ id: 'phone0', since: '2026-12-01' }],
      'phone0',
      true,
      Date.parse('2026-12-27T12:00:00Z')
    );
    expect(muted).toEqual([{ id: 'phone0', since: '2026-12-27' }]);
    expect(withMuted(muted, 'phone0', false, 0)).toEqual([]);
  });
});
