// The reading history panel's bests and years: personal bests, and a year in review with its calendar, for this year
// or any earlier one. A row of it opens `HistoryMonthModal`.
//
// Drawn by `history-panel.ts` from the days `HistoryHub` adds up, with the numbers from `history-bests.ts`. See
// docs/design/reading-streaks-and-goals.md, Bests and milestones, and Where it shows.

import { personalBests, yearReview, yearsRead } from './history-bests';
import { dateWithYear, formatDuration, monthName, shortDate } from './history-format';
import type { HistoryHub } from './history-hub';
import { type DayLook, lookOf, monthDates, monthTotal, REST_NAMES, secOn, shadeOf } from './history-month';
import { bookRow, periodCount, row, section } from './history-rows';
import { t } from './i18n';
import { formatWordCount } from './reader/stats-math';
import type { DaySum } from './reading-history';

/** The year the panel shows, chosen by the reader, and the way to choose another. Empty is this year. */
export interface YearChoice {
  year: string;
  choose(year: string): void;
}

/** The reader's bests across every year. Nothing shows until there is a best to show. */
export function renderBests(el: HTMLElement, hub: HistoryHub, days: ReadonlyMap<string, DaySum>, date: string): void {
  const bests = personalBests(days, hub.firstDay(), date, hub.goalEntries(), hub.restDays());
  if (!bests.day) return;
  section(el, t('history.bests'));
  row(el, t('history.most_days_row'), periodCount('day', bests.longestRun));
  if (bests.longestWeeks) row(el, t('history.most_weeks_row'), periodCount('week', bests.longestWeeks));
  row(el, t('history.best_day'), formatDuration(bests.day.amount), dateWithYear(bests.day.start));
  if (bests.week) {
    const note = t('history.week_of', { date: dateWithYear(bests.week.start) });
    row(el, t('history.best_week'), formatDuration(bests.week.amount), note);
  }
  if (bests.month) row(el, t('history.best_month'), formatDuration(bests.month.amount), monthName(bests.month.start));
  if (bests.chapters) {
    row(el, t('history.most_chapters'), String(bests.chapters.amount), dateWithYear(bests.chapters.start));
  }
  if (bests.books) row(el, t('history.most_books'), String(bests.books.amount), bests.books.start.slice(0, 4));
}

/**
 * A year in review, with a year to choose, its calendar and what it came to. `openMonth` opens a month in its dialog,
 * and `open` the most-read book.
 */
export function renderYear(
  el: HTMLElement,
  hub: HistoryHub,
  days: ReadonlyMap<string, DaySum>,
  date: string,
  choice: YearChoice,
  openMonth: (month: string) => void,
  open?: (path: string) => void
): void {
  const years = yearsRead(days, date);
  const year = years.includes(choice.year) ? choice.year : years[0];
  section(el, t('history.year_in_review'));
  const pick = el.createEl('select', { cls: 'dropdown orbis-history-year-pick' });
  pick.setAttribute('aria-label', t('history.year'));
  pick.dataset.orbisFocus = 'year';
  for (const y of years) pick.createEl('option', { value: y, text: y });
  pick.value = year;
  pick.addEventListener('change', () => choice.choose(pick.value));
  const review = yearReview(days, year, hub.firstDay(), hub.goalEntries(), hub.restDays());
  renderCalendar(el, year, review, lookOf(days, date, hub.goalEntries(), hub.restDays()), openMonth);
  renderKey(el);
  const listening =
    review.listenSec > 0 ? t('history_section.listening_note', { time: formatDuration(review.listenSec) }) : undefined;
  row(el, t('history.total_time'), formatDuration(review.sec), listening);
  row(el, t('history.days_read'), String(review.daysRead));
  row(el, t('history.most_days_row'), periodCount('day', review.longestRun));
  row(el, t('history.books_finished'), String(review.books));
  row(el, t('history_section.chapters_read'), String(review.chapters));
  row(el, t('history_section.words_read'), formatWordCount(review.words));
  if (review.bestWeek) {
    const note = t('history.week_of', { date: shortDate(review.bestWeek.start) });
    row(el, t('history.best_week'), formatDuration(review.bestWeek.amount), note);
  }
  const top = hub.mostReadIn(year);
  if (top) bookRow(el, t('history.most_read'), top, formatDuration(top.sec), open);
}

/** What the marks and the shades mean, under the year calendar and in the month's dialog. */
export function renderKey(parent: HTMLElement): void {
  const el = parent.createDiv({ cls: 'orbis-history-key' });
  for (const kind of ['weekly', 'marked'] as const) {
    const item = el.createSpan({ cls: 'orbis-history-key-item' });
    item.createSpan({ cls: 'orbis-history-key-mark', attr: { 'data-rest': kind } });
    item.createSpan({ text: t(REST_NAMES[kind]) });
  }
  // For the eye: a screen reader hears the time in each day's name, or each month's.
  const shades = el.createSpan({ cls: 'orbis-history-key-item', attr: { 'aria-hidden': 'true' } });
  shades.createSpan({ text: t('history.key_from') });
  for (const level of ['0', '1', '2', '3', '4']) {
    shades.createSpan({ cls: 'orbis-history-day', attr: { 'data-level': level } });
  }
  shades.createSpan({ text: t('history.key_to') });
}

/**
 * The year as squares, a row for each month and a square for each day, darker for more reading, with a mark on each
 * rest day. Selecting a row opens its month in a dialog, since a square is too small a target for its day. The month's
 * name is the button, for the keyboard and a screen reader, and gives the month's time. The squares are for the eye,
 * each with its day in a tooltip.
 */
function renderCalendar(
  el: HTMLElement,
  year: string,
  review: { daysRead: number; sec: number },
  look: DayLook,
  openMonth: (month: string) => void
): void {
  const cal = el.createDiv({ cls: 'orbis-history-calendar' });
  cal.setAttribute('role', 'group');
  const label = t('history.calendar_label', { year, days: String(review.daysRead), total: formatDuration(review.sec) });
  cal.setAttribute('aria-label', label);
  for (let m = 1; m <= 12; m++) {
    const month = `${year}-${String(m).padStart(2, '0')}`;
    const line = cal.createDiv({ cls: 'orbis-history-calendar-row' });
    // keyboard-audit-disable-next-line -- the month's name in the row is a button, whose click arrives here
    line.addEventListener('click', () => openMonth(month));
    const name = new Date(Number(year), m - 1, 1).toLocaleDateString(undefined, { month: 'short' });
    const btn = line.createEl('button', { cls: 'orbis-history-calendar-month', text: name });
    btn.type = 'button';
    btn.dataset.orbisFocus = `month:${month}`;
    const time = formatDuration(monthTotal(look, month).sec);
    btn.setAttribute('aria-label', t('history.day_tip', { date: monthName(`${month}-01`), time }));
    for (const date of monthDates(month)) drawDay(line, date, look);
  }
}

/**
 * One square: shaded by its reading up to today, outlined after it, with a mark on a rest day. Its tooltip gives the
 * day, its time and which kind of rest day it is.
 */
function drawDay(line: HTMLElement, date: string, look: DayLook): void {
  const cell = line.createSpan({ cls: 'orbis-history-day', attr: { 'aria-hidden': 'true' } });
  const rest = look.restOn(date);
  if (rest) cell.dataset.rest = rest;
  cell.dataset.level = shadeOf(look, date);
  const restNote = rest ? ` · ${t(REST_NAMES[rest])}` : '';
  // Obsidian's tooltip, at the reader's gap. Hidden from a screen reader, which reads the days in the month's dialog.
  if (date <= look.today) {
    const time = formatDuration(secOn(look, date));
    cell.setAttribute('aria-label', t('history.day_tip', { date: shortDate(date), time }) + restNote);
  } else if (rest) cell.setAttribute('aria-label', shortDate(date) + restNote);
}
