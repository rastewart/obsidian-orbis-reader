// The reading ruler's handle: dragged, it moves the ruler up or down the page. See docs/design/reading-ruler.md.
//
// It's beside the text and not on it, where the page has room for the arrows. So it covers no word, link or scrollbar.

import { t } from '../i18n';
import { ignoreObsidianSwipe, setSvgIcon } from '../ui-utils';
import { RULER_HANDLE_GLYPH } from './toolbar-icons';

interface HandleMoves {
  /** It's `by` pixels from where it was picked up. */
  dragged(by: number): void;
  /** It was let go of after a drag. Not `kept` when the system took the touch. */
  dropped(kept: boolean): void;
  /** An arrow key moved it by a line. */
  stepped(lines: 1 | -1): void;
}

/** Less than this is a hand that isn't still, not a drag. */
const LEAST_DRAG = 3;

export function buildRulerHandle(parent: HTMLElement, on: HandleMoves): HTMLElement {
  const handle = parent.createDiv({
    cls: 'orbis-reading-ruler-handle',
    attr: {
      role: 'slider',
      tabindex: '0',
      'aria-label': t('reading_ruler.move'),
      'aria-orientation': 'vertical',
      'aria-valuemin': '0',
      'aria-valuemax': '100',
    },
  });
  setSvgIcon(handle, RULER_HANDLE_GLYPH);
  ignoreObsidianSwipe(handle);

  let from: number | null = null;
  let moved = false;
  handle.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    e.preventDefault(); // the keyboard stays on the book
    handle.setPointerCapture(e.pointerId);
    from = e.clientY;
    moved = false;
  });
  handle.addEventListener('pointermove', (e) => {
    if (from === null) return;
    moved ||= Math.abs(e.clientY - from) >= LEAST_DRAG;
    if (!moved) return;
    handle.addClass('is-dragged');
    on.dragged(e.clientY - from);
  });
  const end = (kept: boolean) => {
    if (from === null) return;
    from = null;
    handle.removeClass('is-dragged');
    if (moved) on.dropped(kept);
  };
  handle.addEventListener('pointerup', () => end(true));
  handle.addEventListener('pointercancel', () => end(false));
  handle.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    e.stopPropagation(); // or it would scroll the book too
    on.stepped(e.key === 'ArrowDown' ? 1 : -1);
  });
  return handle;
}
