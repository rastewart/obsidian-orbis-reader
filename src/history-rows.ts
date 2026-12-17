// The rows the reading history panel and the book's reading data are drawn from: a section's heading, a row with its
// value and note, and a number of periods as a streak counts them.

import type { Period } from './history-periods';
import { t } from './i18n';

export const section = (el: HTMLElement, title: string) => el.createDiv({ cls: 'orbis-stats-section', text: title });

/** A row of the panel: a label, its value and a note after it. */
export function row(el: HTMLElement, label: string, value: string, note?: string): void {
  const r = el.createDiv({ cls: 'orbis-stats-row' });
  r.createSpan({ cls: 'orbis-stats-label', text: label });
  const v = r.createSpan({ cls: 'orbis-stats-value', text: value });
  if (note) v.createEl('small', { text: ` ${note}` });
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
