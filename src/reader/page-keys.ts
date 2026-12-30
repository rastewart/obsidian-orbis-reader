// A page forward or back, by key or command: Space, Page Up and Page Down, the left and right arrows, *Go to next page*.
//
// In Paged mode it's foliate's own turn. In Scrolled mode foliate moves a whole screen at once. Nothing just read stays
// in view, a line cut off at the bottom is cut off at the top as well, and nothing shows how far the text went. So
// there the last two lines stay, and the text slides.

import { asksForLessMotion } from '../page-turn';
import type { FoliateViewEl } from './foliate-view';
import type { ScrolledRenderer } from './scrolled-end';

type Direction = 1 | -1;

const LINES_KEPT = 2;
/** The most of a screen that stays, for large text on a short one. */
const MOST_KEPT = 0.25;

/** How far a page goes in Scrolled mode, with `seen` pixels of text in view and lines `line` high. */
export function scrolledPage(seen: number, line: number): number {
  return seen - Math.min(LINES_KEPT * line, MOST_KEPT * seen);
}

/** How much of the text's height is in view: outside Focus mode, an open search or Listen bar covers the top of it. */
function heightInView(view: FoliateViewEl): number {
  const { renderer } = view;
  const size = renderer.size ?? 0;
  // From the view, as the renderer is in its shadow root.
  const bars = view.closest('.orbis-host')?.querySelector('.orbis-overlay-container');
  if (!bars) return size;
  const top = renderer.getBoundingClientRect().bottom - size;
  return size - Math.max(0, bars.getBoundingClientRect().bottom - top);
}

/**
 * Whether the section's top is in view. It can open a little way down: foliate puts its first line at a margin from the
 * top, with whatever blank the book has above that out of view.
 */
function topInView(renderer: ScrolledRenderer & HTMLElement, doc: Document | undefined): boolean {
  const frame = doc?.defaultView?.frameElement;
  if (!frame) return false;
  return frame.getBoundingClientRect().top >= renderer.getBoundingClientRect().bottom - (renderer.size ?? 0);
}

/** The height of a line of the paragraph at the bottom of the screen. */
export function lineHeight(doc: Document | undefined, renderer: ScrolledRenderer): number {
  if (!doc) return 0;
  const end = (renderer.start ?? 0) + (renderer.size ?? 0);
  const cut = [...doc.querySelectorAll('p')].find((p) => p.getBoundingClientRect().bottom >= end);
  const style = doc.defaultView?.getComputedStyle(cut ?? doc.body);
  return Number.parseFloat(style?.lineHeight ?? '') || Number.parseFloat(style?.fontSize ?? '') * 1.5 || 0;
}

export class PageKeys {
  private sliding = false;
  /** A press made while the text slides. foliate would drop it. */
  private waiting: Direction | null = null;

  /** `currentDoc` finds the section on screen, and `key` is the key pressed, if it was one. */
  async turn(
    view: FoliateViewEl | null,
    currentDoc: () => Document | undefined,
    direction: Direction,
    key?: Pick<KeyboardEvent, 'key' | 'repeat'>
  ): Promise<void> {
    if (!view) return;
    if (!view.renderer.scrolled) return direction === 1 ? view.next() : view.prev();
    // Space goes once however long it's held: pressed a moment too long, it went three screens.
    if (key?.repeat && (key.key === ' ' || this.sliding)) return;
    if (this.sliding) {
      this.waiting = direction;
      return;
    }
    this.sliding = true;
    this.waiting = null;
    try {
      await this.slide(view, currentDoc(), direction);
    } finally {
      this.sliding = false;
    }
    const next = this.waiting;
    if (next && view.isConnected) await this.turn(view, currentDoc, next);
  }

  /** foliate slides while its paginator has the `animated` attribute, which Scrolled mode otherwise goes without. */
  private async slide(view: FoliateViewEl, doc: Document | undefined, direction: Direction): Promise<void> {
    const { renderer } = view;
    // Or the first press back would only take in that blank, and it took a second one to get to the section before.
    if (direction === -1 && (renderer.containerPosition ?? 0) > 0 && topInView(renderer, doc))
      renderer.containerPosition = 0;
    const distance = scrolledPage(heightInView(view), lineHeight(doc, renderer)) || undefined;
    renderer.toggleAttribute('animated', !asksForLessMotion(renderer));
    try {
      await (direction === 1 ? view.next(distance) : view.prev(distance));
    } finally {
      // Changed to Paged mode meanwhile, the attribute is the Page turn setting's.
      if (renderer.scrolled) renderer.removeAttribute('animated');
    }
  }
}
