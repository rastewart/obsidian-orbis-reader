// The Reading history section of a book's `.orbis` view: the finish-by goal with where it stands, the dates the book
// was finished, the time on the book, a row per device, the last 30 days and the recent sessions, each with Remove.
//
// Read from every device's history file of the book, less the sessions removed, so it needs no rollup and no Library.
// The book isn't open, so words left come from the book's location cache and its latest position. See
// docs/design/reading-history.md, Where it shows and Removing a session.

import type { App, TFile } from 'obsidian';
import { confirmThen } from './ConfirmModal';
import { actionButton, actionRow } from './controls';
import {
  finishDateLabel,
  finishGoalPatch,
  finishRows,
  finishState,
  type HistoryOrbis,
  recentMinPerDay,
} from './finish-by';
import { formatDuration, shortDate } from './history-format';
import type { HistoryHub } from './history-hub';
import { row, section } from './history-panel';
import { openFinishBy } from './history-setup';
import { readBookHistories } from './history-store';
import { t } from './i18n';
import type { LocationsCache, TocEntry } from './progress';
import { locAtCfi, locStartsOf } from './reader/loc-lookup';
import { formatWordCount, trimmedMeanWpm, WPM_MIN_SAMPLES, wordsInFractionRange } from './reader/stats-math';
import { type HistoryFile, type HistorySession, localDate, sessionKey, shiftDate } from './reading-history';
import { flattenTocWithDisambiguation, type TocItemLike } from './toc-utils';

/** How many recent sessions are listed. */
const RECENT_SESSIONS = 20;
/** Listening this long after the last input is flagged, so a night of read-aloud is easy to find. */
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

/** Draw the section into `container`. */
export async function renderHistorySection(container: HTMLElement, host: HistorySectionHost): Promise<void> {
  const goal = await host.hub.loadGoal(host.bookFile.path);
  const files = await readBookHistories(host.app, host.bookFile.path);
  const removed = new Set(goal.historyRemoved ?? []);
  const sessions = sessionsOf(files, removed);
  const details = container.createEl('details', { cls: 'orbis-data-details' });
  const summary = details.createEl('summary', { cls: 'orbis-data-summary' });
  summary.createSpan({ text: t('history.view_title') });
  const body = details.createDiv({ cls: 'orbis-history-panel' });
  renderFinish(body, host, goal, sessions);
  renderFinished(body, host, goal);
  if (!sessions.length) {
    body.createEl('p', { cls: 'orbis-history-empty', text: t('history_section.nothing_yet') });
    return;
  }
  renderTotals(body, sessions);
  renderDevices(body, host, files, sessions);
  renderDays(body, sessions);
  renderSessions(body, host, sessions);
}

function renderFinish(el: HTMLElement, host: HistorySectionHost, goal: HistoryOrbis, sessions: Listed[]): void {
  section(el, t('history_section.finish_by'));
  const open = () => {
    const entries = flatToc(host.toc).map((e) => ({ href: e.href, label: e.displayLabel }));
    void openFinishBy(host.app, host.hub, host.bookFile, entries);
  };
  const buttons = actionRow(el, { placement: 'inline', wrap: true });
  if (!goal.finishBy) {
    buttons.before(el.createEl('p', { cls: 'orbis-history-empty', text: t('history_section.no_goal') }));
    actionButton(buttons, { label: t('history_section.set_date'), key: 'history:finish', onClick: open });
    return;
  }
  const rows = el.createDiv();
  buttons.before(rows);
  const today = localDate(Date.now());
  row(rows, t('history_section.date'), finishDateLabel(goal.finishBy, today));
  const end = goal.finishAt ? goal.finishAt.label || goal.finishAt.href : t('finish_by.end_of_book');
  row(rows, t('history_section.end_point'), end);
  const left = wordsLeft(host, goal);
  const state = finishState({
    goal,
    today,
    wordsLeft: left ?? 0,
    wpm: left === null ? 0 : trimmedMeanWpm(host.wpmSamples, WPM_MIN_SAMPLES),
    recentMin: recentMinPerDay(bookSecOn(sessions), today),
  });
  const samples = { n: host.wpmSamples.length, min: WPM_MIN_SAMPLES };
  if (state) for (const r of finishRows(state, left, samples, shortDate)) row(rows, r.label, r.value, r.note);
  actionButton(buttons, { label: t('history_section.change'), key: 'history:finish', onClick: open });
  actionButton(buttons, {
    label: t('action.clear'),
    key: 'history:finish-clear',
    onClick: () => void host.hub.saveGoal(host.bookFile, finishGoalPatch(null, null)),
  });
}

/** The dates the book was finished, the latest first, each with Remove, and **Mark as finished**. */
function renderFinished(el: HTMLElement, host: HistorySectionHost, goal: HistoryOrbis): void {
  section(el, t('history_section.finished'));
  const dates = [...(goal.finished ?? [])].reverse();
  if (!dates.length) el.createEl('p', { cls: 'orbis-history-empty', text: t('history_section.not_finished') });
  const list = el.createDiv({ cls: 'orbis-history-sessions' });
  for (const date of dates) {
    const item = list.createDiv({ cls: 'orbis-history-session' });
    item.createDiv({ cls: 'orbis-history-session-main' }).createSpan({
      cls: 'orbis-history-book-title',
      text: shortDate(date),
    });
    const btn = actionButton(item, {
      label: t('action.remove'),
      key: `history:unfinish:${date}`,
      onClick: () =>
        confirmThen(
          host.app,
          {
            title: t('history_section.remove_finished_title'),
            message: t('history_section.remove_finished_message'),
            confirmText: t('action.remove'),
          },
          () => void host.hub.unmarkFinished(host.bookFile, date)
        ),
    });
    btn.addClass('orbis-history-session-remove');
  }
  if (dates[0] === localDate(Date.now())) return;
  const buttons = actionRow(el, { placement: 'inline', wrap: true });
  actionButton(buttons, {
    label: t('history.mark_finished'),
    key: 'history:mark-finished',
    onClick: () => host.markFinished(),
  });
}

/** The book's seconds on each date, reading and listening together, from its sessions. */
function bookSecOn(sessions: readonly Listed[]): (date: string) => number {
  const secOn = new Map<string, number>();
  for (const s of sessions) secOn.set(s.date, (secOn.get(s.date) ?? 0) + s.session.readSec + s.session.listenSec);
  return (date) => secOn.get(date) ?? 0;
}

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
  row(el, t('history.reading'), formatDuration(read));
  if (listen > 0) row(el, t('history.listening'), formatDuration(listen));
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
    row(el, label, formatDuration(all), t('history_section.in_30_days', { time: formatDuration(recent) }));
  }
}

function renderDays(el: HTMLElement, sessions: Listed[]): void {
  const since = shiftDate(localDate(Date.now()), -29);
  const days = new Map<string, { read: number; listen: number }>();
  for (const { date, session } of sessions) {
    if (date < since) continue;
    const held = days.get(date) ?? { read: 0, listen: 0 };
    days.set(date, { read: held.read + session.readSec, listen: held.listen + session.listenSec });
  }
  if (!days.size) return;
  section(el, t('history.last_30_days'));
  for (const [date, d] of [...days].sort((a, b) => b[0].localeCompare(a[0]))) {
    const note = d.listen > 0 ? t('history_section.listening_note', { time: formatDuration(d.listen) }) : undefined;
    row(el, shortDate(date), formatDuration(d.read + d.listen), note);
  }
}

function renderSessions(el: HTMLElement, host: HistorySectionHost, sessions: Listed[]): void {
  section(el, t('history_section.sessions'));
  const list = el.createDiv({ cls: 'orbis-history-sessions' });
  for (const { date, session, file } of sessions.slice(0, RECENT_SESSIONS)) {
    const key = sessionKey(file.deviceId, session.start);
    const item = list.createDiv({ cls: 'orbis-history-session' });
    const main = item.createDiv({ cls: 'orbis-history-session-main' });
    const time = new Date(session.start).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
    main.createSpan({
      cls: 'orbis-history-book-title',
      text: t('history_section.session_when', { date: shortDate(date), time }),
    });
    const parts = [formatDuration(session.readSec + session.listenSec), file.deviceName || file.deviceId];
    if (session.locs.length) {
      const first = session.locs[0];
      const last = session.locs[session.locs.length - 1];
      parts.push(
        first === last
          ? t('history_section.loc_one', { n: String(first) })
          : t('history_section.loc_range', { from: String(first), to: String(last) })
      );
    }
    const n = session.chapters.length;
    if (n) parts.push(t(n === 1 ? 'history_section.one_chapter' : 'history_section.n_chapters', { n: String(n) }));
    main.createSpan({ cls: 'orbis-history-book-meta', text: parts.join(' · ') });
    const idle = session.end - session.lastInput;
    if (session.listenSec > 0 && session.lastInput > 0 && idle >= LONG_LISTEN_MS) {
      main.createSpan({
        cls: 'orbis-history-book-meta',
        text: t('history_section.long_listen', { time: formatDuration(idle / 1000) }),
      });
    }
    const btn = actionButton(item, {
      label: t('action.remove'),
      key: `history:remove:${key}`,
      onClick: () =>
        confirmThen(
          host.app,
          {
            title: t('history_section.remove_title'),
            message: t('history_section.remove_message'),
            confirmText: t('action.remove'),
          },
          () => void host.hub.removeSession(host.bookFile, key)
        ),
    });
    btn.addClass('orbis-history-session-remove');
  }
}
