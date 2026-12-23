// Reading lists in the vault: each title collection with a reading goal, counted over the title notes, the line the
// panel and the collection's widget show for one, and the notice when marking a book read meets one. Needs both
// reading history and the Library. See docs/design/reading-streaks-and-goals.md, Reading lists.

import { type App, Notice, TFile } from 'obsidian';
import { readDeviceValue, writeDeviceValue } from './device-store';
import { dateWithYear, GOAL_NOTICE_MS, shortDate } from './history-format';
import { t } from './i18n';
import { candidatesOfSpecies } from './library/candidates';
import { parseRecord } from './library/record';
import { localDate } from './reading-history';
import {
  hasReadingGoal,
  type ListMember,
  listCrossed,
  listState,
  listSum,
  type ReadingListSum,
  readingListsOf,
} from './reading-lists';
import type { LibraryCollection } from './settings';

/** What reading lists need from the settings. */
interface ListSettings {
  historyEnabled?: boolean;
  historyGoalNotices?: boolean;
  libraryEnabled?: boolean;
  libraryCollections: LibraryCollection[];
}

/**
 * Each reading list, counted, or none while either switch is off. The vault's title notes are read only when a
 * collection has a goal, so a reader with no reading lists pays nothing.
 */
export function readingListSums(
  app: App,
  settings: ListSettings,
  override?: { path: string; member: ListMember }
): ReadingListSum[] {
  if (settings.historyEnabled !== true || settings.libraryEnabled !== true) return [];
  const lists = settings.libraryCollections.filter((c) => c.readingGoal);
  if (!lists.length) return [];
  return readingListsOf(lists, candidatesOfSpecies(app, 'title'), override);
}

/** A date as `Jun 30`, with its year when it isn't this year's. */
const listDate = (date: string, today: string): string =>
  date.slice(0, 4) === today.slice(0, 4) ? shortDate(date) : dateWithYear(date);

/** A list's line, e.g. `3 of 5 read · 2 left by Jun 30`, and whether it's met, for the ✓ beside it. */
export function listLine(sum: ReadingListSum, today: string): { text: string; met: boolean } {
  const state = listState(sum, today);
  const n = { read: String(sum.read), total: String(sum.total), date: listDate(sum.goal.by, today) };
  if (state === 'met') return { text: t('history.list_met', n), met: true };
  if (state === 'passed') return { text: t('history.list_passed', n), met: false };
  if (sum.total === 0) return { text: t('history.list_empty', n), met: false };
  return { text: t('history.list_open', { ...n, left: String(sum.total - sum.read) }), met: false };
}

/** The line under the heading of a widget showing a collection's titles, or undefined when it has no reading goal. */
export function widgetListLine(
  collection: LibraryCollection | null,
  records: readonly ListMember[]
): string | undefined {
  if (!collection || !hasReadingGoal(collection)) return undefined;
  const line = listLine(listSum(collection, records), localDate(Date.now()));
  return line.met ? `${line.text} · ${t('history.goal_met')}` : line.text;
}

/** This device's storage key for the goal of a list it has shown the notice for. */
const noticedKey = (id: string): string => `orbis-history-noticed.list.${id}`;

/**
 * A title note was marked read here, on `date`. Each reading list that marking met, on or before its date, shows a
 * notice once, unless goal notices are off. The note is counted read and unread by hand, since the metadata cache may
 * not have the new status or date yet.
 */
export function listsMarkedRead(
  app: App,
  settings: ListSettings,
  notePath: string,
  date: string,
  now = Date.now()
): void {
  const note = app.vault.getAbstractFileByPath(notePath);
  if (!(note instanceof TFile)) return;
  const today = localDate(now);
  const dateRead = parseRecord(notePath, app.metadataCache.getFileCache(note)?.frontmatter)?.dateRead || date;
  const before = readingListSums(app, settings, { path: notePath, member: { status: null, dateRead: '' } });
  const after = readingListSums(app, settings, { path: notePath, member: { status: 'read', dateRead } });
  for (const sum of after) {
    const was = before.find((b) => b.id === sum.id);
    if (!listCrossed(was, sum, today)) continue;
    const goal = `${sum.goal.from}/${sum.goal.by}`;
    if (readDeviceValue(noticedKey(sum.id)) === goal) continue;
    writeDeviceValue(noticedKey(sum.id), goal);
    if (settings.historyGoalNotices === false) continue;
    new Notice(t('history.list_met_notice', { name: sum.name, n: String(sum.read) }), GOAL_NOTICE_MS);
  }
}
