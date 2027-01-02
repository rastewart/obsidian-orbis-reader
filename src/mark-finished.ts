// Marking a book finished: from the command, the reading data and the offer at the end point, with the Library's
// reading status kept in step both ways. Kept apart from `history-setup.ts`, so the reader can offer it without
// importing the history view. See docs/design/reading-streaks-and-goals.md, Finished books.

import { type App, Notice, TFile } from 'obsidian';
import { isBookExtension } from './book-formats';
import { fullDateLabel } from './finish-by';
import { bookSecByDate } from './finish-by-book';
import type { HistoryHub } from './history-hub';
import { DAY_READ_SEC } from './history-periods';
import { readBookHistories } from './history-store';
import { t } from './i18n';
import { parseRecord } from './library/record';
import { resolveRecordFile } from './library/resolve';
import { setReadingStatus } from './library/status';
import { titleNoteFor } from './library/title-note';
import { localDate } from './reading-history';
import { datePart } from './reading-lists';

/** What marking a book finished needs from the plugin. */
interface FinishPlugin {
  app: App;
  history: HistoryHub;
  settings: { historyEnabled?: boolean; historyGoalNotices?: boolean; libraryEnabled?: boolean };
}

/**
 * Mark a book finished on a date, today unless another is given, and say so. With the Library on and a title note for
 * the book, the note is marked read too, which writes the date as `date_read` the first time. **A note marked `reading`
 * is left alone when the date is an earlier time through**, since the book is being read again (`beganAgain`).
 */
export async function markBookFinished(
  plugin: FinishPlugin,
  bookFile: TFile,
  hub = plugin.history,
  date = localDate(Date.now())
): Promise<void> {
  const today = date === localDate(Date.now());
  const added = await hub.markFinished(bookFile, date);
  if (!added) {
    new Notice(today ? t('history.finished_already') : t('history.finished_already_on', { date: fullDateLabel(date) }));
    return;
  }
  new Notice(today ? t('history.finished_notice') : t('history.finished_notice_on', { date: fullDateLabel(date) }));
  if (plugin.settings.libraryEnabled !== true) return;
  const note = titleNoteFor(plugin.app, bookFile.path);
  if (!note) return;
  const record = parseRecord(note.path, plugin.app.metadataCache.getFileCache(note)?.frontmatter);
  if (!today && record?.status === 'reading' && (await beganAgain(plugin.app, hub, bookFile, date, record.dateRead))) {
    return;
  }
  if (record?.status !== 'read') await setReadingStatus(plugin.app, note.path, 'read', date);
}

/**
 * Whether a book being read was begun again after `date`: it was finished on a later date, or read for a minute or more
 * on a later day, on any device. Otherwise the date ends the time through that its status is about, as when a book
 * finished on Sunday is marked on Tuesday. The note's `date_read` can be typed by hand, so it's compared as far as
 * it was written, and text that isn't a date is ignored (`datePart`).
 */
async function beganAgain(app: App, hub: HistoryHub, book: TFile, date: string, dateRead: string): Promise<boolean> {
  const { finished = [], historyRemoved = [] } = hub.goalOf(book.path);
  const part = datePart(dateRead);
  if (finished.some((d) => d > date) || (part && part > date.slice(0, part.length))) return true;
  const secOn = bookSecByDate(await readBookHistories(app, book.path), new Set(historyRemoved));
  return [...secOn].some(([day, sec]) => day > date && sec >= DAY_READ_SEC);
}

/** Mark chapters of a book as read on a date, and say so. */
export async function markChaptersRead(
  hub: HistoryHub,
  bookFile: TFile,
  title: string,
  hrefs: readonly string[],
  date: string
): Promise<void> {
  if (!(await hub.markChapters(bookFile, title, hrefs, date))) return;
  const n = hrefs.length;
  new Notice(n === 1 ? t('history.one_chapter_marked') : t('history.chapters_marked', { n: String(n) }));
}

/**
 * A title note was marked read: each of its books in the vault is marked finished on `date`, which is today from the
 * Library. A book finished on that date already is left as it is, which is also what keeps `markBookFinished` from
 * marking it twice.
 */
export function markedReadInLibrary(plugin: FinishPlugin, hub: HistoryHub, notePath: string, date: string): void {
  if (plugin.settings.historyEnabled !== true) return;
  const app = plugin.app;
  const note = app.vault.getAbstractFileByPath(notePath);
  if (!(note instanceof TFile)) return;
  const record = parseRecord(note.path, app.metadataCache.getFileCache(note)?.frontmatter);
  for (const link of record?.files ?? []) {
    const book = resolveRecordFile(app, link, notePath);
    if (book && isBookExtension(book.extension)) void hub.markFinished(book, date).catch(() => false);
  }
}

/** How long the offer to mark a book finished stays, long enough to read on a phone. */
const OFFER_MS = 20_000;

/**
 * The end point was read. A finish-by goal just reached says so, if goal notices are on. With `offer`, the notice
 * offers **Mark as finished**, and stays a while, since it asks something. `date` is the day it was read, which the
 * notice can come after: it waits while the listening controls are locked, perhaps until morning.
 */
export function offerFinished(
  plugin: FinishPlugin,
  bookFile: TFile,
  { reached, offer, date }: { reached: boolean; offer: boolean; date: string }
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
        void markBookFinished(plugin, bookFile, plugin.history, date);
      });
    }),
    OFFER_MS
  );
}
