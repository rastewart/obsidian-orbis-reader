// The short menu the **Recall** button on a mark or a note opens when the text has entries in it: each of them, then
// the text's own entry, to open or add.
//
// A small dialog anchored to the button, as the marks bar's list of marks is, rather than an Obsidian menu, which sits
// below Orbis's dialogs and focus mode and would open behind Note View. Its rows are that list's rows. See
// docs/design/look-up-recall-list.md, Showing entries in the book.

import { t } from '../../i18n';
import type { RecallEntry } from '../../recall/recall-entry';
import { createOrbisPopup, type OrbisPopupHost } from '../../ui-utils';
import { rowDetail } from './RecallListPane';
import { RECALL_GLYPH } from './recall-glyph';

export interface RecallMenuChoices {
  /** The entries inside the text, in the order they come in the book. */
  inside: readonly RecallEntry[];
  open(entry: RecallEntry): void;
  /** The last row: open the text's own entry, or add it. */
  last: { label: string; run(): void };
}

/** How much of an entry a row shows. */
const ROW_CHARS = 60;

const clip = (text: string): string => (text.length > ROW_CHARS ? `${text.slice(0, ROW_CHARS)}…` : text);

/** Open the menu by `anchorRect`, the button it came from. */
export function openRecallMenu(host: OrbisPopupHost, anchorRect: DOMRect, choices: RecallMenuChoices): void {
  const { popupEl, close } = createOrbisPopup(host, {
    title: t('recall.button'),
    icon: RECALL_GLYPH,
    dismissOnOutsideClick: true,
    // No text field, so no keyboard to leave room for, as the list of marks has it.
    lockMobileHeights: false,
    mobileWidthPct: 0.9,
    mobileMaxWidth: 420,
    desktopWidth: '320px',
    anchorRect,
  });
  const list = popupEl.createDiv({ cls: 'orbis-mark-pick-list' });
  /** A row that closes the menu, then does `run`. */
  const row = (label: string, detail: string | null, run: () => void): HTMLElement => {
    const button = list.createEl('button', { cls: 'orbis-mark-pick-row' });
    const text = button.createDiv({ cls: 'orbis-mark-pick-text' });
    text.createDiv({ cls: 'orbis-mark-pick-name', text: label });
    if (detail) text.createDiv({ cls: 'orbis-mark-pick-sub', text: clip(detail) });
    button.addEventListener('click', () => {
      close();
      run();
    });
    return button;
  };
  // Each entry with the line the Recall list tab gives it, its first definition or its question.
  const first = choices.inside.map((entry) =>
    row(clip(entry.text), rowDetail(entry).text, () => choices.open(entry))
  )[0];
  list.createDiv({ cls: 'orbis-recall-menu-rule' });
  row(choices.last.label, null, () => choices.last.run());

  // Up and down walk the rows, as in the list of marks.
  list.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const rows = Array.from(list.querySelectorAll<HTMLElement>('button'));
    const at = rows.indexOf(activeDocument.activeElement as HTMLElement);
    const next = rows[(at + (e.key === 'ArrowDown' ? 1 : rows.length - 1)) % rows.length];
    e.preventDefault();
    next?.focus();
  });
  // The first entry takes focus, so the keyboard is in the list. Deferred, as the dialog takes focus as it opens.
  window.setTimeout(() => first?.focus(), 0);
}
