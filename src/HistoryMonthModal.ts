// The Reading calendar dialog: a month's name and total, its days big enough to tap, the day selected with its time and
// a switch that makes it a rest day, and a key to the marks. Opened from a row of the year calendar, the same on every
// device. See docs/design/reading-streaks-and-goals.md, Bests and milestones.

import { type App, Setting, setIcon } from 'obsidian';
import { yearsRead } from './history-bests';
import { dayName, formatDuration, monthName } from './history-format';
import type { HistoryHub } from './history-hub';
import {
  type DayLook,
  lookOf,
  monthAway,
  monthCells,
  monthDates,
  monthTotal,
  REST_NAMES,
  secOn,
  shadeOf,
} from './history-month';
import { periodStart } from './history-periods';
import { row } from './history-rows';
import { renderKey } from './history-year';
import { t } from './i18n';
import { OrbisModal } from './OrbisModal';
import { localDate, shiftDate } from './reading-history';
import { LATEST_REST_DAYS, restDateAllowed } from './rest-days';
import { keyToggle } from './ui-utils';

/** How far an arrow key moves in the month, in days. */
const KEY_DAYS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/** A day's name to a screen reader, and its tooltip: its date, its time up to today, and which kind of rest day it is. */
function dayLabel(look: DayLook, date: string): string {
  const name = dayName(date, look.today);
  const label =
    date > look.today ? name : t('history.day_tip', { date: name, time: formatDuration(secOn(look, date)) });
  const rest = look.restOn(date);
  return rest ? `${label} · ${t(REST_NAMES[rest])}` : label;
}

class HistoryMonthModal extends OrbisModal {
  /** The day selected: today when it's in the month opened. */
  private day: string | null;
  /** What was last drawn, so a change that shows nothing new doesn't replace a button being pressed. */
  private shown = '';
  private stopWatching: (() => void) | null = null;

  constructor(
    app: App,
    private readonly hub: HistoryHub,
    private month: string,
    private readonly closed?: () => void
  ) {
    super(app, { compact: true });
    this.day = this.todayIn(month);
  }

  private todayIn(month: string): string | null {
    const today = localDate(Date.now());
    return today.startsWith(month) ? today : null;
  }

  protected dialogTitle(): string {
    return t('history.reading_calendar');
  }

  protected renderDialog(): void {
    this.contentEl.addClass('orbis-history-month');
    this.draw();
    this.stopWatching = this.hub.onChange(() => this.draw());
  }

  protected onDialogClose(): void {
    this.stopWatching?.();
    this.closed?.();
  }

  /** Draw the month again if what it shows has changed, with the keyboard kept on the button it was on. */
  private draw(): void {
    const today = localDate(Date.now());
    const look = lookOf(this.hub.days(), today, this.hub.goalEntries(), this.hub.restDays());
    const key = [
      today,
      this.day,
      this.day && look.chosenNow(this.day),
      ...monthDates(this.month).map((d) => dayLabel(look, d)),
    ].join('|');
    if (key === this.shown) return;
    this.shown = key;
    const el = this.contentEl;
    const active = el.ownerDocument.activeElement;
    const held = active?.instanceOf(HTMLElement) && el.contains(active) ? active.dataset.orbisFocus : undefined;
    el.empty();
    this.drawHead(look);
    this.drawDays(look);
    this.drawDaySelected(look);
    renderKey(this.contentEl);
    if (held) el.querySelector<HTMLElement>(`[data-orbis-focus="${CSS.escape(held)}"]`)?.focus();
  }

  /** The month's name between the buttons to the months beside it, and its total on the line below. */
  private drawHead(look: DayLook): void {
    const head = this.contentEl.createDiv({ cls: 'orbis-history-month-head' });
    const { sec, daysRead } = monthTotal(look, this.month);
    const key = daysRead === 1 ? 'history.month_total_one' : 'history.month_total';
    this.stepButton(head, look, -1);
    head.createSpan({ cls: 'orbis-history-month-name', text: monthName(`${this.month}-01`) });
    this.stepButton(head, look, 1);
    const total = t(key, { time: formatDuration(sec), days: String(daysRead) });
    this.contentEl.createDiv({ cls: 'orbis-history-month-total', text: total });
  }

  /** The month `by` months away: from the first year read to the last month with a day that can be marked. */
  private away(look: DayLook, by: number): string | null {
    const first = `${yearsRead(look.days, look.today).at(-1)}-01`;
    return monthAway(this.month, by, first, shiftDate(look.today, LATEST_REST_DAYS).slice(0, 7));
  }

  /** Show a month with a day of it selected, or none. */
  private show(month: string, day: string | null): void {
    this.month = month;
    this.day = day;
    this.draw();
  }

  /**
   * **‹** or **›**. At the first or last month it stays in place and does nothing: a disabled button would drop the
   * keyboard that had just pressed it.
   */
  private stepButton(head: HTMLElement, look: DayLook, by: 1 | -1): void {
    const to = this.away(look, by);
    const btn = head.createEl('button', { cls: 'clickable-icon', attr: { type: 'button' } });
    setIcon(btn, by < 0 ? 'chevron-left' : 'chevron-right');
    btn.setAttribute('aria-label', t(by < 0 ? 'history.previous_month' : 'history.next_month'));
    btn.setAttribute('aria-disabled', String(!to));
    btn.dataset.orbisFocus = by < 0 ? 'month-previous' : 'month-next';
    btn.addEventListener('click', () => {
      if (to) this.show(to, this.todayIn(to));
    });
  }

  /**
   * The days, seven across from the week's first day. Tab goes from day to day and leaves the day selected as it is,
   * so the switch still acts on it. The arrow keys select as they move.
   */
  private drawDays(look: DayLook): void {
    const grid = this.contentEl.createDiv({ cls: 'orbis-history-month-days' });
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', monthName(`${this.month}-01`));
    const firstDay = this.hub.firstDay();
    const week = periodStart(`${this.month}-01`, 'week', firstDay);
    for (let i = 0; i < 7; i++) {
      const [y, m, d] = shiftDate(week, i).split('-').map(Number);
      const name = new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'narrow' });
      grid.createSpan({ cls: 'orbis-history-weekday', text: name, attr: { 'aria-hidden': 'true' } });
    }
    for (const date of monthCells(this.month, firstDay)) {
      if (date) this.drawDay(grid, look, date);
      else grid.createSpan({ cls: 'orbis-history-no-date' });
    }
    grid.addEventListener('keydown', (ev) => {
      this.moveDay(ev, look);
      this.toggleDay(ev, look);
    });
  }

  private drawDay(grid: HTMLElement, look: DayLook, date: string): void {
    const btn = grid.createEl('button', { cls: 'orbis-history-date', text: String(Number(date.slice(8))) });
    btn.type = 'button';
    btn.dataset.date = date;
    btn.dataset.level = shadeOf(look, date);
    btn.dataset.orbisFocus = `day:${date}`;
    const rest = look.restOn(date);
    if (rest) btn.dataset.rest = rest;
    btn.setAttribute('aria-label', dayLabel(look, date));
    btn.setAttribute('aria-pressed', String(date === this.day));
    // The keyboard starts here as the dialog opens, so the arrow keys work at once.
    if (date === (this.day ?? `${this.month}-01`)) btn.dataset.orbisStart = '';
    btn.addEventListener('click', () => this.show(this.month, date));
  }

  /** An arrow key selects the day it moves to, in the next month too when there is one to show. */
  private moveDay(ev: KeyboardEvent, look: DayLook): void {
    const by = KEY_DAYS[ev.key];
    const from = (ev.target as HTMLElement | null)?.dataset.date;
    if (!by || !from) return;
    ev.preventDefault();
    const date = shiftDate(from, by);
    const month = date.slice(0, 7);
    if (month !== this.month && month !== this.away(look, Math.sign(by))) return;
    this.show(month, date);
    this.contentEl.querySelector<HTMLElement>(`[data-date="${date}"]`)?.focus();
  }

  /**
   * Enter or Space on the day already selected turns its rest day on or off, as the switch does. On another day the
   * key selects it, through its click. A click never marks, so a second tap on a day changes nothing. A key held down
   * counts once, since the Enter that opened the dialog can still be down.
   */
  private toggleDay(ev: KeyboardEvent, look: DayLook): void {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    const date = (ev.target as HTMLElement | null)?.dataset.date;
    if (!date || date !== this.day) return;
    ev.preventDefault();
    const rest = look.restOn(date);
    if (ev.repeat || rest === 'weekly' || !restDateAllowed(date, look.today)) return;
    void this.hub.markRestDays([date], rest === null);
  }

  /** The day selected and its time, or how to select one. */
  private drawDaySelected(look: DayLook): void {
    const el = this.contentEl.createDiv({ cls: 'orbis-history-month-day' });
    const date = this.day;
    if (!date) {
      el.createEl('p', { cls: 'setting-item-description', text: t('history.select_a_day') });
      return;
    }
    const listenSec = look.days.get(date)?.listenSec ?? 0;
    const note = listenSec > 0 ? t('history_section.listening_note', { time: formatDuration(listenSec) }) : undefined;
    row(el, dayName(date, look.today), date > look.today ? '' : formatDuration(secOn(look, date)), note);
    if (restDateAllowed(date, look.today)) this.drawRestSwitch(el, look, date);
  }

  /**
   * **Rest day**, on or off for the day selected. A weekly one is on and can't be changed here, and a line says why:
   * it's one every week, or it was one then and the setting has changed since.
   */
  private drawRestSwitch(el: HTMLElement, look: DayLook, date: string): void {
    const rest = look.restOn(date);
    const setting = new Setting(el).setName(t('history.rest_day_switch'));
    if (rest === 'weekly') {
      setting.setDesc(t(look.chosenNow(date) ? 'history.weekly_rest_day_desc' : 'history.weekly_rest_day_then'));
    }
    setting.addToggle((toggle) => {
      toggle.setValue(rest !== null).setDisabled(rest === 'weekly');
      toggle.onChange((on) => void this.hub.markRestDays([date], on));
      keyToggle(toggle, 'rest-day');
      toggle.toggleEl.querySelector('input')?.setAttribute('aria-label', t('history.rest_day_switch'));
    });
  }
}

/** Open a month, such as `2026-12`. `closed` is called when it closes. */
export function openHistoryMonth(app: App, hub: HistoryHub, month: string, closed?: () => void): void {
  new HistoryMonthModal(app, hub, month, closed).open();
}
