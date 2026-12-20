// The Mark rest days dialog: a first and a last date, **Mark** and **Unmark** for every day from one to the other, and
// the days marked from 30 days ago to a year ahead, each with **Unmark**. Opened by the command Mark rest days, the
// reading history view, its year calendar and the settings page. See docs/design/reading-streaks-and-goals.md, Marking
// rest days.

import { type App, Notice, Setting } from 'obsidian';
import { actionButton, actionRow } from './controls';
import type { HistoryHub } from './history-hub';
import { t } from './i18n';
import { OrbisModal } from './OrbisModal';
import { localDate, shiftDate } from './reading-history';
import { datesFrom, restDateAllowed } from './rest-days';

/** How far back and ahead the list of marked days reaches, in days. */
const LIST_BACK_DAYS = 30;
const LIST_AHEAD_DAYS = 366;

/** The most days one Mark or Unmark changes: a year. A date typed with the wrong year can't mark centuries. */
const MOST_DAYS = 366;

const DAY_MS = 86_400_000;

/** A date as the list and the notices name it: `Wed, Dec 24`, with the year when it isn't this year's. */
function restDateName(date: string, today: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const year = date.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year,
  });
}

class RestDaysModal extends OrbisModal {
  private first: string;
  private last: string;
  private listEl: HTMLElement | null = null;
  private limitEl: HTMLElement | null = null;
  private readonly buttons: HTMLButtonElement[] = [];
  private stopWatching: (() => void) | null = null;

  constructor(
    app: App,
    private readonly hub: HistoryHub,
    /** The date both fields start at: today, or a day selected in the year calendar. */
    date = localDate(Date.now())
  ) {
    super(app, { compact: true });
    this.first = date;
    this.last = date;
  }

  protected dialogTitle(): string {
    return t('rest_days.title');
  }

  protected renderDialog(): void {
    const { contentEl } = this;
    const today = localDate(Date.now());
    const latest = shiftDate(today, LIST_AHEAD_DAYS);
    const dateField = (name: string, value: string, set: (v: string) => void) =>
      new Setting(contentEl).setName(name).addText((text) => {
        text.inputEl.type = 'date';
        text.inputEl.max = latest;
        text.setValue(value);
        text.onChange((v) => {
          set(v);
          this.showValid();
        });
      });
    dateField(t('rest_days.first_day'), this.first, (v) => (this.first = v));
    dateField(t('rest_days.last_day'), this.last, (v) => (this.last = v));
    this.limitEl = contentEl.createEl('p', { cls: 'setting-item-description', text: t('rest_days.limit') });
    const row = actionRow(contentEl, { placement: 'content' });
    this.buttons.push(
      actionButton(row, { label: t('rest_days.unmark'), onClick: () => void this.change(false) }),
      actionButton(row, { label: t('rest_days.mark'), cta: true, onClick: () => void this.change(true) })
    );
    contentEl.createDiv({ cls: 'orbis-stats-section', text: t('rest_days.list_heading') });
    this.listEl = contentEl.createDiv({ cls: 'orbis-rest-days-list' });
    this.drawList();
    this.showValid();
    // A day marked on another device, synced in while the dialog is open, shows in the list.
    this.stopWatching = this.hub.onChange(() => this.drawList());
    const footer = actionRow(this.footer());
    actionButton(footer, { label: t('action.done'), onClick: () => this.close() });
  }

  protected onDialogClose(): void {
    this.stopWatching?.();
  }

  /** The days from the first date to the last, or null while either is missing, too far ahead or a year apart. */
  private range(): string[] | null {
    const today = localDate(Date.now());
    if (!restDateAllowed(this.first, today) || !restDateAllowed(this.last, today)) return null;
    const apart = Math.abs(Date.parse(this.last) - Date.parse(this.first)) / DAY_MS;
    return apart < MOST_DAYS ? datesFrom(this.first, this.last) : null;
  }

  private showValid(): void {
    const ok = this.range() !== null;
    for (const btn of this.buttons) btn.disabled = !ok;
    this.limitEl?.toggle(!ok);
  }

  /** Mark every day in the range, or take the marks off the ones marked, and say how many. */
  private async change(rest: boolean): Promise<void> {
    const dates = this.range();
    if (!dates) return;
    const marked = this.hub.restDays();
    const changing = rest ? dates : dates.filter((d) => marked.has(d));
    if (!changing.length) {
      new Notice(t('rest_days.none_to_unmark'));
      return;
    }
    await this.hub.markRestDays(changing, rest);
    new Notice(restNotice(changing.length, rest));
  }

  /**
   * The days marked from 30 days ago to a year ahead, each with Unmark, the earliest first. A day unmarked from the
   * list hands the keyboard to the next day's Unmark, or to Mark when it was the last.
   */
  private drawList(): void {
    const list = this.listEl;
    if (!list) return;
    const active = list.ownerDocument.activeElement;
    const held = active?.instanceOf(HTMLElement) && list.contains(active) ? active.dataset.orbisFocus : undefined;
    list.empty();
    const today = localDate(Date.now());
    const from = shiftDate(today, -LIST_BACK_DAYS);
    const to = shiftDate(today, LIST_AHEAD_DAYS);
    const shown = [...this.hub.restDays()].filter((d) => d >= from && d <= to).sort();
    if (!shown.length) {
      list.createEl('p', { cls: 'setting-item-description', text: t('rest_days.none_marked') });
      return;
    }
    for (const date of shown) {
      const name = restDateName(date, today);
      new Setting(list).setName(name).addButton((btn) => {
        btn.setButtonText(t('rest_days.unmark'));
        btn.buttonEl.setAttribute('aria-label', t('rest_days.unmark_date', { date: name }));
        btn.buttonEl.dataset.orbisFocus = `rest:${date}`;
        btn.onClick(async () => {
          await this.hub.markRestDays([date], false);
          new Notice(restNotice(1, false));
        });
      });
    }
    if (!held) return;
    const date = held.slice('rest:'.length);
    const next = shown.find((d) => d >= date);
    const target = next ? list.querySelector<HTMLElement>(`[data-orbis-focus="rest:${next}"]`) : this.buttons[1];
    target?.focus();
  }
}

/** What the notice after a change says: `3 days marked as rest days.` or `1 rest day unmarked.` */
function restNotice(n: number, rest: boolean): string {
  if (rest) return n === 1 ? t('rest_days.marked_one') : t('rest_days.marked', { n: String(n) });
  return n === 1 ? t('rest_days.unmarked_one') : t('rest_days.unmarked', { n: String(n) });
}

/** Open the Mark rest days dialog, both dates at `date`, today by default. */
export function openRestDays(app: App, hub: HistoryHub, date?: string): void {
  new RestDaysModal(app, hub, date).open();
}
