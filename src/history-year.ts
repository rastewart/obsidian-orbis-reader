// The reading history panel's bests and years: personal bests, and a year in review with its calendar, for this year
// or any earlier one.
//
// Drawn by `history-panel.ts` from the days `HistoryHub` adds up, with the numbers from `history-bests.ts`. See
// docs/design/reading-history.md, Bests and milestones, and Where it shows.

import { calendarLevel, personalBests, yearReview, yearsRead } from './history-bests';
import { dateWithYear, formatDuration, monthName, shortDate } from './history-format';
import type { HistoryHub } from './history-hub';
import { periodCount, row, section } from './history-rows';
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

/** A year in review, with a year to choose, its calendar and what it came to. */
export function renderYear(
  el: HTMLElement,
  hub: HistoryHub,
  days: ReadonlyMap<string, DaySum>,
  date: string,
  choice: YearChoice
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
  renderCalendar(el, days, year, date, review);
  const listening =
    review.listenSec > 0 ? t('history_section.listening_note', { time: formatDuration(review.listenSec) }) : undefined;
  row(el, t('history.time_in_all'), formatDuration(review.sec), listening);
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
  if (top) row(el, t('history.most_read'), top.title, formatDuration(top.sec));
}

/**
 * The year as squares, a row for each month and a square for each day, darker for more reading. One image to a
 * screen reader, named by the year's totals, and each square's tooltip gives its day.
 */
function renderCalendar(
  el: HTMLElement,
  days: ReadonlyMap<string, DaySum>,
  year: string,
  today: string,
  review: { daysRead: number; sec: number }
): void {
  const cal = el.createDiv({ cls: 'orbis-history-calendar' });
  cal.setAttribute('role', 'img');
  const label = t('history.calendar_label', { year, days: String(review.daysRead), total: formatDuration(review.sec) });
  cal.setAttribute('aria-label', label);
  for (let m = 1; m <= 12; m++) {
    const month = `${year}-${String(m).padStart(2, '0')}`;
    const name = new Date(Number(year), m - 1, 1).toLocaleDateString(undefined, { month: 'short' });
    cal.createSpan({ cls: 'orbis-history-calendar-month', text: name });
    const length = new Date(Number(year), m, 0).getDate();
    for (let d = 1; d <= 31; d++) {
      const cell = cal.createSpan({ cls: 'orbis-history-day' });
      const date = `${month}-${String(d).padStart(2, '0')}`;
      if (d > length || date > today) {
        cell.dataset.level = d > length ? 'none' : 'later';
        continue;
      }
      const day = days.get(date);
      const sec = day ? day.readSec + day.listenSec : 0;
      cell.dataset.level = String(calendarLevel(sec));
      // a11y-audit-disable-next-line -- the calendar is one image, named by its totals; each square's tooltip is extra
      cell.title = t('history.day_tip', { date: shortDate(date), time: formatDuration(sec) });
    }
  }
}
