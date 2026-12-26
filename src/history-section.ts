// A book's reading history in its `.orbis` view. At the top, beside the reading speed, two rows: **Finish by**, with
// the goal's date and where it stands, and **Finished**, with the dates the book was finished. They're the book's
// goal and status, so they sit where they're seen, not inside a fold named for the record. The **Chapters read**
// fold, under the reading activity and drawn like the contents, has each chapter read with the date it last counted.
// The **Reading sessions** fold under it has the record: the time on the book, a row per device, then every day the
// book was read, newest first, each a fold with its total that holds its sessions, each with Remove. A day's sessions
// add up to its total, give or take rounding, which a whole book's list never let anyone check. It opens with **Open
// reading history**, the way from one book's sessions to all your reading.
//
// Read from every device's history file of the book, less the sessions removed, so it needs no rollup and no Library.
// The book isn't open, so words left come from the book's location cache and its latest position. See
// docs/design/reading-streaks-and-goals.md, Where it shows and Removing a session.

import { type App, setIcon, type TFile } from 'obsidian';
import { confirmThen } from './ConfirmModal';
import { type ChapterCount, chapterCounts } from './chapters-read';
import { chapterChoices, chapterNames, chaptersRead } from './closed-chapters';
import { actionButton, actionRow } from './controls';
import { shownDeviceName } from './device-name';
import { openFinishBy } from './FinishByModal';
import { finishSummary, fullDateLabel, type HistoryOrbis } from './finish-by';
import { bookDaysFrom, type FinishSource, finishFrom, flatToc } from './finish-by-book';
import { formatDuration } from './history-format';
import type { HistoryHub } from './history-hub';
import { row, section } from './history-rows';
import { readBookHistories } from './history-store';
import { t } from './i18n';
import { MarkFinishedModal } from './MarkFinishedModal';
import type { LocationsCache, TocEntry } from './progress';
import { formatWordCount, WPM_MIN_SAMPLES } from './reader/stats-math';
import { type HistoryFile, type HistorySession, localDate, sessionKey, shiftDate } from './reading-history';
import { onActivate } from './ui-utils';

/** Listening this long after the last input is flagged, so a night of playback is easy to find. */
const LONG_LISTEN_MS = 30 * 60_000;

/** What the section needs from the `.orbis` view. */
interface HistorySectionHost {
  app: App;
  hub: HistoryHub;
  bookFile: TFile;
  toc: readonly TocEntry[];
  /** The book's pace samples, from its `.orbis`. */
  wpmSamples: readonly number[];
  /** The book's location cache, for the words left and the chapters. */
  locsCache: LocationsCache | null;
  /** The fewest words a chapter has, 0 for any. */
  chapterMinWords: number;
  /** The latest position on any device, as a CFI. */
  latestCfi: string | null;
  /** This device's id, to name its row. */
  deviceId: string;
  /** Mark the book finished on a date, with the Library too when it is on, or the chapters given as read. */
  markFinished(date: string, chapters: string[] | null): void;
  /** Open the book at a chapter, by its `href`, as the contents do. */
  openChapter(href: string): void;
  /** Open the reading history view, of all your reading. */
  openHistory(): void;
  /** Name the control to focus once a removal has redrawn the view, since the one that had focus is gone. */
  focusAfter: (key: string) => void;
}

/** One session, with its date and the device it was counted on. */
interface Listed {
  date: string;
  session: HistorySession;
  file: HistoryFile;
}

/** Every session in the files, less the removed ones, the newest first. */
function sessionsOf(files: readonly HistoryFile[], removed: ReadonlySet<string>): Listed[] {
  const out: Listed[] = [];
  for (const file of files) {
    for (const [date, day] of Object.entries(file.days)) {
      for (const session of day.sessions) {
        if (!removed.has(sessionKey(file.deviceId, session.start))) out.push({ date, session, file });
      }
    }
  }
  return out.sort((a, b) => b.session.start - a.session.start);
}

/** Where each part goes, both in the header: the two rows, and the folds under the reading activity. */
export interface HistoryPlaces {
  status: HTMLElement;
  activity: HTMLElement;
}

/** Draw the **Finish by** and **Finished** rows, the **Chapters read** fold and the **Reading sessions** fold. */
export async function renderHistorySection(into: HistoryPlaces, host: HistorySectionHost): Promise<void> {
  const { status, activity } = into;
  const goal = await host.hub.loadGoal(host.bookFile.path);
  const files = await readBookHistories(host.app, host.bookFile.path);
  const removed = new Set(goal.historyRemoved ?? []);
  const sessions = sessionsOf(files, removed);
  renderFinish(status, host, goal, bookDaysFrom(files, removed));
  const counts = chapterCounts(files, removed);
  renderFinished(status, host, goal, counts);
  renderChapters(activity, host, counts);
  const details = activity.createEl('details', { cls: 'orbis-data-details', attr: { 'data-orbis-fold': 'history' } });
  const summary = details.createEl('summary', { cls: 'orbis-data-summary' });
  summary.createSpan({ text: t('history_section.title') });
  // Every session, as the other folds count every entry.
  if (sessions.length) summary.createSpan({ text: String(sessions.length), cls: 'orbis-saved-badge' });
  const body = details.createDiv({ cls: 'orbis-history-panel' });
  if (sessions.length) {
    renderTotals(body, sessions);
    renderDevices(body, host, files, sessions);
    const names = chapterNames(host.toc);
    renderDays(body, host, sessions, { names, devices: files.length > 1 });
  } else body.createEl('p', { cls: 'orbis-history-empty', text: t('history_section.nothing_yet') });
  // Last, as it leaves this book for all of them. Shown with no sessions too: the view still has every other book.
  actionButton(actionRow(body, { placement: 'content' }), {
    label: t('history_section.open_view'),
    key: 'history:open-view',
    onClick: () => host.openHistory(),
  });
}

/** A row at the top of the reading data: its label, its value, with room for a note under it, and its buttons. */
function statusRow(el: HTMLElement, label: string): { value: HTMLElement; buttons: HTMLElement } {
  const r = el.createDiv({ cls: 'orbis-data-status-row' });
  r.createSpan({ cls: 'orbis-data-status-label', text: label });
  const value = r.createDiv({ cls: 'orbis-data-status-value' });
  return { value, buttons: actionRow(r, { placement: 'inline', wrap: true }) };
}

/**
 * The **Finish by** row: the goal's date and where it stands, with the end point and the words left under it, and
 * **Change**. With no goal, **Not set** and **Set a date**. The dialog both open has **Clear**.
 */
function renderFinish(
  el: HTMLElement,
  host: HistorySectionHost,
  goal: HistoryOrbis,
  days: Pick<FinishSource, 'secOn' | 'firstRead'>
): void {
  const { value, buttons } = statusRow(el, t('history_section.finish_by'));
  const open = () => {
    const entries = flatToc(host.toc).map((e) => ({ href: e.href, label: e.displayLabel }));
    void openFinishBy(host.app, host.hub, host.bookFile, entries);
  };
  const today = localDate(Date.now());
  const { state, wordsLeft: left } = finishFrom(goal, today, { ...host, ...days });
  if (!state) {
    value.createSpan({ text: t('history_section.not_set') });
    actionButton(buttons, { label: t('history_section.set_date'), key: 'history:finish', onClick: open });
    return;
  }
  const endLabel = goal.finishAt ? goal.finishAt.label || goal.finishAt.href : null;
  const samples = { n: host.wpmSamples.length, min: WPM_MIN_SAMPLES };
  const shown = finishSummary(state, { endLabel, wordsLeft: left, samples }, fullDateLabel);
  value.createSpan({ text: shown.value });
  if (shown.note) value.createEl('small', { text: shown.note });
  actionButton(buttons, { label: t('history_section.change'), key: 'history:finish', onClick: open });
}

/**
 * The **Finished** row: each date the book was finished, the latest first, each with a button that removes it after
 * asking, and **Mark as finished**, which opens the dialog for the book or its chapters. With none, **Not yet**.
 */
function renderFinished(
  el: HTMLElement,
  host: HistorySectionHost,
  goal: HistoryOrbis,
  counts: ReadonlyMap<string, readonly ChapterCount[]>
): void {
  const { value, buttons } = statusRow(el, t('history_section.finished'));
  const dates = [...(goal.finished ?? [])].reverse();
  if (!dates.length) value.createSpan({ text: t('history_section.not_yet') });
  else {
    const list = value.createDiv({ cls: 'orbis-data-finished-dates' });
    for (const date of dates) finishedDate(list, host, date, fullDateLabel(date));
  }
  actionButton(buttons, {
    label: t('history.mark_finished'),
    key: 'history:mark-finished',
    onClick: () =>
      new MarkFinishedModal(host.app, chapterChoices(host.toc), counts, (date, chapters) =>
        host.markFinished(date, chapters)
      ).open(),
  });
}

/**
 * The **Chapters read** fold, drawn as the contents and the folds after it are: how many of the book's chapters were
 * read, opening to each one's name and the date it last counted. One marked by hand has an × that takes the mark off
 * once the reader confirms. One that counted by itself has none, since it goes with its session. Selecting a chapter
 * opens the book there, unless it's no longer in the contents.
 */
function renderChapters(
  el: HTMLElement,
  host: HistorySectionHost,
  counts: ReadonlyMap<string, readonly ChapterCount[]>
): void {
  const { read, total } = chaptersRead(host.toc, host.locsCache, counts, host.chapterMinWords);
  const fold = el.createEl('details', { cls: 'orbis-data-details', attr: { 'data-orbis-fold': 'chapters-read' } });
  const summary = fold.createEl('summary', { cls: 'orbis-data-summary' });
  summary.dataset.orbisFocus = CHAPTERS_KEY;
  summary.createSpan({ text: t('history_section.chapters_read') });
  if (!read.length) {
    fold.createEl('p', { text: t('orbis_data_view.none_yet'), cls: 'orbis-saved-empty' });
    return;
  }
  const n = String(read.length);
  const shown = total === null ? n : t('history_section.n_of_total', { n, total: String(total) });
  summary.createSpan({ text: shown, cls: 'orbis-saved-badge' });
  const list = fold.createDiv({ cls: 'orbis-data-scroll orbis-list-box orbis-chapters-read' });
  read.forEach((chapter, i) => {
    const item = list.createDiv({ cls: 'orbis-saved-item orbis-data-item orbis-data-toc-row orbis-chapter-read' });
    const label = chapter.label ?? t('history_section.chapter_gone');
    const name = item.createSpan({ cls: 'orbis-data-toc-label orbis-chapter-read-name', text: label });
    if (chapter.label !== null) {
      // The name is the button, not the row, since the row can hold another one, ×. Its hit area covers the row.
      item.addClass('is-clickable');
      onActivate(name, () => host.openChapter(chapter.href));
      name.dataset.orbisFocus = `history:chapter:${chapter.href}`;
    }
    item.createSpan({ cls: 'orbis-history-book-meta', text: fullDateLabel(chapter.date) });
    const key = chapter.mark;
    if (!key) return;
    const remove = item.createEl('button', {
      cls: 'clickable-icon',
      attr: { type: 'button', 'aria-label': t('history_section.remove_date', { date: label }) },
    });
    setIcon(remove, 'x');
    remove.dataset.orbisFocus = `history:unmark:${key}`;
    const next = [...read.slice(i + 1), ...read.slice(0, i).reverse()].find((c) => c.mark);
    const after = next ? `history:unmark:${next.mark}` : CHAPTERS_KEY;
    remove.addEventListener('click', () => confirmRemove(host, key, true, after));
  });
}

/** The **Chapters read** fold's header, by which focus finds it after a redraw. */
const CHAPTERS_KEY = 'history:chapters';

/** Remove a session, or a chapter's mark, once the reader confirms. `after` is where focus goes once it's gone. */
function confirmRemove(host: HistorySectionHost, key: string, marked: boolean, after: string): void {
  confirmThen(
    host.app,
    {
      title: t(marked ? 'history_section.remove_mark_title' : 'history_section.remove_title'),
      message: t(marked ? 'history_section.remove_mark_message' : 'history_section.remove_message'),
      confirmText: t('action.remove'),
    },
    () => {
      host.focusAfter(after);
      void host.hub.removeSession(host.bookFile, key);
    }
  );
}

/** One date the book was finished, with an × that removes it once the reader confirms. */
function finishedDate(list: HTMLElement, host: HistorySectionHost, date: string, label: string): void {
  const item = list.createSpan({ cls: 'orbis-data-finished-date', text: label });
  const remove = item.createEl('button', {
    cls: 'clickable-icon',
    attr: { type: 'button', 'aria-label': t('history_section.remove_date', { date: label }) },
  });
  setIcon(remove, 'x');
  remove.dataset.orbisFocus = `history:unfinish:${date}`;
  remove.addEventListener('click', () =>
    confirmThen(
      host.app,
      {
        title: t('history_section.remove_finished_title'),
        message: t('history_section.remove_finished_message'),
        confirmText: t('action.remove'),
      },
      () => void host.hub.unmarkFinished(host.bookFile, date)
    )
  );
}

/**
 * A time as the section shows it: `4 min`, `1 h 20 min`, or **under 1 min** for less than a minute. Rounded down,
 * as everywhere, so nothing on screen claims more than was read. A session under a minute counts like any other.
 */
const timeOf = (sec: number): string => (sec < 60 ? t('history_section.under_minute') : formatDuration(sec));

function renderTotals(el: HTMLElement, sessions: Listed[]): void {
  let read = 0;
  let listen = 0;
  let words = 0;
  for (const { session } of sessions) {
    read += session.readSec;
    listen += session.listenSec;
    words += session.words;
  }
  section(el, t('history_section.total'));
  row(el, t('history.reading'), timeOf(read));
  if (listen > 0) row(el, t('history.listening'), timeOf(listen));
  row(el, t('history_section.words_read'), formatWordCount(words));
}

function renderDevices(el: HTMLElement, host: HistorySectionHost, files: HistoryFile[], sessions: Listed[]): void {
  if (files.length < 2) return;
  const since = shiftDate(localDate(Date.now()), -29);
  section(el, t('history_section.devices'));
  for (const file of files) {
    const own = sessions.filter((s) => s.file === file);
    const all = own.reduce((n, s) => n + s.session.readSec + s.session.listenSec, 0);
    const recent = own.filter((s) => s.date >= since).reduce((n, s) => n + s.session.readSec + s.session.listenSec, 0);
    const name = shownDeviceName(file.deviceName, file.deviceId, host.deviceId);
    const named = file.deviceId === host.deviceId && file.deviceName;
    const label = named ? t('history_section.this_device', { name }) : name;
    // Said only when it isn't the total again, as it is for a book begun this month.
    const same = timeOf(recent) === timeOf(all);
    row(el, label, timeOf(all), same ? undefined : t('history_section.in_30_days', { time: timeOf(recent) }));
  }
}

/** The sessions of each day, newest day first, each day's newest first, as `sessions` already is. */
function byDay(sessions: readonly Listed[]): Array<[string, Listed[]]> {
  const days = new Map<string, Listed[]>();
  for (const s of sessions) days.set(s.date, [...(days.get(s.date) ?? []), s]);
  return [...days].sort((a, b) => b[0].localeCompare(a[0]));
}

/** How long a session listened on after the last input, in seconds, when that's long enough to flag, or 0. */
function longListen(session: HistorySession): number {
  const idle = session.end - session.lastInput;
  return session.listenSec > 0 && session.lastInput > 0 && idle >= LONG_LISTEN_MS ? idle / 1000 : 0;
}

/** A session's ×, by which focus finds the row after a redraw. */
const removeKey = ({ session, file }: Listed) => `history:remove:${sessionKey(file.deviceId, session.start)}`;

/** A day's fold header, by which focus finds it after a redraw. */
const dayKey = (date: string) => `history-day:${date}`;

/**
 * Every day the book was read, newest first, in a scrolling box, each a closed fold with its total that holds its
 * sessions. All of them, not the last 30 days, so any session can be removed. Each day is named for the view's
 * redraw, which opens it again after a Remove inside it.
 */
function renderDays(el: HTMLElement, host: HistorySectionHost, sessions: Listed[], show: SessionShow): void {
  section(el, t('history_section.by_day'));
  const list = el.createDiv({ cls: 'orbis-data-scroll orbis-list-box' });
  const days = byDay(sessions);
  days.forEach(([date, own], i) => {
    // Where focus goes when the day's last session is removed and the day goes with it.
    const neighbor = days[i + 1] ?? days[i - 1];
    const after = neighbor ? dayKey(neighbor[0]) : 'history:open-view';
    renderDay(list, host, date, own, { after, show });
  });
}

/**
 * One day: its date, its total, the chapters finished and the listening, and the no-input flag when a session has
 * it, so the day to open is plain. Inside, its sessions.
 */
function renderDay(
  list: HTMLElement,
  host: HistorySectionHost,
  date: string,
  own: Listed[],
  at: { after: string; show: SessionShow }
): void {
  const fold = list.createEl('details', { cls: 'orbis-session-day', attr: { 'data-orbis-fold': dayKey(date) } });
  const summary = fold.createEl('summary', { cls: 'orbis-session-day-summary' });
  summary.dataset.orbisFocus = dayKey(date);
  const main = summary.createSpan({ cls: 'orbis-history-session-main' });
  main.createSpan({ cls: 'orbis-history-book-title', text: fullDateLabel(date) });
  let read = 0;
  let listen = 0;
  let chapters = 0;
  let idle = 0;
  for (const { session } of own) {
    read += session.readSec;
    listen += session.listenSec;
    chapters += session.chapters.length;
    idle = Math.max(idle, longListen(session));
  }
  // A day with only a chapter marked as read has no time to show.
  const parts = own.every((s) => s.session.marked) ? [] : [timeOf(read + listen)];
  if (chapters) parts.push(chapterCount(chapters));
  if (listen > 0) parts.push(t('history_section.listening_note', { time: timeOf(listen) }));
  main.createSpan({ cls: 'orbis-history-book-meta', text: parts.join(' · ') });
  if (idle)
    main.createSpan({ cls: 'orbis-history-book-meta', text: t('history_section.long_listen', { time: timeOf(idle) }) });
  const items = fold.createDiv({ cls: 'orbis-history-sessions' });
  own.forEach((s, i) => {
    const neighbor = own[i + 1] ?? own[i - 1];
    renderSession(items, host, s, neighbor ? removeKey(neighbor) : at.after, at.show);
  });
}

const chapterCount = (n: number) =>
  t(n === 1 ? 'history_section.one_chapter' : 'history_section.n_chapters', { n: String(n) });

/** What a session's line can say: the names of the book's chapters, and whether to name the device. */
interface SessionShow {
  names: ReadonlyMap<string, string>;
  devices: boolean;
}

/** The chapters a session finished, by name, or how many where any isn't in the contents. For a mark, its chapter. */
function chaptersOf(session: HistorySession, names: SessionShow['names']): string {
  const found = session.chapters.map((href) => names.get(href) ?? '');
  const known = found.every(Boolean);
  if (session.marked) return known ? found.join(', ') : t('history_section.chapter_gone');
  if (!known) return chapterCount(found.length);
  const chapters = found.join(', ');
  return t(found.length === 1 ? 'history_section.chapter_named' : 'history_section.chapters_named', { chapters });
}

/** The small details of a session, always in this order: the listening, the locations and the device, if it's shown. */
function detailsOf({ session, file }: Listed, host: HistorySectionHost, devices: boolean): string[] {
  const parts: string[] = [];
  if (session.listenSec > 0) parts.push(t('history_section.listening_note', { time: timeOf(session.listenSec) }));
  const first = session.locs[0];
  const last = session.locs[session.locs.length - 1];
  if (first !== undefined && last !== undefined) {
    parts.push(
      first === last
        ? t('history_section.loc_one', { n: String(first) })
        : t('history_section.loc_range', { from: String(first), to: String(last) })
    );
  }
  if (devices) parts.push(shownDeviceName(file.deviceName, file.deviceId, host.deviceId));
  return parts;
}

/**
 * One session, a line for each kind of detail: when it started and its length, the chapters, then `detailsOf`, then the
 * no-input flag. **×** beside the first line asks first. A mark says **Marked as read** for its length, and one made
 * for another day than it was made on shows no time, since that would read as the time it was read. `after` is where
 * focus goes once it's gone: the next session, or the day's neighbor.
 */
function renderSession(
  list: HTMLElement,
  host: HistorySectionHost,
  listed: Listed,
  after: string,
  show: SessionShow
): void {
  const { session, file } = listed;
  const key = sessionKey(file.deviceId, session.start);
  const marked = session.marked === true;
  const item = list.createDiv({ cls: 'orbis-history-session' });
  const main = item.createDiv({ cls: 'orbis-history-session-main' });
  const line = (text: string) => main.createSpan({ cls: 'orbis-history-book-meta orbis-history-session-meta', text });
  const head = [marked ? t('history_section.marked_read') : timeOf(session.readSec + session.listenSec)];
  if (localDate(session.start) === listed.date) {
    head.unshift(new Date(session.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' }));
  }
  const title = head.join(' · ');
  main.createSpan({ cls: 'orbis-history-book-title', text: title });
  const chapters = session.chapters.length ? chaptersOf(session, show.names) : '';
  if (chapters) line(chapters);
  const details = detailsOf(listed, host, show.devices);
  if (details.length) line(details.join(' · '));
  const idle = longListen(session);
  if (idle) line(t('history_section.long_listen', { time: timeOf(idle) }));
  const remove = item.createEl('button', {
    cls: 'clickable-icon orbis-history-session-remove',
    attr: { type: 'button', 'aria-label': t('history_section.remove_date', { date: marked ? chapters : title }) },
  });
  setIcon(remove, 'x');
  remove.dataset.orbisFocus = removeKey(listed);
  remove.addEventListener('click', () => confirmRemove(host, key, marked, after));
}
