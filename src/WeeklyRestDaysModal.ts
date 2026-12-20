// The Weekly rest days dialog: a checkbox for each day of the week, from the week's first day, saved as one change
// dated today. Opened from the Reading streaks and goals settings page. See docs/design/reading-streaks-and-goals.md,
// Marking rest days.

import type { App } from 'obsidian';
import { actionButton, actionRow, pickList, pickRow } from './controls';
import { t } from './i18n';
import { OrbisModal } from './OrbisModal';
import type { Weekday } from './reading-history';

/** A day of the week to offer, with its name as the language writes it. */
interface WeekdayChoice {
  day: Weekday;
  name: string;
}

export class WeeklyRestDaysModal extends OrbisModal {
  private readonly chosen: Set<Weekday>;

  constructor(
    app: App,
    held: readonly Weekday[],
    /** The days of the week, from the week's first day. */
    private readonly days: readonly WeekdayChoice[],
    /** Called with the rest days chosen, in the week's order, when the reader selects Save. */
    private readonly onSave: (days: Weekday[]) => void
  ) {
    super(app, { compact: true });
    this.chosen = new Set(held);
  }

  protected dialogTitle(): string {
    return t('rest_days.weekly_title');
  }

  protected renderDialog(): void {
    const { contentEl } = this;
    contentEl.createEl('p', { cls: 'setting-item-description', text: t('rest_days.weekly_desc') });
    const list = pickList(contentEl, { plain: true });
    for (const { day, name } of this.days) {
      pickRow(list, {
        label: name,
        checked: this.chosen.has(day),
        key: day,
        onChange: (on) => (on ? this.chosen.add(day) : this.chosen.delete(day)),
      });
    }
    const row = actionRow(this.footer());
    actionButton(row, { label: t('action.cancel'), onClick: () => this.close() });
    actionButton(row, {
      label: t('action.save'),
      cta: true,
      onClick: () => {
        this.close();
        this.onSave(this.days.filter((d) => this.chosen.has(d.day)).map((d) => d.day));
      },
    });
  }
}
