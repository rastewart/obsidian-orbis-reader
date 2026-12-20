// Marking a book finished: from the command, the reading data and the offer at the end point, with the Library's
// reading status kept in step both ways. Kept apart from `history-setup.ts`, so the reader can offer it without
// importing the history view. See docs/design/reading-streaks-and-goals.md, Finished books.

import { type App, Notice, TFile } from 'obsidian';
import { isBookExtension } from './book-formats';
import type { HistoryHub } from './history-hub';
import { t } from './i18n';
import { parseRecord } from './library/record';
import { resolveRecordFile } from './library/resolve';
import { setReadingStatus } from './library/status';
import { titleNoteFor } from './library/title-note';
import { localDate } from './reading-history';

/** What marking a book finished needs from the plugin. */
interface FinishPlugin {
  app: App;
  history: HistoryHub;
  settings: { historyEnabled?: boolean; historyGoalNotices?: boolean; libraryEnabled?: boolean };
}

/**
 * Mark a book finished today, and say so. With the Library on and a title note for the book, the note is marked read
 * too, which writes `date_read` the first time.
 */
export async function markBookFinished(plugin: FinishPlugin, bookFile: TFile, hub = plugin.history): Promise<void> {
  const added = await hub.markFinished(bookFile, localDate(Date.now()));
  if (!added) {
    new Notice(t('history.finished_already'));
    return;
  }
  new Notice(t('history.finished_notice'));
  if (plugin.settings.libraryEnabled !== true) return;
  const note = titleNoteFor(plugin.app, bookFile.path);
  if (!note) return;
  const record = parseRecord(note.path, plugin.app.metadataCache.getFileCache(note)?.frontmatter);
  if (record?.status !== 'read') await setReadingStatus(plugin.app, note.path, 'read');
}

/**
 * A title note was marked read in the Library: each of its books in the vault is marked finished today. A book marked
 * finished today already is left as it is, which is also what keeps `markBookFinished` from marking it twice.
 */
export function markedReadInLibrary(plugin: FinishPlugin, hub: HistoryHub, notePath: string): void {
  if (plugin.settings.historyEnabled !== true) return;
  const app = plugin.app;
  const note = app.vault.getAbstractFileByPath(notePath);
  if (!(note instanceof TFile)) return;
  const record = parseRecord(note.path, app.metadataCache.getFileCache(note)?.frontmatter);
  const today = localDate(Date.now());
  for (const link of record?.files ?? []) {
    const book = resolveRecordFile(app, link, notePath);
    if (book && isBookExtension(book.extension)) void hub.markFinished(book, today).catch(() => false);
  }
}

/** How long the offer to mark a book finished stays, long enough to read on a phone. */
const OFFER_MS = 20_000;

/**
 * The end point was read. A finish-by goal just reached says so, if goal notices are on. With `offer`, the notice
 * offers **Mark as finished**, and stays a while, since it asks something.
 */
export function offerFinished(
  plugin: FinishPlugin,
  bookFile: TFile,
  { reached, offer }: { reached: boolean; offer: boolean }
): void {
  const say = reached && plugin.settings.historyGoalNotices !== false;
  if (!offer) {
    if (say) new Notice(t('history.finish_reached_notice'));
    return;
  }
  const notice = new Notice(
    createFragment((frag) => {
      frag.createDiv({ text: say ? t('history.finish_reached_notice') : t('history.end_reached_notice') });
      const button = frag.createEl('button', {
        cls: 'mod-cta',
        text: t('history.mark_finished'),
      });
      button.addEventListener('click', (ev) => {
        ev.stopPropagation();
        notice.hide();
        void markBookFinished(plugin, bookFile);
      });
    }),
    OFFER_MS
  );
}
