// One row of the review's Select entries list: the entry's checkbox, its text, cut as the Recall list tab cuts it, a
// passage's question under it, the line that says where it stands, and Open entry beside the row. The list around
// it, and what is checked, are `paintChoose` in RecallReviewDialog.ts. See docs/design/look-up-recall-list.md,
// Reviewing when the reader likes.

import { setIcon } from 'obsidian';
import { t } from '../../i18n';
import { type CardRules, nextCard } from '../../recall/cards';
import type { RecallEntry, RecallReview } from '../../recall/recall-entry';
import { statusOf } from '../../recall/schedule';
import { clip, rowDetail } from './RecallListPane';
import { CARD_NAMES } from './recall-fields';
import { rowStatus, statusLines } from './review-status';

export interface SelectEntryRow {
  /** Is the entry checked as the row is drawn? */
  checked: boolean;
  /** The checkbox was checked or unchecked. */
  onCheck(on: boolean): void;
  /** **Open entry** was selected. */
  onOpen(): void;
}

/** Draw `entry`'s row in `container`. Gives back its checkbox. */
export function drawSelectEntryRow(
  container: HTMLElement,
  entry: RecallEntry,
  reviews: readonly RecallReview[],
  rules: CardRules,
  spec: SelectEntryRow
): HTMLInputElement {
  // The row checks its entry, the whole of it a target. Beside it, outside it so it does not check, the ⓘ that opens
  // the entry view, as the Recall list tab's rows have.
  const item = container.createDiv({ cls: 'orbis-recall-choose-item' });
  const row = item.createEl('label', { cls: 'orbis-recall-choose-row' });
  const input = row.createEl('input', { type: 'checkbox' });
  input.checked = spec.checked;
  input.addEventListener('change', () => spec.onCheck(input.checked));
  const text = row.createDiv({ cls: 'orbis-recall-choose-text' });
  // A long passage cut where the tab cuts it. Its ⓘ shows the whole of it.
  text.createDiv({ cls: 'orbis-recall-choose-entry', text: clip(entry.text) });
  // For a passage, its question under it, or how many words are hidden when it has none, as the tab's row has it,
  // since passages from one chapter can begin alike.
  if (entry.kind === 'passage') {
    const detail = rowDetail(entry);
    if (!detail.missing) text.createDiv({ cls: 'orbis-recall-choose-detail', text: clip(detail.text) });
  }
  // Under it, when it is due, when it was last reviewed and how often it comes back, as the card's top line says them,
  // then the card it shows next, named as that. They wrap on a narrow screen.
  const status = statusOf(entry.id, reviews, Date.now());
  const due = status.lastDaysAgo !== null && status.dueIn <= 0;
  const meta = text.createDiv({ cls: 'orbis-recall-choose-meta' });
  meta.createSpan({ cls: due ? 'orbis-recall-status is-due' : 'orbis-recall-status', text: rowStatus(status) });
  for (const line of statusLines(status)) meta.createSpan({ text: line });
  const card = nextCard(entry, reviews, rules);
  if (card) meta.createSpan({ text: t('recall.next_card', { card: t(CARD_NAMES[card]) }) });
  const open = item.createEl('button', {
    cls: 'orbis-recall-choose-open',
    attr: { type: 'button', 'aria-label': t('recall.open_entry_tip') },
  });
  // Keyed by the entry, so the keyboard comes back to it when the editor closes over a list drawn again.
  open.dataset.orbisFocus = selectEntryFocusKey(entry.id);
  setIcon(open, 'info');
  open.addEventListener('click', () => spec.onOpen());
  return input;
}

/** The `data-orbis-focus` of an entry's **Open entry**, which the list finds again after it is drawn again. */
export function selectEntryFocusKey(id: string): string {
  return `recall-entry:${id}`;
}
