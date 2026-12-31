// Moves the text up by itself in Scrolled mode, from auto-scroll's Play until something ends it.
//
// **It scrolls a little on every frame.** An iPhone scrolls by whole pixels only, though its screen shows finer steps.
// There the part of a pixel left over moves the whole page instead, or the text would go in jerks. That shift stays as it
// is while a finger has the text: taking it off rebuilds the layers under the finger, and an iPhone then drops the drag.
//
// **Anything else that scrolls the text goes first**: a drag and the glide after it, a wheel, a page key, a jump to
// another place, and foliate's own scroll when the text's height changes. Each leaves the text somewhere this didn't
// put it. It carries on from there once the text is still.
//
// **It reports the place every few seconds.** foliate does that a quarter of a second after scrolling stops, so the
// progress, the place saved and the pages read would otherwise stand still for as long as the text moves. The place
// reported is also what foliate keeps in view when the text's height changes.

import { pixelsAWord, wordsIn } from './auto-scroll-speed';
import { lineHeight } from './page-keys';
import type { ScrolledRenderer } from './scrolled-end';

/** What is used of foliate's paginator. */
export type ScrollingRenderer = HTMLElement &
  ScrolledRenderer & {
    /** Where it has scrolled to. Below 0 in a book set in vertical lines, which goes from right to left. */
    containerPosition: number;
    readonly scrollProp: string;
    next(distance: number): Promise<void>;
  };

/** Why the text stopped: the end of the section is in view, it was left, words were selected, or `mayGoOn` said no. */
type Ending = 'end' | 'left' | 'selection' | 'stopped';

/** Whether the text can move: it waits for what is over the book for a moment, and stops for anything else. */
export type MayGoOn = 'yes' | 'wait' | 'no';

interface MoverCalls {
  /** Words a minute, asked on every frame. */
  wpm(): number;
  /** The share of that speed for the text, asked on every frame. The reading ruler's band can take some of it. */
  pace(): number;
  /** The height of the text still to read when the text stops at the end, if that isn't all of it in view. */
  unread(): number | undefined;
  /** Asked at the start, when only `wait` counts, and then a few times a second. */
  mayGoOn(): MayGoOn;
  /** The furthest down it can scroll, if that isn't the section's end: the Next section button is after it. */
  furthest(): number | undefined;
  /** The place was reported, or would have been: near the end of the section it isn't. */
  reported(): void;
  /** `screenMs`: at the end, how long the text in view takes to read, at the speed it went. */
  ended(why: Ending, screenMs: number): void;
}

const REPORT_MS = 3000;
const CHECK_MS = 250;
/** It waits no longer than this, since the screen stays on for as long as it does. */
const LONGEST_WAIT_MS = 60_000;
/** How long the text has to be still, after something else scrolled it. */
const STILL_MS = 250;
/** And after a finger lifts, which may be back for another swipe. */
const LIFTED_MS = 600;
/** Further than this from where it was put, something else scrolled it. */
const MOVED_PX = 1;
/** A late frame moves the text no further than this much time would. */
const LONGEST_FRAME_MS = 100;
/** foliate's own: this close to the end, the next page is the next section. */
const END_PX = 2;
/** At the end for this long, it ends. A section that has just opened can still get taller, as its pictures load. */
const AT_END_MS = 400;

/** How far the text can still scroll. */
const leftToScroll = (r: ScrolledRenderer): number => (r.viewSize ?? 0) - (r.size ?? 0) - (r.start ?? 0);

/** Whether the end of the section is in view, so that the next page is the next section. */
export const atSectionEnd = (r: ScrolledRenderer): boolean => leftToScroll(r) <= END_PX;

export class TextMover {
  private readonly win: Window;
  private readonly words: number;
  /** -1 for vertical lines. */
  private readonly sign: 1 | -1;
  private readonly wholePixels: boolean;
  /** How far down the section the text should be. */
  private at: number;
  /** Where scrolling there left it, and the part of a pixel it fell short, where the page is shifted by that. */
  private put: number;
  private shift = 0;
  private frame: number;
  private last: number;
  private stillAt = 0;
  private held = false;
  private checkedAt: number;
  private reportedAt: number;
  private waitingSince: number | null = null;
  /** Since when there has been nothing left to scroll. */
  private endSince: number | null = null;
  private perWord = { viewSize: -1, px: 0 };

  constructor(
    private readonly renderer: ScrollingRenderer,
    private readonly doc: Document,
    private readonly calls: MoverCalls
  ) {
    this.win = renderer.win;
    this.words = wordsIn(doc.body.textContent ?? '');
    this.sign = renderer.scrollProp === 'scrollLeft' ? -1 : 1;
    this.put = renderer.start ?? 0;
    this.at = this.put;
    this.wholePixels = this.scrollsByWholePixels();
    this.last = this.checkedAt = this.reportedAt = this.win.performance.now();
    // On a phone the palette that started it is still sliding away. Without this the text would move, stop and go on.
    if (calls.mayGoOn() === 'wait') this.waitingSince = this.last;
    this.frame = this.win.requestAnimationFrame(this.step);
  }

  /** A finger is on the page, or was. The text waits for it. */
  hold(on: boolean): void {
    this.held = on;
    if (!on) this.stillAt = this.win.performance.now() + LIFTED_MS;
  }

  stop(): void {
    this.win.cancelAnimationFrame(this.frame);
    this.renderer.style.removeProperty('transform');
  }

  private end(why: Ending): void {
    this.stop();
    this.calls.ended(why, why === 'end' ? this.screenMs() : 0);
  }

  /** How long the text in view takes to read. Not for a book that has closed, which has no size to ask for. */
  private screenMs(): number {
    const { viewSize = 0, size = 0 } = this.renderer;
    return Math.min(this.calls.unread() ?? size, viewSize) / this.pixelsAMs();
  }

  private readonly step = (now: number): void => {
    const { renderer, doc } = this;
    // Another section took this one's place, or the book closed.
    if (!renderer.isConnected || !doc.defaultView) {
      this.end('left');
      return;
    }
    this.frame = this.win.requestAnimationFrame(this.step);
    const passed = Math.min(Math.max(0, now - this.last), LONGEST_FRAME_MS);
    this.last = now;
    if (doc.getSelection()?.type === 'Range') {
      this.end('selection');
      return;
    }
    if (this.hasToStop(now)) {
      this.end('stopped');
      return;
    }
    // Not scrolled for the one frame in which a change of font or theme is taken up.
    if (!renderer.scrolled || !renderer.size || this.waits(now)) return;
    const { viewSize = 0, size } = renderer;
    const furthest = Math.max(0, this.calls.furthest() ?? viewSize - size);
    this.at = Math.min(this.at + this.pixelsAMs() * this.calls.pace() * passed, furthest);
    this.scrollTo(this.at);
    if (now - this.reportedAt >= REPORT_MS) this.report(now);
    this.endSince = this.at < furthest ? null : (this.endSince ?? now);
    if (this.endSince !== null && now - this.endSince >= AT_END_MS) this.end('end');
  };

  private hasToStop(now: number): boolean {
    if (now - this.checkedAt < CHECK_MS) return false;
    this.checkedAt = now;
    const may = this.calls.mayGoOn();
    this.waitingSince = may === 'wait' ? (this.waitingSince ?? now) : null;
    return may === 'no' || now - (this.waitingSince ?? now) > LONGEST_WAIT_MS;
  }

  private pixelsAMs(): number {
    return (this.pixelsAWord() * this.calls.wpm()) / 60_000;
  }

  /**
   * Whether something else has the text: the command palette, a finger, or whatever scrolled it since the last frame.
   */
  private waits(now: number): boolean {
    const start = this.renderer.start ?? 0;
    if (Math.abs(start - this.put) > MOVED_PX) {
      this.put = start;
      this.at = start + this.shift;
      this.stillAt = Math.max(this.stillAt, now + STILL_MS);
      this.reportedAt = 0; // report the new place as soon as the text goes on
    }
    return this.waitingSince !== null || this.held || now < this.stillAt;
  }

  private scrollTo(to: number): void {
    const { renderer, sign } = this;
    renderer.containerPosition = sign * to;
    this.put = renderer.start ?? 0;
    if (!this.wholePixels) return;
    this.shift = to - this.put;
    renderer.style.transform = sign < 0 ? `translateX(${this.shift}px)` : `translateY(${-this.shift}px)`;
  }

  /**
   * foliate reports the place on a page turn, so turn one of next to nothing. After a turn that doesn't slide it takes
   * no other for 100 ms, which would lose a page key or a jump made then. It asks which kind it was once the turn is
   * done, by the `animated` attribute.
   */
  private report(now: number): void {
    const { renderer } = this;
    this.reportedAt = now;
    if (!atSectionEnd(renderer)) {
      const turned = renderer.next(0.01);
      renderer.setAttribute('animated', '');
      const done = () => renderer.removeAttribute('animated');
      void turned.then(done, done);
      this.put = renderer.start ?? 0;
    }
    this.calls.reported();
  }

  /** Measured again when the section's height changes: the window, the text size, a picture that has loaded. */
  private pixelsAWord(): number {
    const viewSize = Math.round(this.renderer.viewSize ?? 0);
    if (viewSize !== this.perWord.viewSize) {
      const line = lineHeight(this.doc, this.renderer);
      this.perWord = { viewSize, px: pixelsAWord(viewSize - this.picturesHeight(line), this.words, line) };
    }
    return this.perWord.px;
  }

  /** The height that pictures take from the text: the large ones, with no text beside them. */
  private picturesHeight(line: number): number {
    const wide = this.doc.documentElement.clientWidth / 2;
    let sum = 0;
    for (const picture of this.doc.querySelectorAll('img, svg, video')) {
      const { width, height } = picture.getBoundingClientRect();
      if (width > wide && height > 3 * line) sum += height;
    }
    return sum;
  }

  private scrollsByWholePixels(): boolean {
    const { renderer, sign } = this;
    if (this.win.devicePixelRatio <= 1 || (renderer.viewSize ?? 0) - (renderer.size ?? 0) <= END_PX) return false;
    const was = renderer.containerPosition;
    // Above where the text is: at the end of the section, the browser stops at the end, which can be a whole pixel on
    // any screen.
    renderer.containerPosition = sign * (Math.max(0, Math.floor(this.put) - 1) + 0.5);
    const whole = Number.isInteger(renderer.containerPosition);
    renderer.containerPosition = was;
    return whole;
  }
}
