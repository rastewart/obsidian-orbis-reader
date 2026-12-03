// The Navigator's Recall list tab: the open book's entries.
//
// Drawn here and driven by `RecallController`, which holds the list and redraws the tab when it changes. Rows use the
// Saved tab's classes, so they look like its rows and the panel's arrow keys walk them. See
// docs/design/look-up-recall-list.md, Finding the recall list.

import { t } from '../../i18n';
import type { RecallEntry } from '../../recall/recall-entry';
import type { RecallState } from '../../sync/recall';
import { onActivate, setSvgIcon } from '../../ui-utils';
import { inReadingOrder } from '../cfi-sort';

/** What a row and the switch do, given by the controller. */
export interface RecallListActions {
  edit(entry: RecallEntry): void;
  showInBook(entry: RecallEntry): void;
  remove(entry: RecallEntry): void;
}

/** A crosshair: go to the place in the book. */
const SHOW_IN_BOOK_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>';

/** How much of a long entry or line a row shows. */
const ROW_CHARS = 100;

function clip(text: string): string {
  return text.length > ROW_CHARS ? `${text.slice(0, ROW_CHARS)}…` : text;
}

/** The entries in the order the tab lists them, the order they appear in the book, as the Annotations tab's are. */
export function listOrder(entries: readonly RecallEntry[]): RecallEntry[] {
  return inReadingOrder(entries, (e) => e.source.cfiRange);
}

/**
 * The line under an entry: its question for a passage, or its first definition for a word. When it has neither, what
 * it lacks, since without it the entry is not reviewed.
 */
export function rowDetail(entry: RecallEntry): { text: string; missing: boolean } {
  if (entry.kind === 'passage') {
    return entry.question
      ? { text: entry.question, missing: false }
      : { text: t('recall.needs_question'), missing: true };
  }
  const first = entry.senses[0];
  if (first) return { text: first.pos ? `${first.pos} · ${first.text}` : first.text, missing: false };
  if (entry.notes) return { text: entry.notes, missing: false };
  return { text: t('recall.needs_definition'), missing: true };
}

/** Draw the tab into `pane`, replacing what was there. */
export function renderRecallList(pane: HTMLElement, state: RecallState, actions: RecallListActions): void {
  pane.empty();

  if (!state.entries.length) {
    pane.createDiv({ cls: 'orbis-saved-empty', text: t('recall.list_empty') });
    return;
  }

  for (const entry of listOrder(state.entries)) {
    const row = pane.createDiv({ cls: 'orbis-saved-item' });
    const main = row.createDiv({ cls: 'orbis-saved-item-main' });
    main.createDiv({ cls: 'orbis-saved-item-label', text: clip(entry.text) });
    const detail = rowDetail(entry);
    main.createDiv({
      cls: detail.missing ? 'orbis-recall-missing' : 'orbis-saved-item-excerpt',
      text: clip(detail.text),
    });

    const go = row.createEl('button', { cls: 'orbis-saved-del orbis-recall-go' });
    setSvgIcon(go, SHOW_IN_BOOK_SVG);
    go.setAttribute('aria-label', t('recall.show_in_book'));
    go.addEventListener('click', (e) => {
      e.stopPropagation();
      actions.showInBook(entry);
    });
    const del = row.createEl('button', { cls: 'orbis-saved-del', text: '×' });
    del.setAttribute('aria-label', t('action.delete'));
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      actions.remove(entry);
    });
    // The row itself opens the entry, the action a reader most often wants from the list: adding a question, or
    // choosing definitions. No `aria-label` on it, which Obsidian would show as a tooltip. The row's text names it.
    onActivate(row, () => actions.edit(entry));
  }
}
