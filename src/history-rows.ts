// The rows the reading history panel and the book's reading data are drawn from: a section's heading, a row with its
// value and note, a row whose value is a book to open, and a number of periods as a streak counts them.

import type { Period, Streak } from './history-periods';
import { t } from './i18n';

export const section = (el: HTMLElement, title: string) => el.createDiv({ cls: 'orbis-stats-section', text: title });

/** A row of the panel: a label, its value and a note after it. */
export function row(el: HTMLElement, label: string, value: string, note?: string): void {
  const r = el.createDiv({ cls: 'orbis-stats-row' });
  r.createSpan({ cls: 'orbis-stats-label', text: label });
  const v = r.createSpan({ cls: 'orbis-stats-value', text: value });
  if (note) v.createEl('small', { text: ` ${note}` });
}

/**
 * A row whose value is a book's title, in the link color, that opens the book: `Most-read book`. Without `open`, a
 * plain row.
 */
export function bookRow(
  el: HTMLElement,
  label: string,
  book: { path: string; title: string },
  note: string,
  open?: (path: string) => void
): void {
  if (!open) return row(el, label, book.title, note);
  const r = el.createDiv({ cls: 'orbis-stats-row' });
  r.createSpan({ cls: 'orbis-stats-label', text: label });
  const v = r.createSpan({ cls: 'orbis-stats-value' });
  const link = v.createEl('button', { cls: 'orbis-history-title-link', text: book.title });
  link.dataset.orbisFocus = `book-row:${label}`;
  link.addEventListener('click', () => open(book.path));
  v.createEl('small', { text: ` ${note}` });
}

/** The note after a goal's streak: `longest 7 days`. None while the streak going on is the longest, which it repeats. */
export function longestNote(period: Period, { current, longest }: Streak): string | undefined {
  return longest > current ? t('history.longest_note', { n: periodCount(period, longest) }) : undefined;
}

/** A number of periods, as a streak counts them: `1 day`, `3 weeks`. */
export function periodCount(period: Period, n: number): string {
  const one = {
    day: 'history.one_day',
    week: 'history.one_week',
    month: 'history.one_month',
    year: 'history.one_year',
  } as const;
  const many = {
    day: 'history.n_days',
    week: 'history.n_weeks',
    month: 'history.n_months',
    year: 'history.n_years',
  } as const;
  return t(n === 1 ? one[period] : many[period], { n: String(n) });
}
