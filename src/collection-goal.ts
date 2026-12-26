// The collection dialog's Reading goal tab: a date to finish the collection's books by, the first day books read
// count from, and Clear. Shown for title collections while reading history is on. Kept apart from the dialog, which
// is about filters and arrangement. See docs/design/reading-streaks-and-goals.md, Reading lists.

import { Setting } from 'obsidian';
import { actionButton, actionRow, asDateField } from './controls';
import { t } from './i18n';
import { localDate } from './reading-history';
import { type ReadingGoal, validGoal } from './reading-lists';

/** The two dates as the tab edits them. Empty strings mean not set. */
export interface GoalDraft {
  from: string;
  by: string;
}

/** A draft from a collection's goal. */
export const goalDraft = (goal: ReadingGoal | undefined): GoalDraft => ({ from: goal?.from ?? '', by: goal?.by ?? '' });

/**
 * What the dialog saves for the draft: the goal, `undefined` when both dates are empty, or null when they don't make
 * a goal, which the dialog refuses with a notice.
 */
export function goalToSave(draft: GoalDraft, now = Date.now()): ReadingGoal | undefined | null {
  if (!draft.from && !draft.by) return undefined;
  return validGoal(draft.from, draft.by, localDate(now));
}

/** Draw the tab into `body`. `redraw` draws it again, after Clear. */
export function renderGoalTab(body: HTMLElement, draft: GoalDraft, redraw: () => void): void {
  body.createEl('p', { cls: 'setting-item-description', text: t('library_page.goal_desc') });
  const date = (name: string, desc: string, key: keyof GoalDraft) =>
    new Setting(body)
      .setName(name)
      .setDesc(desc)
      .addText((text) => {
        asDateField(text);
        text.inputEl.dataset.orbisGoal = key;
        text.setValue(draft[key]).onChange((v) => (draft[key] = v));
      });
  date(t('library_page.goal_by'), t('library_page.goal_by_desc'), 'by');
  date(t('library_page.goal_from'), t('library_page.goal_from_desc'), 'from');
  if (!draft.from && !draft.by) return;
  // The last thing in the tab's body, below the dates: Save and Cancel are the dialog's own footer.
  actionButton(actionRow(body, { placement: 'content' }), {
    label: t('action.clear'),
    onClick: () => {
      draft.from = '';
      draft.by = '';
      redraw();
    },
  });
}
