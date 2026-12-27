// The download history's files: `orbis-downloads.<deviceId>.json` in the sync folder, one for each device.
//
// The rules are `download-history.ts`, and this is their file I/O. Each device writes only its own file, as with marked
// rest days. See docs/design/book-sources.md, Download history.

import { type App, normalizePath, TFile } from 'obsidian';
import { getOrCreateDeviceId, readDeviceValue, writeDeviceValue } from '../device-store';
import { multiDeviceEnabled } from '../multi-device';
import { ensureFolderPath, readJson, serialOrbisWrite } from '../orbis-io';
import { syncFolderOf } from '../sync/paths';
import {
  changedRecords,
  type DownloadChanges,
  type DownloadFile,
  type DownloadRecord,
  hasRecordAt,
  isRemoved,
  LATE_REMOVAL_MS,
  lateRemoval,
  mergeDownloads,
  removedAtOf,
  savedRecord,
  settleDownloadFile,
} from './download-history';

const NAME = /^orbis-downloads\.([a-z0-9]+)\.json$/;

/** Whether a vault path is a device's download history. */
export const isDownloadsPath = (path: string): boolean => NAME.test(path.split('/').pop() ?? '');

/** Where this device's file goes when there is none yet. */
interface Place {
  syncFolder?: string;
}

/** This device's file, wherever it is, or in the sync folder when the vault doesn't list one. */
function ownPath(app: App, place: Place): string {
  const name = `orbis-downloads.${getOrCreateDeviceId(app)}.json`;
  const found = app.vault.getFiles().find((f) => f.name === name);
  return normalizePath(found ? found.path : `${syncFolderOf(place.syncFolder)}/${name}`);
}

/** The other devices' files in the vault. */
function othersPaths(app: App): string[] {
  const own = getOrCreateDeviceId(app);
  return app.vault
    .getFiles()
    .filter((f) => isDownloadsPath(f.path) && NAME.exec(f.name)?.[1] !== own)
    .map((f) => f.path);
}

/**
 * The history, from this device's file and, with `others`, every other device's.
 *
 * **The page follows the multi-device switch, and what happens to a book's data doesn't.** The vault's files sync
 * whatever that switch says, so a book another device removed on purpose is deleted here too, and its data has to stay.
 */
export async function readDownloads(app: App, place: Place, others = true): Promise<DownloadChanges> {
  const paths = [ownPath(app, place), ...(others ? othersPaths(app) : [])];
  const read = await Promise.all(paths.map(async (path) => settleDownloadFile(await readJson(app, path))));
  return mergeDownloads(read.filter((f): f is DownloadFile => f !== null));
}

/** Put changes in this device's file, read and written as one step. Nothing to change writes nothing. */
function writeChanges(app: App, place: Place, make: (held: DownloadChanges) => DownloadChanges): Promise<void> {
  const path = ownPath(app, place);
  return serialOrbisWrite(path, async () => {
    const changes = make(await readDownloads(app, place));
    if (!Object.keys(changes).length) return;
    const own = settleDownloadFile(await readJson(app, path));
    const next: DownloadFile = {
      version: 1,
      deviceId: getOrCreateDeviceId(app),
      records: { ...own?.records, ...changes },
    };
    await ensureFolderPath(app, path.split('/').slice(0, -1).join('/'));
    await app.vault.adapter.write(path, JSON.stringify(next, null, 2));
  });
}

/** A book was downloaded. */
export const recordDownload = (app: App, place: Place, record: DownloadRecord): Promise<void> =>
  writeChanges(app, place, (held) => savedRecord(held, record, Date.now(), crypto.randomUUID()));

const changeAt = (
  app: App,
  place: Place,
  path: string,
  edit: (record: DownloadRecord) => DownloadRecord | null | undefined
): Promise<void> =>
  writeChanges(app, place, (held) =>
    changedRecords(held, (record) => (record.path === path ? edit(record) : undefined), Date.now())
  );

/** The removals this device has met, by when each was made. Only the ones that can still be met late are kept. */
const SEEN_KEY = 'orbis-removals-seen';

function removalsSeen(): number[] {
  try {
    const held: unknown = JSON.parse(readDeviceValue(SEEN_KEY) ?? '[]');
    return Array.isArray(held) ? held.filter((at): at is number => typeof at === 'number') : [];
  } catch {
    return [];
  }
}

function removalSeen(at: number): void {
  const seen = removalsSeen();
  if (!at || seen.includes(at)) return;
  const recent = seen.filter((other) => Date.now() - other < LATE_REMOVAL_MS);
  writeDeviceValue(SEEN_KEY, JSON.stringify([...recent, at]));
}

/** Mark the book at a path as removed on purpose, before its file goes, so its data is kept on every device. */
export async function markRemoved(app: App, place: Place, path: string): Promise<void> {
  const removedAt = Date.now();
  removalSeen(removedAt);
  await changeAt(app, place, path, (record) => ({ ...record, removed: true, removedAt }));
}

/** The file couldn't go, so it was never removed. */
export const unmarkRemoved = (app: App, place: Place, path: string): Promise<void> =>
  changeAt(app, place, path, ({ removed: _, removedAt: __, ...record }) => record);

/** A book is at this path again, however it came. Deleting it from now on is a deletion like any other. */
export async function markReturned(app: App, place: Place, path: string): Promise<void> {
  // It couldn't come back here without having gone, so its removal was met.
  removalSeen(removedAtOf(await readDownloads(app, place), path));
  await changeAt(app, place, path, ({ removed, ...record }) => (removed ? record : undefined));
}

/** Remove the record of the book at a path. */
export const forgetDownload = (app: App, place: Place, path: string): Promise<void> =>
  changeAt(app, place, path, () => null);

/** A book was moved or renamed. It may be where a removed one was, whose mark isn't for it. */
export async function moveDownload(app: App, place: Place, from: string, to: string): Promise<void> {
  await changeAt(app, place, from, (record) => ({ ...record, path: to }));
  await markReturned(app, place, to);
}

/**
 * A folder was moved or renamed. Its books are followed one by one, and this takes the ones not in the vault, whose
 * reading data went with the folder.
 */
export const moveDownloadsUnder = (app: App, place: Place, from: string, to: string): Promise<void> =>
  writeChanges(app, place, (held) =>
    changedRecords(
      held,
      (record) =>
        record.path.startsWith(`${from}/`) && !(app.vault.getAbstractFileByPath(record.path) instanceof TFile)
          ? { ...record, path: `${to}${record.path.slice(from.length)}` }
          : undefined,
      Date.now()
    )
  );

/** How long a deleted book in the history waits for another device's mark, and how often it looks. */
const MARK_WAIT_MS = 30_000;
const MARK_LOOK_MS = 2000;

/**
 * Whether a deleted book's data stays: **Remove download** took it out, here or on another device, or it's back.
 *
 * **Sync can bring the deletion after the mark is gone**, when the book was downloaded again at once and is still on its
 * way here. The time of the removal is still in its record, and counts once on each device.
 *
 * **Sync can bring the deletion before the mark.** So a book in the history waits for one, while another device could
 * have made it. A book that isn't in the history is answered at once.
 */
export async function keepsDataOf(app: App, place: Place, path: string, deletedAt = Date.now()): Promise<boolean> {
  for (;;) {
    const held = await readDownloads(app, place);
    if (isRemoved(held, path) || lateRemoval(held, path, deletedAt, removalsSeen())) {
      removalSeen(removedAtOf(held, path));
      return true;
    }
    if (!hasRecordAt(held, path)) return false;
    // Downloaded again while its deletion was being looked at.
    if (app.vault.getAbstractFileByPath(path) instanceof TFile) return true;
    if (!multiDeviceEnabled() && !othersPaths(app).length) return false;
    if (Date.now() - deletedAt >= MARK_WAIT_MS) return false;
    await new Promise((resolve) => window.setTimeout(resolve, MARK_LOOK_MS));
  }
}
