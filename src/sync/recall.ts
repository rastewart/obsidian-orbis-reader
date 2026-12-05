// A book's recall list, kept per device and rebuilt into its `<book>.recall.json`.
//
// Pure. Records go in, and a book's recall list comes out. Nothing here touches a vault, so every case in
// docs/design/look-up-recall-list.md is a test before it is a device test.
//
// The records are the sync engine's own (`SyncRecord`, `compareVersions`, `newestOf`), and the rules are Book
// annotation sync's. The newest record for each id wins, a winning deletion removes the entry, and the same inputs in
// any order give the same file. The recall files are separate from the marks files, so the versions already released
// never meet these record kinds.

import {
  DEFAULT_RECALL_SETTINGS,
  type RecallEntry,
  type RecallReview,
  type RecallSet,
  type RecallSettings,
} from '../recall/recall-entry';
import { usableRecord } from './book-marks';
import { compareVersions, newestOf, type SyncRecord, type SyncVersion } from './records';

/** The kinds of record a device's recall file holds. */
export type RecallItemType = 'recall' | 'recallSettings' | 'recallReviews' | 'recallSet';

/** One device's recall file for one book: `<book stem>.recall.<deviceId>.json`. */
export interface DeviceRecallFile {
  version: 1;
  device: string;
  records: SyncRecord[];
}

/** A book's recall list as every device's file says it is: what `<book>.recall.json` holds. */
export interface RecallState {
  entries: RecallEntry[];
  settings: RecallSettings;
  /** Every device's reviews of the entries that still exist, in the order they happened. */
  reviews: RecallReview[];
  /** The sets the reader saved, in the order they were made, each holding only entries that still exist. */
  sets: RecallSet[];
}

/** The id the book's recall settings are recorded under, one value for the book. */
const SETTINGS_ID = 'recallSettings';
/** The id a device's own reviews are recorded under. One per device, so never in conflict. */
const REVIEWS_ID = 'recallReviews';

/** The record for an entry added or edited here. Recorded as what was done, not found by comparing lists. */
export function entryRecord(entry: RecallEntry, device: string, version: SyncVersion): SyncRecord<RecallEntry> {
  return { id: entry.id, type: 'recall', device, version, deleted: false, item: entry };
}

/** The record for an entry deleted here, or a new entry discarded. */
export function entryDeletion(id: string, device: string, version: SyncVersion): SyncRecord {
  return { id, type: 'recall', device, version, deleted: true };
}

/** The record for a set saved or changed here. */
export function setRecord(set: RecallSet, device: string, version: SyncVersion): SyncRecord<RecallSet> {
  return { id: set.id, type: 'recallSet', device, version, deleted: false, item: set };
}

/** The record for a set deleted here. Its entries are kept. */
export function setDeletion(id: string, device: string, version: SyncVersion): SyncRecord {
  return { id, type: 'recallSet', device, version, deleted: true };
}

/** The record for the book's recall settings. */
export function settingsRecord(
  settings: RecallSettings,
  device: string,
  version: SyncVersion
): SyncRecord<RecallSettings> {
  return { id: SETTINGS_ID, type: 'recallSettings', device, version, deleted: false, item: settings };
}

/**
 * The record for this device's own reviews.
 *
 * **Only its own**, never the combined list from `<book>.recall.json`, which already holds every other device's
 * reviews and would count them twice at the next rebuild.
 */
export function reviewsRecord(
  own: readonly RecallReview[],
  device: string,
  version: SyncVersion
): SyncRecord<RecallReview[]> {
  return { id: REVIEWS_ID, type: 'recallReviews', device, version, deleted: false, item: [...own] };
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Is `value` a review the schedule can read? */
function usableReview(value: unknown): value is RecallReview {
  return isObject(value) && typeof value.entryId === 'string' && typeof value.at === 'number';
}

/** Is `item` an entry the list can show? A damaged one is skipped, as a damaged mark is. */
function usableEntry(item: unknown): item is RecallEntry {
  return (
    isObject(item) &&
    typeof item.id === 'string' &&
    typeof item.text === 'string' &&
    (item.kind === 'term' || item.kind === 'passage' || item.kind === 'card') &&
    isObject(item.source) &&
    typeof item.source.cfiRange === 'string'
  );
}

/** Is `item` a set the start page can list? A damaged one is skipped. */
function usableSet(item: unknown): item is RecallSet {
  return (
    isObject(item) &&
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    Array.isArray(item.entryIds) &&
    item.entryIds.every((id) => typeof id === 'string')
  );
}

/** Whether a record from a recall file is one the rebuild can read. A damaged one is skipped, not fatal. */
export function usableRecallRecord(record: unknown): record is SyncRecord {
  if (!usableRecord(record)) return false;
  if (record.type === 'recallReviews' && !record.deleted) return Array.isArray(record.item);
  return true;
}

/** This device's own reviews, as its file holds them. */
function reviewsIn(file: DeviceRecallFile | undefined): RecallReview[] {
  const rec = file?.records.find((r) => r.type === 'recallReviews' && r.id === REVIEWS_ID && !r.deleted);
  return Array.isArray(rec?.item) ? rec.item.filter(usableReview) : [];
}

/**
 * The reviews this device has recorded itself that are still worth keeping, to add a review's new answers to.
 *
 * **A deleted entry's reviews are dropped here**, when the device next saves. Each device writes only its own
 * record, so no device can remove another's. The rebuild ignores them in the meantime.
 */
export function ownReviews(
  files: readonly DeviceRecallFile[],
  device: string,
  entryIds: ReadonlySet<string>
): RecallReview[] {
  return reviewsIn(files.find((f) => f.device === device)).filter((r) => entryIds.has(r.entryId));
}

/** A device's records with `changes` applied: each replaces the record it supersedes, by type and id. */
export function withRecallChanges(records: readonly SyncRecord[], changes: readonly SyncRecord[]): SyncRecord[] {
  const key = (r: SyncRecord): string => `${r.type}:${r.id}`;
  const out = new Map(records.map((r) => [key(r), r]));
  for (const c of changes) out.set(key(c), c);
  return [...out.values()];
}

/** For each id of one type, the newest record anywhere. */
function winners(files: readonly DeviceRecallFile[], type: RecallItemType): Map<string, SyncRecord> {
  const all = new Map<string, SyncRecord[]>();
  for (const file of files) {
    for (const r of file.records) {
      if (r.type !== type) continue;
      const list = all.get(r.id);
      if (list) list.push(r);
      else all.set(r.id, [r]);
    }
  }
  const out = new Map<string, SyncRecord>();
  for (const [id, list] of all) {
    const best = newestOf(list);
    if (best) out.set(id, best);
  }
  return out;
}

/** Creation order, then id, which is the same on every device. */
function byCreation<T extends { id: string; createdAt: number }>(entries: T[]): T[] {
  return entries.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

/**
 * The book's recall list as every device's file says it is.
 *
 * - **Entries**: the newest record for each id wins, and a winning deletion removes it.
 * - **Settings**: the newest record wins. A book no device has set is off.
 * - **Reviews**: added up, not decided. Every device's own reviews count, and none overwrites another. The reviews of
 *   an entry that no longer exists are left out.
 * - **Sets**: the newest record for each id wins, as for entries, and an entry that no longer exists is left out of
 *   each.
 *
 * The same files in any order give the same result.
 */
export function rebuildRecall(files: readonly DeviceRecallFile[]): RecallState {
  const sorted = [...files].sort((a, b) => (a.device < b.device ? -1 : a.device > b.device ? 1 : 0));
  const entries: RecallEntry[] = [];
  for (const r of winners(sorted, 'recall').values()) {
    if (!r.deleted && usableEntry(r.item)) entries.push(r.item);
  }
  const live = new Set(entries.map((e) => e.id));

  const settingsWon = winners(sorted, 'recallSettings').get(SETTINGS_ID);
  const settings: RecallSettings =
    settingsWon && !settingsWon.deleted && isObject(settingsWon.item)
      ? { ...DEFAULT_RECALL_SETTINGS, ...(settingsWon.item as Partial<RecallSettings>) }
      : { ...DEFAULT_RECALL_SETTINGS };

  // Stable over devices sorted by id, so two reviews at the same moment fall in the same order everywhere.
  const reviews = sorted
    .flatMap((f) => reviewsIn(f))
    .filter((r) => live.has(r.entryId))
    .map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.at - b.r.at || a.i - b.i)
    .map(({ r }) => r);

  const sets: RecallSet[] = [];
  for (const r of winners(sorted, 'recallSet').values()) {
    if (r.deleted || !usableSet(r.item)) continue;
    const set = r.item;
    sets.push({
      id: set.id,
      name: set.name,
      entryIds: set.entryIds.filter((id) => live.has(id)),
      createdAt: typeof set.createdAt === 'number' ? set.createdAt : 0,
    });
  }

  return { entries: byCreation(entries), settings, reviews, sets: byCreation(sets) };
}

/** The newest version in any file but this device's, so this device's clock can be lifted past it. */
export function newestOtherVersion(files: readonly DeviceRecallFile[], device: string): SyncVersion | null {
  let newest: SyncRecord | null = null;
  for (const r of files.filter((f) => f.device !== device).flatMap((f) => f.records)) {
    if (!newest || compareVersions(r.version, newest.version, r.device, newest.device) > 0) newest = r;
  }
  return newest?.version ?? null;
}
