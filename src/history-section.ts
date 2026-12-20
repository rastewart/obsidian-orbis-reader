// A book's reading history in its `.orbis` view. At the top, beside the reading speed, two rows: **Finish by**, with
// the goal's date and where it stands, and **Finished**, with the dates the book was finished. They're the book's goal
// and status, so they sit where they're seen, not inside a fold named for the record. The **Reading sessions** fold
// below has the record: the time on the book, a row per device, then every day the book was read, newest first, each
// a fold with its total that holds its sessions, each with Remove. A day's sessions add up to its total, give or take
// rounding, which a whole book's list never let anyone check. It opens with **Open reading history**, the way from one
// book's sessions to all your reading.
//
// Read from every device's history file of the book, less the sessions removed, so it needs no rollup and no Library.
// The book isn't open, so words left come from the book's location cache and its latest position. See
// docs/design/reading-history.md, Where it shows and Removing a session.

import { type App, setIcon, type TFile } from 'obsidian';
import { confirmThen } from './ConfirmModal';
import { actionButton, actionRow } from './controls';
import { openFinishBy } from './FinishByModal';
import { finishDateLabel, finishState, finishSummary, type HistoryOrbis, recentMinPerDay } from './finish-by';
import { formatDuration } from './history-format';
import type { HistoryHub } from './history-hub';
import { row, section } from './history-rows';
import { readBookHistories } from './history-store';
import { t } from './i18n';
import type { LocationsCache, TocEntry } from './progress';
import { locAtCfi, locStartsOf } from './reader/loc-lookup';
import { formatWordCount, trimmedMeanWpm, WPM_MIN_SAMPLES, wordsInFractionRange } from './reader/stats-math';
import { type HistoryFile, type HistorySession, localDate, sessionKey, shiftDate } from './reading-history';
import { flattenTocWithDisambiguation, type TocItemLike } from './toc-utils';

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
  /** The book's location cache, for the words left. */
  locsCache: LocationsCache | null;
  /** The latest position on any device, as a CFI. */
  latestCfi: string | null;
  /** This device's id, to name its row. */
  deviceId: string;
  /** Mark the book finished today, with the Library too when it is on. */
  markFinished(): void;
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

/** The contents as the flattening reads them: an entry with no href matches nothing. */
function tocItems(toc: readonly TocEntry[]): TocItemLike[] {
  return toc.map((e) => ({ label: e.label, href: e.href ?? '', subitems: e.subitems ? tocItems(e.subitems) : null }));
}

/** The contents in reading order, for the end point and its end. */
const flatToc = (toc: readonly TocEntry[]) => flattenTocWithDisambiguation(tocItems(toc));

/**
 * Words from the latest position to the end point, from the location cache: the position as a share of the
 * locations, the end where the next contents entry starts. Null without a cache or a position.
 */
function wordsLeft(host: HistorySectionHost, goal: HistoryOrbis): number | null {
  const cache = host.locsCache;
  if (!cache?.sectionWordCounts?.length || !cache.totalLocs || !host.latestCfi) return null;
  const loc = locAtCfi(locStartsOf(cache.locNavCache), host.latestCfi);
  if (loc === null) return null;
  const from = Math.max(0, (loc - 1) / cache.totalLocs);
  let to = 1;
  const flat = flatToc(host.toc);
  const at = goal.finishAt ? flat.findIndex((e) => e.href === goal.finishAt?.href) : -1;
  const next = at >= 0 ? flat[at + 1]?.href : undefined;
  if (next && cache.tocStartFractions?.[next] !== undefined) to = cache.tocStartFractions[next];
  const chars = cache.sectionCharCounts ?? [];
  return wordsInFractionRange(from, to, {
    sectionSizes: [],
    totalBookSize: 0,
    sectionWordCounts: cache.sectionWordCounts,
    sectionCharCounts: chars,
    totalBookChars: chars.reduce((n, c) => n + c, 0),
  });
}

/**
 * Draw the **Finish by** and **Finished** rows into `status`, at the top of the reading data, and the **Reading
 * sessions** fold into `container`.
 */
export async function renderHistorySection(
  status: HTMLElement,
  container: HTMLElement,
  host: HistorySectionHost
): Promise<void> {
  const goal = await host.hub.loadGoal(host.bookFile.path);
  const files = await readBookHistories(host.app, host.bookFile.path);
  const removed = new Set(goal.historyRemoved ?? []);
  const sessions = sessionsOf(files, removed);
  renderFinish(status, host, goal, sessions);
  renderFinished(status, host, goal);
  const details = container.createEl('details', { cls: 'orbis-data-details', attr: { 'data-orbis-fold': 'history' } });
  const summary = details.createEl('summary', { cls: 'orbis-data-summary' });
  summary.createSpan({ text: t('history_section.title') });
  // Every session, as the other folds count every entry.
  if (sessions.length) summary.createSpan({ text: String(sessions.length), cls: 'orbis-saved-badge' });
  const body = details.createDiv({ cls: 'orbis-history-panel' });
  // Shown with no sessions too: the view still has every other book.
  actionButton(actionRow(body, { placement: 'inline' }), {
    label: t('history_section.open_view'),
    key: 'history:open-view',
    onClick: () => host.openHistory(),
  });
  if (!sessions.length) {
    body.createEl('p', { cls: 'orbis-history-empty', text: t('history_section.nothing_yet') });
    return;
  }
  renderTotals(body, sessions);
  renderDevices(body, host, files, sessions);
  renderDays(body, host, sessions);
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
function renderFinish(el: HTMLElement, host: HistorySectionHost, goal: HistoryOrbis, sessions: Listed[]): void {
  const { value, buttons } = statusRow(el, t('history_section.finish_by'));
  const open = () => {
    const entries = flatToc(host.toc).map((e) => ({ href: e.href, label: e.displayLabel }));
    void openFinishBy(host.app, host.hub, host.bookFile, entries);
  };
  const today = localDate(Date.now());
  const left = goal.finishBy ? wordsLeft(host, goal) : null;
  const state = finishState({
    goal,
    today,
    wordsLeft: left ?? 0,
    wpm: left === null ? 0 : trimmedMeanWpm(host.wpmSamples, WPM_MIN_SAMPLES),
    recentMin: recentMinPerDay(bookSecOn(sessions), today),
  });
  if (!state) {
    value.createSpan({ text: t('history_section.not_set') });
    actionButton(buttons, { label: t('history_section.set_date'), key: 'history:finish', onClick: open });
    return;
  }
  const endLabel = goal.finishAt ? goal.finishAt.label || goal.finishAt.href : null;
  const samples = { n: host.wpmSamples.length, min: WPM_MIN_SAMPLES };
  const shown = finishSummary(state, { endLabel, wordsLeft: left, samples }, (d) => finishDateLabel(d, today));
  value.createSpan({ text: shown.value });
  if (shown.note) value.createEl('small', { text: shown.note });
  actionButton(buttons, { label: t('history_section.change'), key: 'history:finish', onClick: open });
}

/**
 * The **Finished** row: each date the book was finished, the latest first, each with a button that removes it after
 * asking, and **Mark as finished** unless today is marked already. With none, **Not yet**.
 */
function renderFinished(el: HTMLElement, host: HistorySectionHost, goal: HistoryOrbis): void {
  const { value, buttons } = statusRow(el, t('history_section.finished'));
  const today = localDate(Date.now());
  const dates = [...(goal.finished ?? [])].reverse();
  if (!dates.length) value.createSpan({ text: t('history_section.not_yet') });
  else {
    const list = value.createDiv({ cls: 'orbis-data-finished-dates' });
    for (const date of dates) finishedDate(list, host, date, finishDateLabel(date, today));
  }
  if (dates[0] === today) buttons.remove();
  else {
    actionButton(buttons, {
      label: t('history.mark_finished'),
      key: 'history:mark-finished',
      onClick: () => host.markFinished(),
    });
  }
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

/** The book's seconds on each date, reading and listening together, from its sessions. */
function bookSecOn(sessions: readonly Listed[]): (date: string) => number {
  const secOn = new Map<string, number>();
  for (const s of sessions) secOn.set(s.date, (secOn.get(s.date) ?? 0) + s.session.readSec + s.session.listenSec);
  return (date) => secOn.get(date) ?? 0;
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
  let chapters = 0;
  for (const { session } of sessions) {
    read += session.readSec;
    listen += session.listenSec;
    words += session.words;
    chapters += session.chapters.length;
  }
  section(el, t('history_section.total'));
  row(el, t('history.reading'), timeOf(read));
  if (listen > 0) row(el, t('history.listening'), timeOf(listen));
  row(el, t('history_section.words_read'), formatWordCount(words));
  if (chapters > 0) row(el, t('history_section.chapters_read'), String(chapters));
}

function renderDevices(el: HTMLElement, host: HistorySectionHost, files: HistoryFile[], sessions: Listed[]): void {
  if (files.length < 2) return;
  const since = shiftDate(localDate(Date.now()), -29);
  section(el, t('history_section.devices'));
  for (const file of files) {
    const own = sessions.filter((s) => s.file === file);
    const all = own.reduce((n, s) => n + s.session.readSec + s.session.listenSec, 0);
    const recent = own.filter((s) => s.date >= since).reduce((n, s) => n + s.session.readSec + s.session.listenSec, 0);
    const name = file.deviceName || file.deviceId;
    const label = file.deviceId === host.deviceId ? t('history_section.this_device', { name }) : name;
    row(el, label, timeOf(all), t('history_section.in_30_days', { time: timeOf(recent) }));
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

/** A session's Remove, by which focus finds the row after a redraw. */
const removeKey = ({ session, file }: Listed) => `history:remove:${sessionKey(file.deviceId, session.start)}`;

/** A day's fold header, by which focus finds it after a redraw. */
const dayKey = (date: string) => `history-day:${date}`;

/**
 * Every day the book was read, newest first, in a scrolling box, each a closed fold with its total that holds its
 * sessions. All of them, not the last 30 days, so any session can be removed. Each day is named for the view's
 * redraw, which opens it again after a Remove inside it.
 */
function renderDays(el: HTMLElement, host: HistorySectionHost, sessions: Listed[]): void {
  section(el, t('history_section.by_day'));
  const list = el.createDiv({ cls: 'orbis-data-scroll orbis-list-box' });
  const today = localDate(Date.now());
  const days = byDay(sessions);
  days.forEach(([date, own], i) => {
    // Where focus goes when the day's last session is removed and the day goes with it.
    const neighbor = days[i + 1] ?? days[i - 1];
    const after = neighbor ? dayKey(neighbor[0]) : 'history:open-view';
    renderDay(list, host, date, own, { today, after });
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
  at: { today: string; after: string }
): void {
  const fold = list.createEl('details', { cls: 'orbis-session-day', attr: { 'data-orbis-fold': dayKey(date) } });
  const summary = fold.createEl('summary', { cls: 'orbis-session-day-summary' });
  summary.dataset.orbisFocus = dayKey(date);
  const main = summary.createSpan({ cls: 'orbis-history-session-main' });
  main.createSpan({ cls: 'orbis-history-book-title', text: finishDateLabel(date, at.today) });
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
  const parts = [timeOf(read + listen)];
  if (chapters) parts.push(chapterCount(chapters));
  if (listen > 0) parts.push(t('history_section.listening_note', { time: timeOf(listen) }));
  main.createSpan({ cls: 'orbis-history-book-meta', text: parts.join(' · ') });
  if (idle)
    main.createSpan({ cls: 'orbis-history-book-meta', text: t('history_section.long_listen', { time: timeOf(idle) }) });
  const items = fold.createDiv({ cls: 'orbis-history-sessions' });
  own.forEach((s, i) => {
    const neighbor = own[i + 1] ?? own[i - 1];
    renderSession(items, host, s, neighbor ? removeKey(neighbor) : at.after);
  });
}

const chapterCount = (n: number) =>
  t(n === 1 ? 'history_section.one_chapter' : 'history_section.n_chapters', { n: String(n) });

/**
 * One session: when it started, its length, the device, the locations and the chapters, the no-input flag, and
 * **Remove**, which asks first. `after` is where focus goes once it's gone: the next session, or the day's neighbor.
 */
function renderSession(list: HTMLElement, host: HistorySectionHost, listed: Listed, after: string): void {
  const { session, file } = listed;
  const key = sessionKey(file.deviceId, session.start);
  const item = list.createDiv({ cls: 'orbis-history-session' });
  const main = item.createDiv({ cls: 'orbis-history-session-main' });
  const time = new Date(session.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  main.createSpan({ cls: 'orbis-history-book-title', text: time });
  const parts = [timeOf(session.readSec + session.listenSec), file.deviceName || file.deviceId];
  if (session.locs.length) {
    const first = session.locs[0];
    const last = session.locs[session.locs.length - 1];
    parts.push(
      first === last
        ? t('history_section.loc_one', { n: String(first) })
        : t('history_section.loc_range', { from: String(first), to: String(last) })
    );
  }
  if (session.chapters.length) parts.push(chapterCount(session.chapters.length));
  main.createSpan({ cls: 'orbis-history-book-meta', text: parts.join(' · ') });
  const idle = longListen(session);
  if (idle)
    main.createSpan({ cls: 'orbis-history-book-meta', text: t('history_section.long_listen', { time: timeOf(idle) }) });
  const btn = actionButton(item, {
    label: t('action.remove'),
    key: removeKey(listed),
    onClick: () =>
      confirmThen(
        host.app,
        {
          title: t('history_section.remove_title'),
          message: t('history_section.remove_message'),
          confirmText: t('action.remove'),
        },
        () => {
          host.focusAfter(after);
          void host.hub.removeSession(host.bookFile, key);
        }
      ),
  });
  btn.addClass('orbis-history-session-remove');
}
