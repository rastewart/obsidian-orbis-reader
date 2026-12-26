// The reading history panel: today, the daily and weekly streaks, each goal set with its progress, streak and hit
// rate, each book's finish-by date and where it stands, the last 30 days, the books read recently, the books finished
// this year, reading lists, personal bests and a year in review. Tracking first, then the streaks that report on it,
// then the goals set on it.
//
// Drawn by the reading history view, and by the Library's widget with the parts chosen for it, from `HistoryHub`.
// Needs no Library. See docs/design/reading-streaks-and-goals.md, Where it shows.

import { actionButton, actionRow } from './controls';
import { type FinishState, finishDateLabel, onTrack } from './finish-by';
import { finishedInYear } from './finished-books';
import { formatDuration, goalProgress, shortDate, todayRows } from './history-format';
import type { HistoryHub } from './history-hub';
import { listLine } from './history-lists';
import { type HistoryPart, PARTS_BEFORE_READING, partsShown } from './history-parts';
import {
  dailyStreak,
  goalShape,
  goalStreak,
  goalsSetOn,
  hitRate,
  isRestDay,
  periodTotal,
  weeklyStreak,
} from './history-periods';
import { periodCount, row, section } from './history-rows';
import { renderBests, renderYear, type YearChoice } from './history-year';
import { t } from './i18n';
import {
  type BookSum,
  type DaySum,
  entryOn,
  type GoalEntry,
  type GoalPath,
  localDate,
  shiftDate,
} from './reading-history';
import type { ReadingListSum } from './reading-lists';
import { claimFocusSoon } from './ui-utils';

/** How many days the chart shows. */
const CHART_DAYS = 30;
/** How many books **Recently read** lists. */
const RECENT_BOOKS = 10;

/** What the panel needs besides the totals. */
interface PanelHost {
  hub: HistoryHub;
  goals: readonly GoalEntry[];
  /** The parts to draw. Absent draws them all. */
  parts?: readonly HistoryPart[];
  /** Open a book from one of the lists. */
  openBook(path: string): void;
  /** The reading lists, with the Library on. */
  lists?(): ReadingListSum[];
  /** Open the finish-by dialog for a book in the Finish by section. */
  changeFinishBy?: (path: string) => void;
  /** Open the Mark rest days dialog. */
  markRestDays?: () => void;
  /** Open a month of the year calendar in its dialog. `closed` is called when it closes. */
  openMonth(month: string, closed: () => void): void;
}

/**
 * A key for what the panel would show now, so a repaint that would change nothing is skipped. Today moves by the
 * minute, not the second.
 */
function panelKey(host: PanelHost, year: string, now = Date.now()): string {
  const today = host.hub.today(now);
  const days = host.hub.days(now);
  const books = host.hub.books();
  const recent = recentBooks(books);
  const date = localDate(now);
  return JSON.stringify([
    localDate(now),
    year,
    Math.floor(today.sec / 60),
    host.hub.firstDay(),
    host.goals,
    [...host.hub.restDays()],
    [...days].map(([d, s]) => [
      d,
      Math.floor(s.readSec / 60),
      Math.floor(s.listenSec / 60),
      s.words ?? 0,
      s.chapters ?? 0,
      s.books ?? 0,
    ]),
    recent.map((b) => [b.path, b.title, Math.floor((b.readSec + b.listenSec) / 60), b.lastRead]),
    finishBooks(books, date).map((b) => [b.path, b.title, finishLine(b, host.hub.finish.of(b, date), date)]),
    finishedInYear(books, date.slice(0, 4)),
    host.lists?.() ?? [],
  ]);
}

/** The books read recently, the latest first. A book only marked finished, or with only chapters marked, isn't one. */
const recentBooks = (books: BookSum[]): BookSum[] => books.filter((b) => b.lastRead).slice(0, RECENT_BOOKS);

/**
 * A panel that draws itself again when what it shows has changed, for the reading history view and the Library's
 * widget. Returns the way to redraw it: `force` draws it whatever the key says. The keyboard stays on the book it was
 * on, since the buttons are drawn new each time.
 */
export function livePanel(el: HTMLElement, host: PanelHost): (force?: boolean) => void {
  let shown = '';
  const choice: YearChoice = { year: '', choose: (year) => ((choice.year = year), redraw(true)) };
  const redraw = (force = false) => {
    const key = panelKey(host, choice.year);
    if (!force && key === shown) return;
    shown = key;
    const active = el.ownerDocument.activeElement;
    const focusKey = active?.instanceOf(HTMLElement) && el.contains(active) ? active.dataset.orbisFocus : undefined;
    renderHistoryPanel(el, host, choice);
    if (focusKey) el.querySelector<HTMLElement>(`[data-orbis-focus="${CSS.escape(focusKey)}"]`)?.focus();
  };
  return redraw;
}

/**
 * Draw the panel into `el`, which it empties first. A part with nothing to show is left out. When that leaves none of
 * the parts chosen, a line says so, since a widget's heading over nothing would look broken.
 */
function renderHistoryPanel(el: HTMLElement, host: PanelHost, choice: YearChoice, now = Date.now()): void {
  el.empty();
  const date = localDate(now);
  const days = host.hub.days(now);
  const counted = host.hub.goalDays(now);
  // A day marked in the dialog draws the panel again, so its row's button is a new one when the dialog closes.
  const openMonth = (month: string) =>
    host.openMonth(month, () => {
      const opener = el.querySelector<HTMLElement>(`[data-orbis-focus="month:${month}"]`);
      if (opener) claimFocusSoon(opener);
    });
  const draw: Record<HistoryPart, () => void> = {
    today: () => renderToday(el, host, now),
    streaks: () => renderStreaks(el, host, counted, date),
    goals: () => renderGoals(el, host, counted, date),
    'finish-by': () => renderFinishBy(el, host, date),
    'last-30-days': () => renderChart(el, host, days, date),
    'recent-books': () => renderBooks(el, host),
    'finished-books': () => renderFinished(el, host, date),
    'reading-lists': () => renderLists(el, host, date),
    bests: () => renderBests(el, host.hub, days, date),
    year: () => renderYear(el, host.hub, days, date, choice, openMonth, (path) => host.openBook(path)),
  };
  let parts = host.parts ?? partsShown(undefined);
  if (![...days.values()].some((d) => d.readSec + d.listenSec > 0)) {
    // What's set before any reading shows at once, the goals at 0. A list of print books can be read with no time.
    const ready = parts.filter((part) => PARTS_BEFORE_READING.includes(part));
    if (ready.length < parts.length) {
      el.createEl('p', { cls: 'orbis-history-empty', text: t('history.nothing_yet') });
    }
    parts = ready;
  }
  for (const part of parts) draw[part]();
  if (!el.hasChildNodes()) el.createEl('p', { cls: 'orbis-history-empty', text: t('history.parts_empty') });
}

function renderToday(el: HTMLElement, host: PanelHost, now: number): void {
  const date = localDate(now);
  const day = host.hub.days(now).get(date) ?? { readSec: 0, listenSec: 0 };
  section(el, t('history.today'));
  for (const { label, value, note } of todayRows(day, entryOn(host.goals, date).countListening)) {
    row(el, label, value, note);
  }
}

/**
 * The daily streak, and the weekly streak with the week so far, each with its longest. Apart from any goal. Then
 * **Mark rest days**, for a range of days.
 */
function renderStreaks(el: HTMLElement, host: PanelHost, days: Map<string, DaySum>, date: string): void {
  const marked = host.hub.restDays();
  const daily = dailyStreak(days, host.goals, marked, date);
  const weekly = weeklyStreak(days, host.goals, marked, date, host.hub.firstDay());
  section(el, t('history.streaks'));
  const longest = (period: 'day' | 'week', n: number) => t('history.longest_note', { n: periodCount(period, n) });
  row(el, t('history.daily_streak'), periodCount('day', daily.current), longest('day', daily.longest));
  if (weekly) {
    const { days: n, need } = weekly.thisWeek;
    // Past the number, the days alone: "6 of 5 days" reads as a mistake.
    const soFar =
      n > need
        ? t('history.week_past', { n: String(n) })
        : t('history.week_so_far', { n: String(n), need: String(need) });
    const note = `${soFar} · ${longest('week', weekly.longest)}`;
    row(el, t('history.weekly_streak'), periodCount('week', weekly.current), note);
  }
  const open = host.markRestDays;
  if (!open) return;
  const buttons = actionRow(el, { placement: 'inline', wrap: true });
  actionButton(buttons, { label: t('history.mark_rest_days'), key: 'rest-days', onClick: () => open() });
}

/**
 * Each goal set today: its period's total against it, ✓ once met, its streak with the longest, and its hit rate once a
 * period with it has ended. Nothing with no goal set.
 */
function renderGoals(el: HTMLElement, host: PanelHost, days: Map<string, DaySum>, date: string): void {
  const firstDay = host.hub.firstDay();
  const marked = host.hub.restDays();
  const set = goalsSetOn(host.goals, date);
  if (!set.length) return;
  section(el, t('history.goals'));
  for (const { path, goal } of set) {
    const total = periodTotal(days, path, date, firstDay);
    const { value, note } = goalProgress(goalShape(path).measure, total, goal);
    row(el, goalName(path), value, note);
    const { current, longest } = goalStreak(days, host.goals, marked, path, date, firstDay);
    const period = goalShape(path).period;
    row(
      el,
      t('history.streak'),
      periodCount(period, current),
      t('history.longest_note', { n: periodCount(period, longest) })
    );
    const rate = hitRate(days, host.goals, marked, path, date, firstDay);
    if (rate) {
      const value = t('history.hit_rate_value', { met: String(rate.met), periods: periodCount(period, rate.of) });
      row(el, t('history.hit_rate'), value);
    }
  }
}

/** A goal's name, as the panel lists it. */
function goalName(path: GoalPath): string {
  const names: Partial<Record<GoalPath, Parameters<typeof t>[0]>> = {
    'minutes.day': 'history.daily_goal',
    'minutes.week': 'history.weekly_goal',
    'minutes.month': 'history.monthly_goal',
    'chapters.day': 'history.daily_chapters',
    'chapters.week': 'history.weekly_chapters',
    'chapters.month': 'history.monthly_chapters',
    'books.week': 'history.weekly_books',
    'books.month': 'history.monthly_books',
    'books.year': 'history.yearly_books',
  };
  return t(names[path] ?? 'history.daily_goal');
}

/**
 * The last 30 days as bars, reading and listening stacked, oldest on the left. The chart is one image to a screen
 * reader, named by its totals, and each bar's tooltip gives its day.
 */
function renderChart(
  el: HTMLElement,
  host: PanelHost,
  days: Map<string, { readSec: number; listenSec: number }>,
  date: string
): void {
  const dates = Array.from({ length: CHART_DAYS }, (_, i) => shiftDate(date, i - CHART_DAYS + 1));
  const sums = dates.map((d) => days.get(d) ?? { readSec: 0, listenSec: 0 });
  const marked = host.hub.restDays();
  const rest = dates.map((d) => isRestDay(host.goals, marked, d));
  const total = sums.reduce((n, s) => n + s.readSec + s.listenSec, 0);
  const daysRead = sums.filter((s) => s.readSec + s.listenSec >= 60).length;
  const goalSec = host.hub.today().goalMin * 60;
  const top = Math.max(goalSec, ...sums.map((s) => s.readSec + s.listenSec), 60);
  section(el, t('history.last_30_days'));
  const chart = el.createDiv({ cls: 'orbis-history-chart' });
  chart.setAttribute('role', 'img');
  const label = t('history.chart_label', { days: String(daysRead), total: formatDuration(total) });
  chart.setAttribute('aria-label', withRestCount(label, rest.filter(Boolean).length));
  if (goalSec > 0) {
    const line = chart.createDiv({ cls: 'orbis-history-goal-line' });
    line.style.setProperty('--orbis-history-at', `${(goalSec / top) * 100}%`);
  }
  dates.forEach((d, i) => {
    const s = sums[i];
    const bar = chart.createDiv({ cls: 'orbis-history-bar' });
    bar.toggleClass('is-rest', rest[i]);
    const tip = t('history.bar_tip', {
      date: shortDate(d),
      reading: formatDuration(s.readSec),
      listening: formatDuration(s.listenSec),
    });
    // Obsidian's tooltip, at the reader's gap. Read by no screen reader: the chart is one image, named by its totals.
    bar.setAttribute('aria-label', rest[i] ? `${tip} · ${t('history.rest_day')}` : tip);
    const listen = bar.createDiv({ cls: 'orbis-history-bar-listen' });
    listen.style.setProperty('--orbis-history-h', `${(s.listenSec / top) * 100}%`);
    const read = bar.createDiv({ cls: 'orbis-history-bar-read' });
    read.style.setProperty('--orbis-history-h', `${(s.readSec / top) * 100}%`);
  });
  const axis = el.createDiv({ cls: 'orbis-history-axis' });
  axis.createSpan({ text: shortDate(dates[0]) });
  axis.createSpan({ text: t('history.today') });
  row(el, t('history.days_read'), String(daysRead));
  row(el, t('history.total_time'), formatDuration(total));
}

/** An image's name with the rest days among its days counted after it, e.g. `… 2 rest days.` Unchanged with none. */
function withRestCount(label: string, n: number): string {
  if (n === 0) return label;
  return `${label} ${n === 1 ? t('history.rest_days_one') : t('history.rest_days_n', { n: String(n) })}`;
}

/**
 * The books with a finish-by date, the soonest first: each open goal, each one passed and not reached, and each one
 * reached until its date has gone by. Clearing a goal takes its book off.
 */
function finishBooks(books: readonly BookSum[], date: string): BookSum[] {
  return books
    .filter((b) => b.finishBy && !(b.finishReached && b.finishBy < date))
    .sort((a, b) => (a.finishBy ?? '').localeCompare(b.finishBy ?? ''));
}

/**
 * Where a book's goal stands: `18 min a day to Jan 31 · On track`, `Finish by Jan 31 ✓` once reached, or with the
 * date passed or the pace still gathering. Only the date until the book's files have been read, or where they can't
 * tell the words left.
 */
function finishLine(book: BookSum, state: FinishState | null | undefined, today: string): string {
  const date = finishDateLabel(book.finishBy ?? '', today);
  const plain = t('history.finish_by_date', { date });
  if (book.finishReached || state?.kind === 'reached') return t('history.finish_by_reached', { date });
  if (state?.kind === 'past') return `${plain} · ${t('history_section.past')}`;
  if (state?.kind === 'gathering') return `${plain} · ${t('stats_tab.gathering_data')}`;
  if (state?.kind !== 'pace') return plain;
  const pace = t('history.finish_pace', { n: String(state.minPerDay), date });
  const track = onTrack(state);
  return track === null ? pace : `${pace} · ${t(track ? 'history_section.on_track' : 'history_section.behind')}`;
}

/**
 * Each book with a finish-by date and where it stands. Selecting one opens it, and **Change** beside it opens the
 * finish-by dialog, which has **Clear**.
 */
function renderFinishBy(el: HTMLElement, host: PanelHost, date: string): void {
  const books = finishBooks(host.hub.books(), date);
  if (!books.length) return;
  section(el, t('history_section.finish_by'));
  const list = el.createDiv({ cls: 'orbis-history-books' });
  const change = host.changeFinishBy;
  for (const book of books) {
    const line = list.createDiv({ cls: 'orbis-history-finish' });
    const btn = line.createEl('button', { cls: 'orbis-history-book' });
    btn.dataset.orbisFocus = `finish:${book.path}`;
    btn.createSpan({ cls: 'orbis-history-book-title', text: book.title || book.path });
    const text = finishLine(book, host.hub.finish.of(book, date), date);
    btn.createSpan({ cls: 'orbis-history-book-meta', text });
    btn.addEventListener('click', () => host.openBook(book.path));
    if (!change) continue;
    actionButton(actionRow(line, { placement: 'inline' }), {
      label: t('history_section.change'),
      key: `finish-change:${book.path}`,
      tooltip: t('history.change_finish_by', { title: book.title || book.path }),
      onClick: () => change(book.path),
    });
  }
}

function renderBooks(el: HTMLElement, host: PanelHost): void {
  const books = recentBooks(host.hub.books());
  if (!books.length) return;
  section(el, t('history.recently_read'));
  const list = el.createDiv({ cls: 'orbis-history-books' });
  for (const book of books) {
    const btn = list.createEl('button', { cls: 'orbis-history-book' });
    btn.dataset.orbisFocus = `book:${book.path}`;
    btn.createSpan({ cls: 'orbis-history-book-title', text: book.title || book.path });
    const meta = t('history.book_meta', {
      time: formatDuration(book.readSec + book.listenSec),
      date: shortDate(book.lastRead),
    });
    btn.createSpan({ cls: 'orbis-history-book-meta', text: meta });
    btn.addEventListener('click', () => host.openBook(book.path));
  }
}

/** The books finished this year, the latest first. Selecting one opens it. */
function renderFinished(el: HTMLElement, host: PanelHost, date: string): void {
  const finished = finishedInYear(host.hub.books(), date.slice(0, 4));
  if (!finished.length) return;
  section(el, t('history.finished_this_year'));
  const list = el.createDiv({ cls: 'orbis-history-books' });
  for (const book of finished) {
    const btn = list.createEl('button', { cls: 'orbis-history-book' });
    btn.dataset.orbisFocus = `finished:${book.path}:${book.date}`;
    btn.createSpan({ cls: 'orbis-history-book-title', text: book.title || book.path });
    btn.createSpan({ cls: 'orbis-history-book-meta', text: t('history.finished_on', { date: shortDate(book.date) }) });
    btn.addEventListener('click', () => host.openBook(book.path));
  }
}

/** Each reading list with its line, e.g. `3 of 5 read · 2 left by Jun 30`, and ✓ once every book is read. */
function renderLists(el: HTMLElement, host: PanelHost, date: string): void {
  const lists = host.lists?.() ?? [];
  if (!lists.length) return;
  section(el, t('history.reading_lists'));
  for (const sum of lists) {
    const line = listLine(sum, date);
    row(el, sum.name, line.text, line.met ? t('history.goal_met') : undefined);
  }
}
