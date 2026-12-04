// The **Recall** button on the marks bar and in Note View: the recall list's glyph, tinted when the text is an entry
// or has entries in it, as Look-up's button is when the word is already in the list.
//
// See docs/design/look-up-recall-list.md, Showing entries in the book.

import { t } from '../../i18n';
import { setSvgIcon } from '../../ui-utils';
import type { RecallAtMark } from './RecallController';
import { RECALL_GLYPH } from './recall-glyph';

/** What the button asks of the reader. See `RecallController.recallAt` and `pressRecall`. */
export interface RecallButtonHost {
  recallAt(cfiRange: string, text: string): RecallAtMark;
  pressRecall(cfiRange: string, text: string, anchor: DOMRect, onLeft?: () => void): void;
}

/**
 * Make `button` a Recall button, for the mark or note `target` gives when it is pressed, or nothing when there is none.
 * `before` runs first, to put the bar away. `onLeft` runs when the reader goes into the book from an entry. Its label
 * and tint come from `paintRecallButton`.
 */
export function makeRecallButton(
  button: HTMLElement,
  host: RecallButtonHost,
  target: () => { cfiRange: string; text: string } | null,
  opts: { before?: () => void; onLeft?: () => void } = {}
): void {
  button.addClass('orbis-recall-btn');
  setSvgIcon(button, RECALL_GLYPH);
  // Pressing it does not take the selection away first, as the bar's other buttons do not.
  button.addEventListener('mousedown', (e) => e.preventDefault());
  button.addEventListener('click', () => {
    const at = target();
    if (!at) return;
    const anchor = button.getBoundingClientRect();
    opts.before?.();
    host.pressRecall(at.cfiRange, at.text, anchor, opts.onLeft);
  });
}

/** Tint the button, and say what a press does, for what the recall list holds at the text. */
export function paintRecallButton(button: HTMLElement, at: RecallAtMark): void {
  button.toggleClass('is-set', !!at.own || at.inside.length > 0);
  const tip = at.inside.length
    ? 'recall.button_inside_tip'
    : at.own
      ? 'recall.button_open_tip'
      : 'recall.button_add_tip';
  button.setAttribute('aria-label', t(tip));
}
