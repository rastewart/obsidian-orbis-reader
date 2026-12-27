// Reading history's files: each device's `<book>.history.<deviceId>.json` beside the book's other data, the device's
// rollup of every book, `orbis-history.<deviceId>.json`, and its marked rest days, `orbis-rest-days.<deviceId>.json`,
// both in the sync folder.
//
// The rules are `reading-history.ts`, and this is their file I/O. Each device writes only its own files, so a sync
// never has two devices writing one. The history files move, are renamed and are deleted with the book through
// `SIDECAR_SUFFIX`. See docs/design/reading-streaks-and-goals.md, The files.

import { type App, normalizePath, TFile } from 'obsidian';
import { getOrCreateDeviceId } from './device-store';
import type { HistoryOrbis } from './finish-by';
import { ensureFolder, ensureFolderPath, progressFolderPathFor, readJson, serialOrbisWrite } from './orbis-io';
import { LS_DEVICE_NAME, progressFilePathFor, readHistoryOrbis } from './progress';
import {
  emptyHistoryFile,
  emptyRollup,
  HISTORY_FILE_VERSION,
  type HistoryFile,
  type HistorySession,
  keepsEntry,
  parseHistoryFile,
  parseRollup,
  ROLLUP_FILE_VERSION,
  type Rollup,
  type RollupOrbis,
  withBook,
  withBookRenamed,
  withoutBook,
  withSessions,
} from './reading-history';
import { emptyRestFile, type RestFile, settleRestFile, withRestChange } from './rest-days';
import { sidecarStem } from './sidecar-names';
import { type DownloadChanges, isRemoved } from './sources/download-history';
import { readDownloads } from './sources/download-store';
import { syncFolderOf } from './sync/paths';

/** One device's history of a book: `<book>.history.<deviceId>.json`, in the book's `!orbis-data`. */
function historyFilePath(bookPath: string, deviceId: string): string {
  return `${progressFolderPathFor(bookPath)}/${sidecarStem(bookPath)}.history.${deviceId}.json`;
}

/** Is `path` a book's history file from one device, and whose? */
function historyFileParts(path: string): { bookPath: string; deviceId: string } | null {
  const m = /^(?:(.*)\/)?!orbis-data\/(.+)\.history\.([a-z0-9]+)\.json$/.exec(path);
  return m ? { bookPath: m[1] ? `${m[1]}/${m[2]}` : m[2], deviceId: m[3] } : null;
}

/** A rollup's file name. Found by name wherever it is, as the sync folder's other files are. */
function rollupFileName(deviceId: string): string {
  return `orbis-history.${deviceId}.json`;
}

const ROLLUP_NAME = /^orbis-history\.([a-z0-9]+)\.json$/;

/** Whether a vault path is a device's reading history rollup. */
export function isRollupPath(path: string): boolean {
  return ROLLUP_NAME.test(path.split('/').pop() ?? '');
}

const REST_NAME = /^orbis-rest-days\.([a-z0-9]+)\.json$/;

/** Whether a vault path is a device's file of marked rest days. */
export function isRestDaysPath(path: string): boolean {
  return REST_NAME.test(path.split('/').pop() ?? '');
}

const deviceName = (app: App): string => (app.loadLocalStorage(LS_DEVICE_NAME) as string | null) ?? '';

/** This device's history of a book, or null when it has none. */
export async function readOwnHistory(app: App, bookPath: string): Promise<HistoryFile | null> {
  return parseHistoryFile(await readJson(app, historyFilePath(bookPath, getOrCreateDeviceId(app))));
}

/** Where this device's rollup is: the file of that name wherever it is, or the sync folder when there is none yet. */
function ownRollupPath(app: App, syncFolder: string): string {
  const name = rollupFileName(getOrCreateDeviceId(app));
  const found = app.vault.getFiles().find((f) => f.name === name);
  return found ? found.path : `${syncFolderOf(syncFolder)}/${name}`;
}

/** What a rollup write needs to know. */
interface RollupPlace {
  syncFolder: string;
}

/**
 * Change this device's rollup and write it, one change at a time. A rollup that cannot be read, or one written by a
 * newer version, is started again or left alone. Returns the rollup as it now stands, or null when there is none.
 */
function changeRollup(app: App, place: RollupPlace, change: (rollup: Rollup) => Rollup): Promise<Rollup | null> {
  const path = normalizePath(ownRollupPath(app, place.syncFolder));
  return serialOrbisWrite(path, async () => {
    const deviceId = getOrCreateDeviceId(app);
    const held = parseRollup(await readJson(app, path));
    if (held && held.version > ROLLUP_FILE_VERSION) return held;
    const next = change(held ?? emptyRollup(deviceId, deviceName(app)));
    // No rollup and nothing to put in one: a rename or a delete with no history leaves no file behind.
    if (!held && Object.keys(next.books).length === 0) return null;
    const out: Rollup = {
      ...next,
      version: ROLLUP_FILE_VERSION,
      deviceId,
      deviceName: deviceName(app),
      built: Date.now(),
    };
    await ensureFolderPath(app, path.split('/').slice(0, -1).join('/'));
    await app.vault.adapter.write(path, JSON.stringify(out, null, 2));
    return out;
  });
}

/**
 * The copy of a book's `.orbis` fields the rollup keeps: the finish-by goal, the dates finished, and this device's
 * removed sessions, which its rollup leaves out. Read from the file, with its mtime.
 */
async function rollupOrbisOf(app: App, bookPath: string): Promise<RollupOrbis> {
  const held: HistoryOrbis = await readHistoryOrbis(app, bookPath).catch(() => ({}));
  const file = app.vault.getAbstractFileByPath(normalizePath(progressFilePathFor(bookPath)));
  const own = `${getOrCreateDeviceId(app)}@`;
  const out: RollupOrbis = { mtime: file instanceof TFile ? file.stat.mtime : 0 };
  if (held.finishBy) out.finishBy = held.finishBy;
  if (held.finishReached) out.finishReached = held.finishReached;
  if (held.finished?.length) out.finished = held.finished;
  const removed = (held.historyRemoved ?? []).filter((k) => k.startsWith(own));
  if (removed.length) out.removed = removed;
  return out;
}

/** Whether two copies say the same, whatever their mtimes. */
const sameCopy = (a: RollupOrbis | undefined, b: RollupOrbis): boolean =>
  !!a &&
  (a.finishBy ?? '') === (b.finishBy ?? '') &&
  (a.finishReached ?? '') === (b.finishReached ?? '') &&
  (a.finished ?? []).join() === (b.finished ?? []).join() &&
  [...(a.removed ?? [])].sort().join() === [...(b.removed ?? [])].sort().join();

/**
 * Write sessions into this device's history of a book, then put the book's entry in the rollup again from it.
 *
 * **Read, change and write**, one write at a time: two views of one book on one device each write only their own
 * sessions, found by their start, so neither writes over the other's. A file from a newer version is not written.
 * Returns this device's rollup as it now stands, for the totals to use without reading it back.
 */
export async function saveHistorySessions(
  app: App,
  bookFile: TFile,
  title: string,
  added: readonly { date: string; session: HistorySession }[],
  place: RollupPlace
): Promise<Rollup | null> {
  if (!added.length) return null;
  const deviceId = getOrCreateDeviceId(app);
  const path = normalizePath(historyFilePath(bookFile.path, deviceId));
  const file = await serialOrbisWrite(path, async () => {
    const held = parseHistoryFile(await readJson(app, path));
    if (held && held.version > HISTORY_FILE_VERSION) return null;
    const base = held ?? emptyHistoryFile(deviceId, deviceName(app));
    const next: HistoryFile = {
      ...withSessions(base, added),
      version: HISTORY_FILE_VERSION,
      deviceId,
      deviceName: deviceName(app),
    };
    await ensureFolder(app, bookFile);
    await app.vault.adapter.write(path, JSON.stringify(next, null, 2));
    return next;
  });
  if (!file) return null;
  const orbis = await rollupOrbisOf(app, bookFile.path);
  return changeRollup(app, place, (r) => withBook(r, bookFile.path, title, file, orbis));
}

/** A book's name from its path, for a rollup entry with no title yet. */
const nameOf = (bookPath: string): string => (bookPath.split('/').pop() ?? bookPath).replace(/\.[^.]+$/, '');

/**
 * Put a book's entry in this device's rollup again when its `.orbis` fields changed: a finish-by goal set, a session
 * removed or a date finished, here or on another device. A book this device's rollup doesn't have is left alone,
 * unless `addGoal` asks for it to go in once `keepsEntry` says so, as setting a goal or marking it finished here
 * does. Returns the rollup as it now stands when the entry was rebuilt, or null.
 */
export async function refreshBookInRollup(
  app: App,
  bookPath: string,
  place: RollupPlace,
  addGoal = false
): Promise<Rollup | null> {
  const held = parseRollup(await readJson(app, ownRollupPath(app, place.syncFolder)));
  if (held && held.version > ROLLUP_FILE_VERSION) return null;
  const book = held?.books[bookPath];
  const orbis = await rollupOrbisOf(app, bookPath);
  if (book ? sameCopy(book.orbis, orbis) : !addGoal || !keepsEntry(orbis)) return null;
  const file = await readOwnHistory(app, bookPath);
  return changeRollup(app, place, (r) =>
    withBook(r, bookPath, r.books[bookPath]?.title || book?.title || nameOf(bookPath), file, orbis)
  );
}

/**
 * Every device's history of a book, each from its own file. One that can't be read is left out. This device's is read
 * from where it goes, since the vault may not list one just written.
 */
export async function readBookHistories(app: App, bookPath: string): Promise<HistoryFile[]> {
  const listed = app.vault.getFiles().filter((f) => historyFileParts(f.path)?.bookPath === bookPath);
  const own = normalizePath(historyFilePath(bookPath, getOrCreateDeviceId(app)));
  const paths = new Set([own, ...listed.map((f) => f.path)]);
  const read = await Promise.all([...paths].map(async (path) => parseHistoryFile(await readJson(app, path))));
  return read.filter((f): f is HistoryFile => f !== null);
}

/** Take a renamed or moved book's entry to its new path in this device's rollup. */
export async function renameInRollup(app: App, oldPath: string, newPath: string, place: RollupPlace): Promise<void> {
  await changeRollup(app, place, (r) => withBookRenamed(r, oldPath, newPath));
}

/** Take a deleted book out of this device's rollup. */
export async function removeFromRollup(app: App, bookPath: string, place: RollupPlace): Promise<void> {
  await changeRollup(app, place, (r) => withoutBook(r, bookPath));
}

/** This device's history files in the vault, from the index: no file is read. */
function ownHistoryFiles(app: App): { file: TFile; bookPath: string }[] {
  const deviceId = getOrCreateDeviceId(app);
  const out: { file: TFile; bookPath: string }[] = [];
  for (const file of app.vault.getFiles()) {
    if (!file.name.includes('.history.')) continue;
    const parts = historyFileParts(file.path);
    if (parts && parts.deviceId === deviceId) out.push({ file, bookPath: parts.bookPath });
  }
  return out;
}

/** Whether a book counts: it is in the vault, or **Remove download** took it out and kept its data. */
const countsWith =
  (app: App, downloads: DownloadChanges) =>
  (bookPath: string): boolean =>
    app.vault.getAbstractFileByPath(bookPath) instanceof TFile || isRemoved(downloads, bookPath);

/**
 * Whether this device's rollup has to be built again: it is missing or unreadable, it is older than this device's
 * newest history file, it names a book that no longer counts, or it lacks a removed download whose data was kept, since
 * the mark can arrive after the rollup dropped the book.
 */
async function rollupIsStale(app: App, place: RollupPlace, downloads: DownloadChanges): Promise<boolean> {
  const counts = countsWith(app, downloads);
  const own = ownHistoryFiles(app);
  const rollup = parseRollup(await readJson(app, ownRollupPath(app, place.syncFolder)));
  if (!rollup) return own.length > 0;
  if (rollup.version > ROLLUP_FILE_VERSION) return false;
  const newest = Math.max(0, ...own.map((o) => o.file.stat.mtime));
  if (newest > rollup.built) return true;
  return (
    Object.keys(rollup.books).some((path) => !counts(path)) ||
    own.some(({ bookPath }) => !rollup.books[bookPath] && isRemoved(downloads, bookPath))
  );
}

/**
 * Build this device's rollup again from its history files. A book's title is kept from the old rollup, or is its
 * file name when there was none. A book the old rollup had for a date finished or a finish-by date, with no history
 * file here, stays while its `.orbis` still has one. Returns how many books it holds.
 */
async function rebuildRollup(app: App, place: RollupPlace, downloads: DownloadChanges): Promise<number> {
  const counts = countsWith(app, downloads);
  const own = ownHistoryFiles(app);
  const withFile = new Set(own.map((o) => o.bookPath));
  const before = parseRollup(await readJson(app, ownRollupPath(app, place.syncFolder)));
  const withoutFile = Object.keys(before?.books ?? {}).filter((path) => !withFile.has(path));
  const read = await Promise.all([
    ...own.map(async (o) => ({
      bookPath: o.bookPath,
      file: parseHistoryFile(await readJson(app, o.file.path)),
      orbis: await rollupOrbisOf(app, o.bookPath),
    })),
    ...withoutFile.map(async (bookPath) => ({ bookPath, file: null, orbis: await rollupOrbisOf(app, bookPath) })),
  ]);
  let count = 0;
  await changeRollup(app, place, (old) => {
    let next = emptyRollup(old.deviceId, old.deviceName);
    for (const { bookPath, file, orbis } of read) {
      if (!counts(bookPath)) continue;
      const title = old.books[bookPath]?.title || nameOf(bookPath);
      next = withBook(next, bookPath, title, file, orbis);
    }
    count = Object.keys(next.books).length;
    return next;
  });
  return count;
}

/** Build this device's rollup again if `rollupIsStale` says so. Returns how many books it now holds, or null. */
export async function refreshRollup(app: App, place: RollupPlace): Promise<number | null> {
  const downloads = await readDownloads(app, place);
  return (await rollupIsStale(app, place, downloads)) ? rebuildRollup(app, place, downloads) : null;
}

/**
 * The rollups the totals add up: this device's, and with `others` every other device's found in the vault. One that
 * cannot be read is left out, and of two from one device, such as a copy left in an old sync folder, the newer is kept.
 */
export async function readRollups(app: App, others: boolean): Promise<Rollup[]> {
  const own = getOrCreateDeviceId(app);
  const files = app.vault.getFiles().filter((f) => {
    const id = ROLLUP_NAME.exec(f.name)?.[1];
    return id !== undefined && (others || id === own);
  });
  const read = await Promise.all(files.map(async (f) => parseRollup(await readJson(app, f.path))));
  const byDevice = new Map<string, Rollup>();
  for (const r of read) {
    if (r && r.built >= (byDevice.get(r.deviceId)?.built ?? -1)) byDevice.set(r.deviceId, r);
  }
  return [...byDevice.values()];
}

/**
 * Where this device's file of rest days is: the file of that name wherever it is, or the sync folder when the vault
 * doesn't list one. A file just written there is read from there before the vault lists it.
 */
function ownRestPath(app: App, place: RollupPlace): string {
  const name = `orbis-rest-days.${getOrCreateDeviceId(app)}.json`;
  const found = app.vault.getFiles().find((f) => f.name === name);
  return normalizePath(found ? found.path : `${syncFolderOf(place.syncFolder)}/${name}`);
}

/**
 * The files of marked rest days this device reads: its own, and with `others` every other device's found in the
 * vault. One that can't be read is left out. Two from one device both count, since the newest change wins.
 */
export async function readRestFiles(app: App, others: boolean, place: RollupPlace): Promise<RestFile[]> {
  const own = getOrCreateDeviceId(app);
  const paths = new Set([ownRestPath(app, place)]);
  for (const f of app.vault.getFiles()) {
    const id = REST_NAME.exec(f.name)?.[1];
    if (id !== undefined && (others || id === own)) paths.add(f.path);
  }
  const read = await Promise.all([...paths].map(async (path) => settleRestFile(await readJson(app, path))));
  return read.filter((f): f is RestFile => f !== null);
}

/**
 * Mark or unmark dates in this device's file of rest days, read and written as one step. The file is found by name
 * wherever it is, or goes in the sync folder. Returns the file as it now stands.
 */
export function changeOwnRestDays(
  app: App,
  place: RollupPlace,
  dates: readonly string[],
  rest: boolean,
  now: number
): Promise<RestFile> {
  const deviceId = getOrCreateDeviceId(app);
  const path = ownRestPath(app, place);
  return serialOrbisWrite(path, async () => {
    const held = settleRestFile(await readJson(app, path)) ?? emptyRestFile(deviceId);
    const next = withRestChange({ ...held, deviceId }, dates, rest, now);
    await ensureFolderPath(app, path.split('/').slice(0, -1).join('/'));
    await app.vault.adapter.write(path, JSON.stringify(next, null, 2));
    return next;
  });
}
