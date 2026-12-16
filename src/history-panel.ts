// The reading history panel: today against the daily goal, the streak, the last 30 days and the books read recently.
//
// Drawn by the reading history view, and later by the Library's widget, from `HistoryHub`. Needs no Library. See
// docs/design/reading-history.md, Where it shows.

import type { HistoryHub } from './history-hub';
import { t } from './i18n';
import { dailyStreak, type GoalEntry, localDate, shiftDate } from './reading-history';

/** How many days the chart shows. */
const CHART_DAYS = 30;
/** How many recent books the panel lists. */
const RECENT_BOOKS = 10;

/** A time as the panel shows it: `12 min`, `1 h 5 min` or `2 h`. Under a minute is `0 min`. */
export function formatDuration(sec: number): string {
  const mins = Math.floor(Math.max(0, sec) / 60);
  if (mins < 60) return t('history.n_min', { n: String(mins) });
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? t('history.n_h_n_min', { h: String(h), m: String(m) }) : t('history.n_h', { h: String(h) });
}

/** A date as `Dec 14`, in Obsidian's language. */
export function shortDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** What the panel needs besides the totals. */
interface PanelHost {
  hub: HistoryHub;
  goals: readonly GoalEntry[];
  /** Open a book from the recent list. */
  openBook(path: string): void;
}

export const section = (el: HTMLElement, title: string) => el.createDiv({ cls: 'orbis-stats-section', text: title });

/** A row of the panel: a label, its value and a note after it. */
export function row(el: HTMLElement, label: string, value: string, note?: string): void {
  const r = el.createDiv({ cls: 'orbis-stats-row' });
  r.createSpan({ cls: 'orbis-stats-label', text: label });
  const v = r.createSpan({ cls: 'orbis-stats-value', text: value });
  if (note) v.createEl('small', { text: ` ${note}` });
}

/**
 * A key for what the panel would show now, so a repaint that would change nothing is skipped. Today moves by the
 * minute, not the second.
 */
function panelKey(host: PanelHost, now = Date.now()): string {
  const today = host.hub.today(now);
  const days = host.hub.days(now);
  const recent = host.hub.books().slice(0, RECENT_BOOKS);
  return JSON.stringify([
    localDate(now),
    Math.floor(today.sec / 60),
    today.goalMin,
    [...days].map(([d, s]) => [d, Math.floor(s.readSec / 60), Math.floor(s.listenSec / 60)]),
    recent.map((b) => [
      b.path,
      b.title,
      Math.floor((b.readSec + b.listenSec) / 60),
      b.lastRead,
      b.finishBy,
      b.finishReached,
    ]),
  ]);
}

/**
 * A panel that draws itself again when what it shows has changed, for the reading history view and the Library's
 * widget. Returns the way to redraw it: `force` draws it whatever the key says. The keyboard stays on the book it was
 * on, since the buttons are drawn new each time.
 */
export function livePanel(el: HTMLElement, host: PanelHost): (force?: boolean) => void {
  let shown = '';
  return (force = false) => {
    const key = panelKey(host);
    if (!force && key === shown) return;
    shown = key;
    const active = el.ownerDocument.activeElement;
    const focusKey = active?.instanceOf(HTMLElement) && el.contains(active) ? active.dataset.orbisFocus : undefined;
    renderHistoryPanel(el, host);
    if (focusKey) el.querySelector<HTMLElement>(`[data-orbis-focus="${CSS.escape(focusKey)}"]`)?.focus();
  };
}

/** Draw the panel into `el`, which it empties first. */
function renderHistoryPanel(el: HTMLElement, host: PanelHost, now = Date.now()): void {
  el.empty();
  const date = localDate(now);
  const days = host.hub.days(now);
  if (![...days.values()].some((d) => d.readSec + d.listenSec > 0)) {
    el.createEl('p', { cls: 'orbis-history-empty', text: t('history.nothing_yet') });
    return;
  }
  renderToday(el, host, now);
  renderStreak(el, host, days, date);
  renderChart(el, host, days, date);
  renderBooks(el, host);
}

function renderToday(el: HTMLElement, host: PanelHost, now: number): void {
  const { sec, goalMin } = host.hub.today(now);
  const day = host.hub.days(now).get(localDate(now)) ?? { readSec: 0, listenSec: 0 };
  section(el, t('history.today'));
  if (goalMin > 0) {
    const met = sec >= goalMin * 60;
    row(
      el,
      t('history.daily_goal'),
      t('history.n_of_goal', { n: String(Math.floor(sec / 60)), goal: String(goalMin) }),
      met ? t('history.goal_met') : undefined
    );
  } else row(el, t('history.read_today'), formatDuration(sec));
  row(el, t('history.reading'), formatDuration(day.readSec));
  if (day.listenSec > 0) row(el, t('history.listening'), formatDuration(day.listenSec));
}

function renderStreak(
  el: HTMLElement,
  host: PanelHost,
  days: Map<string, { readSec: number; listenSec: number }>,
  date: string
): void {
  const secs = new Map([...days].map(([d, s]) => [d, s.readSec + s.listenSec]));
  const { current, longest } = dailyStreak(secs, host.goals, date);
  const withGoal = host.hub.today().goalMin > 0;
  section(el, withGoal ? t('history.goal_streak') : t('history.days_in_a_row'));
  row(el, t('history.current'), t(current === 1 ? 'history.one_day' : 'history.n_days', { n: String(current) }));
  row(el, t('history.longest'), t(longest === 1 ? 'history.one_day' : 'history.n_days', { n: String(longest) }));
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
  const total = sums.reduce((n, s) => n + s.readSec + s.listenSec, 0);
  const daysRead = sums.filter((s) => s.readSec + s.listenSec >= 60).length;
  const goalSec = host.hub.today().goalMin * 60;
  const top = Math.max(goalSec, ...sums.map((s) => s.readSec + s.listenSec), 60);
  section(el, t('history.last_30_days'));
  const chart = el.createDiv({ cls: 'orbis-history-chart' });
  chart.setAttribute('role', 'img');
  chart.setAttribute('aria-label', t('history.chart_label', { days: String(daysRead), total: formatDuration(total) }));
  if (goalSec > 0) {
    const line = chart.createDiv({ cls: 'orbis-history-goal-line' });
    line.style.setProperty('--orbis-history-at', `${(goalSec / top) * 100}%`);
  }
  dates.forEach((d, i) => {
    const s = sums[i];
    const bar = chart.createDiv({ cls: 'orbis-history-bar' });
    // a11y-audit-disable-next-line -- the chart is one image, named by its totals; each bar's tooltip is extra
    bar.title = t('history.bar_tip', {
      date: shortDate(d),
      reading: formatDuration(s.readSec),
      listening: formatDuration(s.listenSec),
    });
    const listen = bar.createDiv({ cls: 'orbis-history-bar-listen' });
    listen.style.setProperty('--orbis-history-h', `${(s.listenSec / top) * 100}%`);
    const read = bar.createDiv({ cls: 'orbis-history-bar-read' });
    read.style.setProperty('--orbis-history-h', `${(s.readSec / top) * 100}%`);
  });
  const axis = el.createDiv({ cls: 'orbis-history-axis' });
  axis.createSpan({ text: shortDate(dates[0]) });
  axis.createSpan({ text: t('history.today') });
  row(el, t('history.days_read'), String(daysRead));
  row(el, t('history.time_in_all'), formatDuration(total));
}

/** A book's finish-by goal after its time, as ` · finish by Jan 31`, with ✓ once reached. Empty without one. */
function finishNote(finishBy: string | undefined, reached: string | undefined): string {
  if (!finishBy) return '';
  const date = shortDate(finishBy);
  return ` · ${reached ? t('history.finish_note_reached', { date }) : t('history.finish_note', { date })}`;
}

function renderBooks(el: HTMLElement, host: PanelHost): void {
  const books = host.hub.books().slice(0, RECENT_BOOKS);
  if (!books.length) return;
  section(el, t('history.recent_books'));
  const list = el.createDiv({ cls: 'orbis-history-books' });
  for (const book of books) {
    const btn = list.createEl('button', { cls: 'orbis-history-book' });
    btn.dataset.orbisFocus = `book:${book.path}`;
    btn.createSpan({ cls: 'orbis-history-book-title', text: book.title || book.path });
    const meta = t('history.book_meta', {
      time: formatDuration(book.readSec + book.listenSec),
      date: shortDate(book.lastRead),
    });
    btn.createSpan({ cls: 'orbis-history-book-meta', text: meta + finishNote(book.finishBy, book.finishReached) });
    btn.addEventListener('click', () => host.openBook(book.path));
  }
}
