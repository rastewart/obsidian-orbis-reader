// A book's recall files. Each device writes one holding only its own changes, and `<book>.recall.json` is rebuilt
// from all of them.
//
// The rules are `sync/recall.ts`, and this is their file I/O. The files sit beside the book's `.orbis` in
// `!orbis-data/`, and move, are renamed and are deleted with the book through `SIDECAR_SUFFIX`. See
// docs/design/look-up-recall-list.md, Where the recall list is stored.

import { type App, normalizePath, type TFile } from 'obsidian';
import { getOrCreateDeviceId } from '../device-store';
import { ensureFolder, progressFolderPathFor, serialOrbisWrite } from '../orbis-io';
import { sidecarStem } from '../sidecar-names';
import { nextVersion, observeVersion } from '../sync/clock';
import {
  type DeviceRecallFile,
  entryDeletion,
  entryRecord,
  newestOtherVersion,
  ownReviews,
  type RecallState,
  rebuildRecall,
  reviewsRecord,
  setDeletion,
  setRecord,
  settingsRecord,
  usableRecallRecord,
  withRecallChanges,
} from '../sync/recall';
import type { SyncRecord, SyncVersion } from '../sync/records';
import type { RecallEntry, RecallReview, RecallSet, RecallSettings } from './recall-entry';

/** Announce that a book's recall list changed, here or on another device, so every open view of it can catch up. */
export const RECALL_CHANGED_EVENT = 'orbis:recall-changed';

/** One device's recall file for a book: `<book>.recall.<deviceId>.json`. */
export function recallDeviceFilePath(bookPath: string, deviceId: string): string {
  return `${progressFolderPathFor(bookPath)}/${sidecarStem(bookPath)}.recall.${deviceId}.json`;
}

/** The book's recall list rebuilt from every device's file: `<book>.recall.json`. */
export function recallFilePath(bookPath: string): string {
  return `${progressFolderPathFor(bookPath)}/${sidecarStem(bookPath)}.recall.json`;
}

/** What `<book>.recall.json` holds. */
interface RecallFile extends RecallState {
  version: 1;
}

/** Is `path` a book's recall file from one device, and whose? `<book>.recall.<deviceId>.json` in `!orbis-data`. */
export function recallFileParts(path: string): { bookPath: string; device: string } | null {
  const m = /^(?:(.*)\/)?!orbis-data\/(.+)\.recall\.([a-z0-9]+)\.json$/.exec(path);
  return m ? { bookPath: m[1] ? `${m[1]}/${m[2]}` : m[2], device: m[3] } : null;
}

/** Every device's recall file for this book, this device's included. A file that cannot be read is skipped. */
async function readRecallFiles(app: App, bookPath: string): Promise<DeviceRecallFile[]> {
  const folder = normalizePath(progressFolderPathFor(bookPath));
  if (!(await app.vault.adapter.exists(folder))) return [];
  const out: DeviceRecallFile[] = [];
  for (const path of (await app.vault.adapter.list(folder)).files) {
    const parts = recallFileParts(normalizePath(path));
    if (!parts || parts.bookPath !== normalizePath(bookPath)) continue;
    try {
      const data = JSON.parse(await app.vault.adapter.read(path)) as Partial<DeviceRecallFile>;
      if (typeof data.device === 'string' && Array.isArray(data.records)) {
        out.push({ version: 1, device: data.device, records: data.records.filter(usableRecallRecord) });
      }
    } catch {
      /* a half-synced or damaged file: the next rebuild reads it again */
    }
  }
  return out;
}

/** The recall list from `files`, after lifting this device's clock past every other device's records. */
function rebuiltFrom(files: readonly DeviceRecallFile[], device: string): RecallState {
  const newest = newestOtherVersion(files, device);
  if (newest) observeVersion(newest, Date.now());
  return rebuildRecall(files);
}

/** The book's recall list as every device's file says it is. A book with no recall files has an empty list. */
export async function readRecall(app: App, bookFile: TFile): Promise<RecallState> {
  return rebuiltFrom(await readRecallFiles(app, bookFile.path), getOrCreateDeviceId(app));
}

/**
 * Write `<book>.recall.json` from `state`, only when it differs, and say whether it wrote. Two devices that have seen
 * the same changes write the same bytes, so they stop writing.
 */
async function writeRecallFile(app: App, bookFile: TFile, state: RecallState): Promise<boolean> {
  const path = normalizePath(recallFilePath(bookFile.path));
  const file: RecallFile = { version: 1, ...state };
  const text = JSON.stringify(file, null, 2);
  return serialOrbisWrite(path, async () => {
    if ((await app.vault.adapter.exists(path)) && (await app.vault.adapter.read(path)) === text) return false;
    await ensureFolder(app, bookFile);
    await app.vault.adapter.write(path, text);
    return true;
  });
}

/**
 * Rebuild a book's `<book>.recall.json` from every device's file, after another device's file arrived. Returns whether
 * it wrote. A book with no recall files is left with none.
 */
export async function rebuildRecallFile(app: App, bookFile: TFile): Promise<boolean> {
  const files = await readRecallFiles(app, bookFile.path);
  if (!files.length) return false;
  return writeRecallFile(app, bookFile, rebuiltFrom(files, getOrCreateDeviceId(app)));
}

/** The records for one change, given every device's files, this device's id and a source of versions. */
type RecallChange = (files: readonly DeviceRecallFile[], device: string, version: () => SyncVersion) => SyncRecord[];

/**
 * Add one change to this device's recall file, rebuild `<book>.recall.json`, and tell every open view of the book.
 * Returns the book's recall list as it now is.
 *
 * **One at a time per device file.** A change reads the file, adds to it and writes the whole file back, so two that
 * overlapped would both read the same version and the second would write back over the first one's change.
 */
function recordRecall(app: App, bookFile: TFile, change: RecallChange): Promise<RecallState> {
  const device = getOrCreateDeviceId(app);
  const path = normalizePath(recallDeviceFilePath(bookFile.path, device));
  return serialOrbisWrite(path, async () => {
    const files = await readRecallFiles(app, bookFile.path);
    const records = change(files, device, () => nextVersion(Date.now()));
    const mine = files.find((f) => f.device === device)?.records ?? [];
    const file: DeviceRecallFile = { version: 1, device, records: withRecallChanges(mine, records) };
    await ensureFolder(app, bookFile);
    await app.vault.adapter.write(path, JSON.stringify(file, null, 2));
    const others = files.filter((f) => f.device !== device);
    const state = rebuiltFrom([...others, file], device);
    await writeRecallFile(app, bookFile, state);
    app.workspace.trigger(RECALL_CHANGED_EVENT, bookFile.path);
    return state;
  });
}

/** Save an entry added or edited on this device. */
export function saveRecallEntry(app: App, bookFile: TFile, entry: RecallEntry): Promise<RecallState> {
  return recordRecall(app, bookFile, (_files, device, version) => [entryRecord(entry, device, version())]);
}

/** Save several entries at once, as an export marking those it wrote: one write of this device's file. */
export function saveRecallEntries(app: App, bookFile: TFile, entries: readonly RecallEntry[]): Promise<RecallState> {
  return recordRecall(app, bookFile, (_files, device, version) =>
    entries.map((entry) => entryRecord(entry, device, version()))
  );
}

/** Delete an entry, or discard a new one. Its reviews go too, as `rebuildRecall` and `ownReviews` say. */
export function deleteRecallEntry(app: App, bookFile: TFile, id: string): Promise<RecallState> {
  return recordRecall(app, bookFile, (_files, device, version) => [entryDeletion(id, device, version())]);
}

/** Save a set made or changed on this device. */
export function saveRecallSet(app: App, bookFile: TFile, set: RecallSet): Promise<RecallState> {
  return recordRecall(app, bookFile, (_files, device, version) => [setRecord(set, device, version())]);
}

/** Delete a set. Its entries are kept. */
export function deleteRecallSet(app: App, bookFile: TFile, id: string): Promise<RecallState> {
  return recordRecall(app, bookFile, (_files, device, version) => [setDeletion(id, device, version())]);
}

/** Save the book's recall settings, such as its switch for adding automatically. */
export function saveRecallSettings(app: App, bookFile: TFile, settings: RecallSettings): Promise<RecallState> {
  return recordRecall(app, bookFile, (_files, device, version) => [settingsRecord(settings, device, version())]);
}

/**
 * Add the answers of one review to this device's reviews. Saved once at the end of a review, not after each card.
 *
 * The reviews of entries deleted since this device last saved are dropped from its record here.
 */
export function addRecallReviews(app: App, bookFile: TFile, added: readonly RecallReview[]): Promise<RecallState> {
  return recordRecall(app, bookFile, (files, device, version) => {
    const live = new Set(rebuildRecall(files).entries.map((e) => e.id));
    const kept = ownReviews(files, device, live);
    return [reviewsRecord([...kept, ...added.filter((r) => live.has(r.entryId))], device, version())];
  });
}
