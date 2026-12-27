// Taking a book out of the vault: everything Orbis has about a deleted one, and the two removals the book sources page
// offers.
//
// **A book and its reading data stay a pair**, since Orbis needs the book to show most of the data. **Remove download**
// is the one exception, and the download history is what leads back to it. See docs/design/book-sources.md, Download
// history.

import { type App, debounce, Notice, TFile } from 'obsidian';
import { hasBookData, trashBookData } from './book-data-trash';
import { removeFromRollup } from './history-store';
import { t } from './i18n';
import type { TranslationKey } from './i18n/en';
import { coversFolderFor } from './library/cataloging';
import type { TitleNoteKeepReason } from './library/title-note-cleanup';
import { removeTitleNoteFor, titleNoteWouldGo } from './library/title-note-delete';
import type { OrbisPluginSettings } from './settings';
import { forgetDownload, isDownloadsPath, markRemoved, unmarkRemoved } from './sources/download-store';
import { VIEW_TYPE_ORBIS } from './view-types';

type Log = (msg: string, extra?: unknown) => void;

/** Why a title note outlived its book, as the reader is told it. One string per reason, because "it has your
 *  edits" is a different fact from "another note links to it" and only one of them is ever true. */
const TITLE_NOTE_KEPT_MESSAGE: Record<TitleNoteKeepReason, TranslationKey> = {
  wrote: 'notices.title_note_kept_wrote',
  properties: 'notices.title_note_kept_properties',
  linked: 'notices.title_note_kept_linked',
  'other-files': 'notices.title_note_kept_other_files',
};

/**
 * Trash everything Orbis has about a book that is gone: its reading data, its place in the reading history's totals and
 * its title note, unless the note is the reader's own too. Returns how many files went.
 */
export async function trashBookTraces(
  app: App,
  settings: OrbisPluginSettings,
  bookPath: string,
  log: Log
): Promise<number> {
  const removed = await trashBookData(app, bookPath, log);
  if (settings.historyEnabled) await removeFromRollup(app, bookPath, { syncFolder: settings.syncFolder ?? '' });
  // The record describing the book, if the library is on and the note is still purely ours — see `titleNoteKeepReason`.
  // After the data, because a note kept for the reader's sake is the one thing here worth reporting, and it reads
  // better as the last word than as a preamble.
  return settings.libraryEnabled ? removed + (await trashTitleNote(app, settings, bookPath, log)) : removed;
}

async function trashTitleNote(app: App, settings: OrbisPluginSettings, bookPath: string, log: Log): Promise<number> {
  const outcome = await removeTitleNoteFor(app, bookPath, { coversFolder: coversFolderFor(settings) });
  if (outcome.status === 'trashed') {
    log('trashed the title note', outcome.path);
    if (outcome.coverTrashed) log('trashed the cover — nothing else used it', outcome.coverTrashed);
    return 1;
  }
  if (outcome.status === 'kept' && outcome.kept) {
    log('kept the title note', { path: outcome.path, because: outcome.kept, trimmed: outcome.filesTrimmed });
    // Said out loud, and said WHY: a note that survives a deletion is a surprise otherwise, and the reason is the
    // difference between "Orbis decided" and "you did something Orbis respects".
    const name = outcome.path?.split('/').pop()?.replace(/\.md$/, '') ?? '';
    new Notice(t(TITLE_NOTE_KEPT_MESSAGE[outcome.kept], { name }));
  } else if (outcome.status === 'ambiguous') {
    // Two records naming one book: deleting either could be the wrong one, so neither goes.
    log('kept every title note — more than one names this book', outcome.paths);
  } else {
    log('no title note names this book');
  }
  return 0;
}

/**
 * **Remove download**: move a book to the trash and keep everything else. Its open tabs close first, which saves the
 * place and the time read. **Marked before the file goes**, so whoever sees the deletion, this device or another, finds
 * the mark. Returns whether it went.
 */
export async function removeDownload(app: App, settings: OrbisPluginSettings, bookPath: string): Promise<boolean> {
  const file = app.vault.getAbstractFileByPath(bookPath);
  if (!(file instanceof TFile)) return false;
  // By the tab's state, since a tab not looked at since Obsidian started has no reader in it yet.
  for (const leaf of app.workspace.getLeavesOfType(VIEW_TYPE_ORBIS)) {
    if (leaf.getViewState().state?.file === bookPath) leaf.detach();
  }
  await markRemoved(app, settings, bookPath);
  try {
    await app.fileManager.trashFile(file);
    return true;
  } catch (e) {
    await unmarkRemoved(app, settings, bookPath);
    throw e;
  }
}

/** What **Remove from history** would trash for a book that is gone, so its dialog can say so. */
export async function tracesKept(
  app: App,
  settings: OrbisPluginSettings,
  bookPath: string
): Promise<{ data: boolean; note: boolean }> {
  return { data: hasBookData(app, bookPath), note: settings.libraryEnabled && (await titleNoteWouldGo(app, bookPath)) };
}

/** **Remove from history**: trash the data kept for a book that is gone, then its record. */
export async function clearDownload(
  app: App,
  settings: OrbisPluginSettings,
  bookPath: string,
  log: Log
): Promise<boolean> {
  // It may have come back since the page was drawn, and its data is in use again.
  if (app.vault.getAbstractFileByPath(bookPath) instanceof TFile) return false;
  await trashBookTraces(app, settings, bookPath, log);
  await forgetDownload(app, settings, bookPath);
  return true;
}

/** Call `changed` a moment after a device's download history changes, here or by sync. */
export function watchDownloads(
  plugin: { app: App; registerEvent(ref: ReturnType<App['vault']['on']>): void; register(cb: () => void): void },
  changed: () => void
): void {
  const soon = debounce(changed, 500, true);
  const look = ({ path }: { path: string }): void => {
    if (isDownloadsPath(path)) soon();
  };
  const { vault } = plugin.app;
  plugin.registerEvent(vault.on('create', look));
  plugin.registerEvent(vault.on('modify', look));
  plugin.registerEvent(vault.on('delete', look));
  plugin.register(() => soon.cancel());
}
