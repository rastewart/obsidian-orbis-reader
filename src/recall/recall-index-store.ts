// A book's recall index files: `<book>.recall-index.<deviceId>.json`, each one device's results.
//
// There is no combined file. Any device's result is right for what its labels say, so a device reads every file and
// writes only its own. They sit beside the book's other files in `!orbis-data/`, and move, are renamed and are deleted
// with the book through `SIDECAR_SUFFIX`. See docs/design/look-up-recall-list.md, The index files.

import { type App, normalizePath, type TFile } from 'obsidian';
import { getOrCreateDeviceId } from '../device-store';
import { ensureFolder, progressFolderPathFor, serialOrbisWrite } from '../orbis-io';
import { sidecarStem } from '../sidecar-names';
import type { RecallIndexFile, RecallIndexResult } from './recall-index';

/** One device's index file for a book. */
export function recallIndexFilePath(bookPath: string, deviceId: string): string {
  return `${progressFolderPathFor(bookPath)}/${sidecarStem(bookPath)}.recall-index.${deviceId}.json`;
}

/** Is `path` a book's index file from one device, and whose? */
export function recallIndexFileParts(path: string): { bookPath: string; device: string } | null {
  const m = /^(?:(.*)\/)?!orbis-data\/(.+)\.recall-index\.([a-z0-9]+)\.json$/.exec(path);
  return m ? { bookPath: m[1] ? `${m[1]}/${m[2]}` : m[2], device: m[3] } : null;
}

/** Every device's index file for the book, this device's first. A file that cannot be read is skipped. */
export async function readRecallIndexFiles(app: App, bookPath: string): Promise<RecallIndexFile[]> {
  const folder = normalizePath(progressFolderPathFor(bookPath));
  if (!(await app.vault.adapter.exists(folder))) return [];
  const me = getOrCreateDeviceId(app);
  const out: RecallIndexFile[] = [];
  for (const path of (await app.vault.adapter.list(folder)).files) {
    const parts = recallIndexFileParts(normalizePath(path));
    if (!parts || parts.bookPath !== normalizePath(bookPath)) continue;
    try {
      const data = JSON.parse(await app.vault.adapter.read(path)) as Partial<RecallIndexFile>;
      if (typeof data.device === 'string' && Array.isArray(data.results)) {
        out.push({ version: 1, device: data.device, results: data.results });
      }
    } catch {
      /* half-synced or damaged: the entries it held are searched for again */
    }
  }
  return out.sort((a, b) => Number(b.device === me) - Number(a.device === me));
}

/** Write this device's index file for the book. */
export function writeRecallIndexFile(app: App, bookFile: TFile, results: readonly RecallIndexResult[]): Promise<void> {
  const device = getOrCreateDeviceId(app);
  const path = normalizePath(recallIndexFilePath(bookFile.path, device));
  const file: RecallIndexFile = { version: 1, device, results: [...results] };
  return serialOrbisWrite(path, async () => {
    await ensureFolder(app, bookFile);
    await app.vault.adapter.write(path, JSON.stringify(file));
  });
}
