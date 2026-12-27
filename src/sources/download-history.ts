// The history of downloaded books, without Obsidian: one file per device of the changes it made, merged so the newest
// change to a record wins, and what can be done with each book.
//
// Pure, so every rule can be tested with made-up files. `download-store.ts` reads and writes the files. See
// docs/design/book-sources.md, Download history.

import { surnameOf } from '../library/arrange';
import { titleSortKey } from '../library/record';
import type { BookSource } from '../settings';
import { forLog, sameOrigin } from './client';
import type { SavedBook } from './download';

/** One downloaded book. */
export interface DownloadRecord {
  title: string;
  authors: string[];
  /** The feed it came from: its id, and its name for when it is gone. */
  feedId: string;
  feedName: string;
  /** The address it was downloaded from, with any sign-in in it replaced by `***`. See `storedAddress`. */
  url: string;
  ext: string;
  /** Bytes. */
  size: number;
  /** When it was last downloaded. */
  downloaded: number;
  /** Where the book is in the vault, or was. */
  path: string;
  /** **Remove download** took the book out, so its reading data is kept. */
  removed?: true;
  /**
   * When **Remove download** last took it out. **It stays after the book is back**: a device that syncs late can see the
   * deletion when the mark above is already gone. See `lateRemoval`.
   */
  removedAt?: number;
}

/** A record's last change on a device. Without a record, it was removed from the history. */
interface DownloadChange {
  at: number;
  record?: DownloadRecord;
}

/** A device's file: the last change it made to each record, by the record's id. */
export interface DownloadFile {
  version: 1;
  deviceId: string;
  records: Record<string, DownloadChange>;
}

export type DownloadChanges = Record<string, DownloadChange>;

const isObject = (raw: unknown): raw is Record<string, unknown> => typeof raw === 'object' && raw !== null;
const text = (raw: unknown): string => (typeof raw === 'string' ? raw : '');
const count = (raw: unknown): number => (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0);

/** A path inside the vault: a file is written there again, so one that climbs out of it is refused. */
const safePath = (path: string): boolean => path !== '' && !path.split(/[/\\]/).some((part) => part === '..');

function settleRecord(raw: unknown): DownloadRecord | null {
  if (!isObject(raw) || !safePath(text(raw.path)) || !/^https?:\/\//i.test(text(raw.url))) return null;
  return {
    title: text(raw.title),
    authors: Array.isArray(raw.authors) ? raw.authors.filter((a): a is string => typeof a === 'string') : [],
    feedId: text(raw.feedId),
    feedName: text(raw.feedName),
    url: text(raw.url),
    ext: text(raw.ext),
    size: count(raw.size),
    downloaded: count(raw.downloaded),
    path: text(raw.path),
    ...(raw.removed === true ? { removed: true as const } : {}),
    ...(count(raw.removedAt) ? { removedAt: count(raw.removedAt) } : {}),
  };
}

/** A file as read, or null when it isn't one. A change that makes no sense is left out. */
export function settleDownloadFile(raw: unknown): DownloadFile | null {
  if (!isObject(raw) || typeof raw.deviceId !== 'string') return null;
  const records: DownloadChanges = {};
  for (const [id, change] of Object.entries(isObject(raw.records) ? raw.records : {})) {
    if (!isObject(change) || typeof change.at !== 'number' || !Number.isFinite(change.at)) continue;
    if (change.record === undefined) {
      records[id] = { at: change.at };
      continue;
    }
    const record = settleRecord(change.record);
    if (record) records[id] = { at: change.at, record };
  }
  return { version: 1, deviceId: raw.deviceId, records };
}

/**
 * The newest change to each record across the files, with the records removed from the history still among them.
 *
 * **The last download and the last removal are taken from any file**, since the newest change can come from a device that
 * hadn't seen them: one that found the book back before the file saying so had synced.
 */
export function mergeDownloads(files: readonly DownloadFile[]): DownloadChanges {
  const newest: DownloadChanges = {};
  const latest = (id: string, key: 'downloaded' | 'removedAt'): number =>
    Math.max(0, ...files.map((file) => file.records[id]?.record?.[key] ?? 0));
  for (const file of files) {
    for (const [id, change] of Object.entries(file.records)) {
      if (!newest[id] || change.at > newest[id].at) newest[id] = change;
    }
  }
  for (const [id, { at, record }] of Object.entries(newest)) {
    if (!record) continue;
    const removedAt = latest(id, 'removedAt');
    const downloaded = latest(id, 'downloaded');
    newest[id] = { at, record: { ...record, downloaded, ...(removedAt ? { removedAt } : {}) } };
  }
  return newest;
}

/**
 * The history as it is shown: the newest download first, and one record for a path. Two devices that downloaded a book
 * to the same path before they synced each have a record of it.
 */
export function downloadList(changes: DownloadChanges): DownloadRecord[] {
  const byPath = new Map<string, DownloadRecord>();
  for (const { record } of Object.values(changes)) {
    if (!record) continue;
    const held = byPath.get(record.path);
    if (!held || record.downloaded > held.downloaded) byPath.set(record.path, record);
  }
  return [...byPath.values()].sort((a, b) => b.downloaded - a.downloaded || a.title.localeCompare(b.title));
}

/** Whether **Remove download** took the book at this path out, so its data is kept. */
export const isRemoved = (changes: DownloadChanges, path: string): boolean =>
  Object.values(changes).some(({ record }) => record?.path === path && record.removed === true);

/** When **Remove download** last took out the book at this path, or 0. */
export const removedAtOf = (changes: DownloadChanges, path: string): number =>
  Math.max(0, ...Object.values(changes).map(({ record }) => (record?.path === path ? (record.removedAt ?? 0) : 0)));

/** How long after a removal a device that hasn't seen it can still meet its deletion. */
export const LATE_REMOVAL_MS = 24 * 60 * 60 * 1000;

/**
 * Whether a deletion is a removal this device hadn't seen, of a book that has been downloaded again since. `seen` has
 * the removals already met here, so deleting the book after that is a deletion like any other.
 */
export function lateRemoval(
  changes: DownloadChanges,
  path: string,
  deletedAt: number,
  seen: readonly number[]
): boolean {
  const at = removedAtOf(changes, path);
  return at > 0 && !seen.includes(at) && deletedAt - at < LATE_REMOVAL_MS;
}

/** Whether the history has a book at this path. */
export const hasRecordAt = (changes: DownloadChanges, path: string): boolean =>
  Object.values(changes).some(({ record }) => record?.path === path);

/**
 * The changes to write after `edit` is made to every record it says something about: a new record, null to remove it
 * from the history, or undefined to leave it. **Each is newer than the change it follows**, whatever this device's
 * clock says, so a change made after seeing another device's always wins over it.
 */
export function changedRecords(
  changes: DownloadChanges,
  edit: (record: DownloadRecord) => DownloadRecord | null | undefined,
  now: number
): DownloadChanges {
  const out: DownloadChanges = {};
  for (const [id, change] of Object.entries(changes)) {
    if (!change.record) continue;
    const next = edit(change.record);
    if (next === undefined) continue;
    const at = Math.max(now, change.at + 1);
    out[id] = next ? { at, record: next } : { at };
  }
  return out;
}

/** The changes to write for a book just downloaded. It takes over the record at its path, or gets the new id. */
export function savedRecord(
  changes: DownloadChanges,
  record: DownloadRecord,
  now: number,
  newId: string
): DownloadChanges {
  const again = ({ removedAt }: DownloadRecord): DownloadRecord => (removedAt ? { ...record, removedAt } : record);
  const over = changedRecords(changes, (held) => (held.path === record.path ? again(held) : undefined), now);
  return Object.keys(over).length ? over : { [newId]: { at: now, record } };
}

/** The record of a book just saved. */
export const recordOf = ({ book, source, path, size }: SavedBook, now: number): DownloadRecord => ({
  title: book.title || 'Untitled',
  authors: [...book.authors],
  feedId: source.id,
  feedName: source.name,
  url: storedAddress(book.url),
  ext: book.ext,
  size,
  downloaded: now,
  path,
});

// ── Addresses ────────────────────────────────────────────────────────────────

/**
 * An address as the history keeps it: a username, password or key in it is replaced by `***`, as in the debug log. The
 * file is in the vault and syncs with it.
 */
export const storedAddress = forLog;

const HIDDEN_PARAM = /([?&;#])([^=&#;?]*)=\*\*\*(?=[&#;]|$)/g;

/**
 * The address to download from again, with what `storedAddress` hid put back from the feed's own address. Null when the
 * feed doesn't have it, or is on another server: a sign-in goes only to the server it was given for.
 */
export function restoredAddress(stored: string, feedUrl: string): string | null {
  const needsUser = /^[a-z][a-z0-9+.-]*:\/\/\*\*\*@/i.test(stored);
  const plain = needsUser ? stored.replace('***@', '') : stored;
  if (!needsUser && plain.search(HIDDEN_PARAM) < 0) return plain;
  if (!sameOrigin(plain, feedUrl)) return null;
  const user = /^[a-z][a-z0-9+.-]*:\/\/([^/?#\s]*@)/i.exec(feedUrl)?.[1];
  if (needsUser && !user) return null;
  let missing = false;
  const filled = plain.replace(HIDDEN_PARAM, (_, start: string, name: string) => {
    const held = [...feedUrl.matchAll(/[?&;#]([^=&#;?]*)=([^&#;]*)/g)].find((param) => param[1] === name);
    if (!held) missing = true;
    return `${start}${name}=${held?.[2] ?? ''}`;
  });
  if (missing) return null;
  return needsUser ? filled.replace('://', () => `://${user}`) : filled;
}

// ── What can be done with a book ─────────────────────────────────────────────

/** A book in the history, as the page lists it. */
export interface DownloadRow {
  record: DownloadRecord;
  /** The feed's name as it is now, or as it was when the feed is gone. */
  feed: string;
  /** In the vault, taken out by **Remove download**, or not in the vault for a reason the history doesn't know. */
  state: 'here' | 'removed' | 'missing';
  /** The feed to download it from again, or why it can't be. */
  again: { source: BookSource; url: string } | 'no-feed' | 'no-address';
}

export type DownloadAction = 'remove' | 'again' | 'clear';

export function downloadRow(
  record: DownloadRecord,
  inVault: boolean,
  sources: readonly BookSource[] | undefined
): DownloadRow {
  const held = (sources ?? []).find((s) => s.id === record.feedId);
  const source = held?.enabled ? held : undefined;
  const url = source ? restoredAddress(record.url, source.url) : null;
  return {
    record,
    feed: held?.name || record.feedName,
    state: inVault ? 'here' : record.removed ? 'removed' : 'missing',
    again: !source ? 'no-feed' : url ? { source, url } : 'no-address',
  };
}

/**
 * Whether an action is for this book. **A record isn't removed while its book is in the vault**, or nothing would lead
 * to the way to download it again once the book was gone.
 */
export function fits(row: DownloadRow, action: DownloadAction): boolean {
  if (action === 'remove') return row.state === 'here';
  if (row.state === 'here') return false;
  return action === 'clear' || typeof row.again !== 'string';
}

// ── Finding a book in a long history ─────────────────────────────────────────

export const DOWNLOAD_SORTS = ['date', 'title', 'author', 'source'] as const;
export type DownloadSort = (typeof DOWNLOAD_SORTS)[number];

/** What the reader asked to see. No words and no feed show every book. */
export interface DownloadFilter {
  query: string;
  feedId: string;
  sort: DownloadSort;
  /** Z to A, or the newest first. */
  desc: boolean;
}

/** Lower case with no accents, so `bronte` finds *Brontë*. */
const folded = (words: string): string =>
  words
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** The feeds in the history, by name. */
export function downloadFeeds(rows: readonly DownloadRow[]): { id: string; name: string }[] {
  const names = new Map(rows.map((row) => [row.record.feedId, row.feed]));
  return [...names].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * The books to show, in order. Every word has to be in the title or an author's name, in any order. An author is filed
 * by last name and a title without its leading article, as in the Library. `rows` come newest first.
 *
 * **Only what is sorted by turns round.** Books alike in it keep one order, an author's by title and the rest newest
 * first, and a book with no author is last either way.
 */
export function shownDownloads(
  rows: readonly DownloadRow[],
  { query, feedId, sort, desc }: DownloadFilter
): DownloadRow[] {
  const words = folded(query).split(/\s+/).filter(Boolean);
  const shown = rows.filter(({ record }) => {
    const text = folded([record.title, ...record.authors].join(' '));
    return (!feedId || record.feedId === feedId) && words.every((word) => text.includes(word));
  });
  const turn = desc ? -1 : 1;
  const author = ({ record }: DownloadRow): string => record.authors[0] ?? '';
  const byTitle = (a: DownloadRow, b: DownloadRow): number =>
    titleSortKey(a.record.title).localeCompare(titleSortKey(b.record.title));
  const by: Record<DownloadSort, (a: DownloadRow, b: DownloadRow) => number> = {
    date: (a, b) => turn * (a.record.downloaded - b.record.downloaded),
    title: (a, b) => turn * byTitle(a, b),
    author: (a, b) =>
      Number(!author(a)) - Number(!author(b)) ||
      turn * (surnameOf(author(a)).localeCompare(surnameOf(author(b))) || author(a).localeCompare(author(b))) ||
      byTitle(a, b),
    source: (a, b) => turn * a.feed.localeCompare(b.feed),
  };
  return shown.sort(by[sort]);
}
