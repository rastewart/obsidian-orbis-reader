// The Next section button, after the last line of a section in Scrolled mode. foliate shows one section at a time there,
// and nothing else says that the text goes on. See docs/design/auto-scroll.md.
//
// **It's in foliate's scroller, after the section, and not part of it.** So it moves with the text, a swipe or a wheel
// that starts on it scrolls, and no place, highlight or search in the book can count it. The section keeps its height
// too, which is what foliate measures the place by. foliate has no opening for this: the scroller is found from the
// section's frame, and styles.css reaches the button as a `::part`.

import { t } from '../i18n';
import type { RawSection } from './foliate-view';
import { sectionAfter } from './section-steps';
import type { ScrollingRenderer } from './text-mover';

/** The name styles.css knows it by. */
const PART = 'orbis-next-section';

interface NextSectionHost {
  sections(): RawSection[];
  /** Go on into the next section. The end of this one is in view. */
  pressed(): void;
}

export class NextSectionButton {
  private renderer: ScrollingRenderer | null = null;
  private button: HTMLButtonElement | null = null;
  /** What foliate scrolls: the section and, after it, the button. */
  private scroller: HTMLElement | null = null;
  private watch: MutationObserver | null = null;
  private index = -1;

  constructor(private readonly host: NextSectionHost) {}

  /**
   * Before the first section loads. foliate reports a place after every layout, so this also runs after a change of
   * mode.
   */
  follow(renderer: HTMLElement): void {
    this.renderer = renderer as ScrollingRenderer;
    renderer.addEventListener('load', (e) => {
      const { doc, index } = (e as CustomEvent<{ doc: Document; index: number }>).detail;
      this.index = index;
      this.inScrollerOf(doc);
      this.place();
    });
    renderer.addEventListener('relocate', () => this.place());
  }

  /** Whether the book goes on after this section. */
  goesOn(): boolean {
    return sectionAfter(this.host.sections(), this.index) !== null;
  }

  /** The furthest down the text and the button scroll, or undefined with no button there. */
  furthest(): number | undefined {
    const { scroller, button } = this;
    return scroller && button?.isConnected ? scroller.scrollHeight - scroller.clientHeight : undefined;
  }

  /** Where the button is on the screen, or null with none there. */
  box(): DOMRect | null {
    return this.button?.isConnected ? this.button.getBoundingClientRect() : null;
  }

  /** Whether a point on the screen is on it. Its events come from the book's element, as the scroller is closed off. */
  isAt(x: number, y: number): boolean {
    const box = this.box();
    return !!box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  }

  private inScrollerOf(doc: Document): void {
    const scroller = doc.defaultView?.frameElement?.parentElement?.parentElement ?? null;
    if (scroller === this.scroller) return;
    this.watch?.disconnect();
    this.button?.remove();
    this.button = null;
    this.scroller = scroller;
    if (!scroller) return;
    // The next section's element goes in after the button, and loads for a moment. The button would show at the top.
    this.watch = new MutationObserver(() => {
      if (this.button?.nextElementSibling) this.button.remove();
    });
    this.watch.observe(scroller, { childList: true });
  }

  /** Put it after the section, or take it away: in Paged mode, at the end of the book, and for vertical lines. */
  private place(): void {
    const { renderer, scroller } = this;
    if (!renderer || !scroller) return;
    // Vertical lines go on to the left, where a button after the section wouldn't be.
    if (!renderer.scrolled || renderer.scrollProp === 'scrollLeft' || !this.goesOn()) {
      this.button?.remove();
      return;
    }
    this.button ??= this.build(renderer, scroller);
    if (scroller.lastElementChild !== this.button) scroller.appendChild(this.button);
  }

  private build(renderer: HTMLElement, scroller: HTMLElement): HTMLButtonElement {
    const parts = renderer.getAttribute('exportparts');
    renderer.setAttribute('exportparts', parts ? `${parts},${PART}` : PART);
    // Out of the tab order, as the page arrows are: the keys that turn the page do the same.
    const button = scroller.createEl('button', {
      text: t('reader.next_section'),
      attr: { part: PART, tabindex: '-1' },
    });
    button.addEventListener('click', (e) => {
      e.stopPropagation();
      // It shows a little before the section's end is in view, where foliate would only scroll the rest.
      scroller.scrollTop = scroller.scrollHeight;
      this.host.pressed();
    });
    return button;
  }

  /** The book closes. */
  dispose(): void {
    this.watch?.disconnect();
    this.watch = null;
    this.button?.remove();
    this.renderer = this.button = this.scroller = null;
    this.index = -1;
  }
}
