// What surrounds a batch of downloads: one at a time across the plugin, and one line for a batch that ended out of sight.
//
// See docs/design/book-sources.md.

import { nameList, t } from '../i18n';
import type { BookSource } from '../settings';
import {
  type DownloadBatch,
  type DownloadDeps,
  type DownloadOutcome,
  type DownloadRequest,
  downloadBooks,
} from './download';

/** The batch running now, or the last one. Never rejects: a failure is for the page that started it to report. */
let last: Promise<unknown> = Promise.resolve();

/**
 * Run a batch once any earlier one has ended.
 *
 * **Downloads run one at a time across the plugin, not only within a tab.** A tab closed in mid-batch finishes the book in
 * hand, and a new tab could otherwise start a second download beside it.
 */
export function afterLastBatch<T>(run: () => Promise<T>): Promise<T> {
  const mine = last.then(run);
  last = mine.catch(() => undefined);
  return mine;
}

/** The books of a batch that come from one feed. */
export interface DownloadGroup {
  source: BookSource;
  books: DownloadRequest[];
}

/** Download books from several feeds as one batch, a feed at a time: one progress line, one **Stop** and one report. */
export async function downloadGroups(deps: DownloadDeps, groups: readonly DownloadGroup[]): Promise<DownloadBatch> {
  const total = groups.reduce((sum, { books }) => sum + books.length, 0);
  const all: DownloadBatch = { outcomes: [], notTried: 0 };
  let before = 0;
  for (const { source, books } of groups) {
    const start = before;
    const onProgress = (title: string, done: number): void => deps.onProgress?.(title, start + done, total);
    const { outcomes, notTried } = await downloadBooks({ ...deps, onProgress }, source, books);
    all.outcomes.push(...outcomes);
    all.notTried += notTried;
    before += books.length;
  }
  return all;
}

/**
 * What a batch came to, in one line, for a reader who isn't looking at its report: *Downloads finished. 3 saved, 1 not
 * downloaded.* A book already in the vault has a count of its own, since nothing went wrong and nothing was saved.
 */
export function batchNotice(outcomes: readonly DownloadOutcome[], notTried: number): string {
  const count = (kind: DownloadOutcome['kind']): number => outcomes.filter((o) => o.kind === kind).length;
  const missed = count('failed') + notTried;
  const parts = [t('sources.notice_saved', { count: String(count('saved')) })];
  if (count('skipped')) parts.push(t('sources.notice_skipped', { count: String(count('skipped')) }));
  if (missed) parts.push(t('sources.notice_missed', { count: String(missed) }));
  return t(notTried ? 'sources.notice_stopped' : 'sources.notice_finished', { counts: parts.join(', ') });
}

/** The books in the download history that something failed for: *Something went wrong with “A” and “B”. Try again.* */
export function failedNotice(titles: readonly string[]): string {
  return t('sources.history_failed', { titles: nameList(titles.map((title) => `“${title}”`)) });
}
