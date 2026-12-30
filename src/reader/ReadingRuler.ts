// The reading ruler: a band of one or a few lines stays clear in Scrolled mode, and the rest of the page is dimmed. See
// docs/design/reading-ruler.md. Where the band goes is worked out in `ruler-place.ts`.
//
// **It's drawn over the book, in a layer of Orbis's own.** Nothing in the book's text changes, and a touch, a click or
// a wheel goes through it to the page. Only its handle, beside the text, takes any (`ruler-handle.ts`).
//
// It is measured when the text is still, which foliate reports, and while the text moves only the band's place is
// worked out again. The section's layout is the same until the next report.

import { Notice } from 'obsidian';
import { deviceSetting, setDeviceSetting } from '../device-settings';
import { t } from '../i18n';
import { setSvgIcon } from '../ui-utils';
import type { NextSectionButton } from './NextSectionButton';
import { lineHeight } from './page-keys';
import type { ReaderContext } from './ReaderContext';
import { buildRulerHandle } from './ruler-handle';
import {
  type BandPlace,
  bandPlace,
  closeGap,
  type Extent,
  linesFrom,
  linesWithRoom,
  onPage,
  RULER_DIMMING,
  type RulerLayout,
  rateWithGap,
  restsAt,
  settleRulerDimming,
  settleRulerHandle,
  settleRulerLines,
  settleRulerPlace,
  wholeLines,
} from './ruler-place';
import type { ScrollingRenderer } from './text-mover';
import { READING_RULER_GLYPH } from './toolbar-icons';

/** What the ruler asks of the reader. */
interface RulerHost {
  nextSection: Pick<NextSectionButton, 'furthest' | 'box'>;
  currentSectionDoc(): Document | undefined;
  /** Auto-scroll is moving the text. */
  moving(): boolean;
  /** The reader looks all over the page: for a search's matches, or at the sentence being read aloud. */
  setAside(): boolean;
  /** It was turned on or off: every open book follows. */
  changed(): void;
}

/** A section as it was last laid out, from the top of the layer. */
interface Measured extends RulerLayout {
  doc: Document;
  /** Where the top of the section is, with the text scrolled to the top, and what ends it: the Next section button. */
  origin: number;
  end: number;
  line: number;
  count: number;
}

/** Blank between what is dimmed and the Next section button, which stays clear. */
const ABOVE_BUTTON = 8;
/** More pieces of text than a screen of any book has. */
const MOST_NODES = 600;

const isBlank = (node: Node | null): boolean => !node?.nodeValue?.trim();

function piecesOf(node: Node): Extent[] {
  const range = node.ownerDocument!.createRange();
  range.selectNodeContents(node);
  return Array.from(range.getClientRects()).filter((r) => r.width > 0 && r.height > 0);
}

/** The first line of a section, or its last, as a place on its own page. */
function outermostLine(doc: Document, from: 'start' | 'end'): Extent | null {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  let node = from === 'start' ? walker.nextNode() : walker.lastChild();
  while (node) {
    const pieces = isBlank(node) ? [] : piecesOf(node);
    if (pieces.length) return pieces.at(from === 'start' ? 0 : -1)!;
    node = from === 'start' ? walker.nextNode() : walker.previousNode();
  }
  return null;
}

export class ReadingRuler {
  private button: HTMLButtonElement | null = null;
  private layer: HTMLElement | null = null;
  private handle: HTMLElement | null = null;
  private renderer: ScrollingRenderer | null = null;
  private resized: ResizeObserver | null = null;
  private measured: Measured | null = null;
  /** The text in view, as foliate last reported it. */
  private inView: Range | null = null;
  /** How far the band moved to have whole lines in it when the text was last still. */
  private shift = 0;
  /** How much taller than its own height the band was made for them, and where the text was then. */
  private stretch = { by: 0, at: 0 };
  /** How far the band is from its own place, once the reader has moved it, and where the text was then. */
  private gap = { by: 0, at: 0 };
  /** The band as it's drawn, and its top edge while the reader drags it: now, and as it was picked up. */
  private drawn: Extent = { top: 0, bottom: 0 };
  private held: number | null = null;
  private grabbed: number | null = null;

  constructor(
    private readonly ctx: ReaderContext,
    private readonly host: RulerHost
  ) {}

  get toolbarButton(): HTMLButtonElement | null {
    return this.button;
  }

  buildToolbarButton(container: HTMLElement): void {
    this.button = container.createEl('button', { cls: 'orbis-ctrl-btn' });
    this.button.setAttribute('aria-label', t('toolbar.reading_ruler'));
    setSvgIcon(this.button, READING_RULER_GLYPH);
    this.button.addEventListener('click', () => this.toggle());
    this.showButton();
  }

  /** Build the layer over the book, in the element that holds it. `bars` covers the top of the page. */
  buildLayer(parent: HTMLElement, bars: HTMLElement): void {
    this.layer = parent.createDiv({ cls: 'orbis-reading-ruler' });
    this.layer.createDiv({ cls: 'orbis-reading-ruler-above', attr: { 'aria-hidden': 'true' } });
    this.layer.createDiv({ cls: 'orbis-reading-ruler-below', attr: { 'aria-hidden': 'true' } });
    this.handle = buildRulerHandle(this.layer, {
      dragged: (by) => this.drag(by),
      dropped: (kept) => this.drop(kept),
      stepped: (lines) => this.step(lines),
    });
    this.layer.hide();
    const RO = parent.ownerDocument.defaultView?.ResizeObserver;
    if (!RO) return;
    this.resized = new RO(() => this.settle());
    this.resized.observe(parent);
    this.resized.observe(bars);
  }

  /** Before the first section loads. */
  follow(renderer: HTMLElement): void {
    this.renderer = renderer as ScrollingRenderer;
    renderer.addEventListener('scroll', () => this.move());
    renderer.addEventListener('relocate', (e) => {
      this.inView = (e as CustomEvent<{ range?: Range }>).detail?.range ?? null;
      this.settle();
    });
    // Its text isn't laid out yet. foliate reports the place as soon as it is.
    renderer.addEventListener('load', () => this.hide());
  }

  /** Turn it on or off, or say why it can't be. */
  toggle(): void {
    const { renderer } = this;
    if (!renderer) return;
    // A fixed-layout book has no Scrolled mode, and lines that go down the page would need a band that does too.
    if (renderer.scrolled === undefined || (renderer.scrolled && renderer.scrollProp === 'scrollLeft')) {
      new Notice(t('reading_ruler.not_this_book'));
      return;
    }
    if (this.ctx.flow !== 'scrolled') {
      new Notice(t('reading_ruler.scrolled_only'));
      return;
    }
    const on = !deviceSetting('readingRuler');
    setDeviceSetting('readingRuler', on);
    this.host.changed();
    // In a section too short for a band, nothing on the page shows it.
    if (on && !this.shown()) new Notice(t('reading_ruler.on'));
  }

  /** The handle is `by` pixels from where it was. The band goes with it, and has whole lines once dropped. */
  private drag(by: number): void {
    const { measured, layer } = this;
    if (!measured || !layer) return;
    layer.removeClass('is-settling');
    this.grabbed ??= this.drawn.top;
    this.held = onPage(measured, this.grabbed + by);
    this.draw({ top: this.held, bottom: this.held + measured.band });
  }

  private drop(kept: boolean): void {
    const { held } = this;
    this.held = this.grabbed = null;
    if (kept && held !== null) this.put(held);
    else this.settle();
  }

  private step(lines: number): void {
    const { measured } = this;
    const place = this.place();
    if (measured && place) this.put(onPage(measured, place.top + lines * measured.line));
  }

  /** The reader put the band's top edge at `top`: it stays that far down the page, on this device. */
  private put(top: number): void {
    const { measured } = this;
    if (!measured) return;
    measured.restsAt = restsAt(measured, top);
    const at = this.renderer?.start ?? 0;
    const by = top - (bandPlace(measured, at)?.top ?? top);
    this.gap = { by: Math.abs(by) < 0.5 ? 0 : by, at }; // the share it's kept as isn't exact
    setDeviceSetting('readingRulerPlace', measured.restsAt);
    this.host.changed();
  }

  /** A setting or the reading mode changed, or audio or auto-scroll started or stopped. */
  refresh(): void {
    this.showButton();
    this.settle();
  }

  /**
   * How much of auto-scroll's speed the text goes at. The band takes the rest at the start and the end of a section, so
   * lines go through it at the speed set from the first to the last.
   */
  pace(): number {
    const place = this.shown() ? this.place() : null;
    return place ? 1 / (1 + place.rate) : 1;
  }

  /** The height of the text still to read when auto-scroll stops, if that isn't the whole screen. */
  unread(): number | undefined {
    return this.shown() && !this.gap.by ? this.measured?.band : undefined;
  }

  private shown(): boolean {
    return !!this.layer?.isShown();
  }

  private showButton(): void {
    this.button?.toggleClass('is-active', deviceSetting('readingRuler') && this.ctx.flow === 'scrolled');
  }

  private hide(): void {
    this.measured = this.held = this.grabbed = null;
    this.forgetOffsets();
    this.layer?.hide();
  }

  /** How far the band is from its own place. In another section, auto-scroll can move the text before that is known. */
  private forgetOffsets(): void {
    this.shift = 0;
    this.stretch = { by: 0, at: 0 };
    this.gap = { by: 0, at: 0 };
  }

  /** Whether there is text for it to be over. */
  private isWanted(): boolean {
    const { renderer } = this;
    if (!deviceSetting('readingRuler') || this.host.setAside()) return false;
    return !!renderer?.isConnected && !!renderer.scrolled && renderer.scrollProp === 'scrollTop';
  }

  private place(): BandPlace | null {
    const own = this.measured && bandPlace(this.measured, this.renderer?.start ?? 0);
    return own && { top: own.top + this.gap.by, rate: rateWithGap(own.rate, this.gap.by) };
  }

  /** The text moved, which closes the gap that the reader left between the band and its own place. */
  private closeGap(): void {
    const { measured, gap } = this;
    const at = this.renderer?.start ?? 0;
    const [from, to] = measured && gap.by ? [bandPlace(measured, gap.at), bandPlace(measured, at)] : [];
    this.gap = { by: from && to ? closeGap(gap.by, at - gap.at, to.top - from.top) : 0, at };
  }

  /**
   * The text moved. The band keeps the few pixels it was moved by, or it would jump as the text starts to go. Where its
   * lines were a heading's, or had a blank between them, it gets back to its own height by a pixel for each of the
   * text's.
   */
  private move(): void {
    const { measured, layer } = this;
    this.closeGap();
    const place = this.place();
    if (!measured || !layer || !place || this.held !== null) return;
    layer.removeClass('is-settling');
    const top = Math.max(measured.top, place.top + this.shift);
    const { by, at } = this.stretch;
    const left = Math.max(0, Math.abs(by) - Math.abs((this.renderer?.start ?? 0) - at));
    this.draw({ top, bottom: top + measured.band + Math.sign(by) * left });
  }

  /** The text is still, or was laid out again: measure it, and put whole lines in the band. */
  private settle(): void {
    const { layer, measured: before } = this;
    this.measured = layer && this.isWanted() ? this.measure(layer) : null;
    const { measured } = this;
    // On a page of another size, where the reader put it is somewhere else.
    if (before && measured && (before.top !== measured.top || before.bottom !== measured.bottom)) this.gap.by = 0;
    this.closeGap();
    const place = this.place();
    if (!measured || !layer || !place) {
      this.hide();
      return;
    }
    const wasShown = this.shown();
    const dimming = RULER_DIMMING[settleRulerDimming(deviceSetting('readingRulerDimming'))];
    layer.setCssProps({ '--orbis-ruler-dimming': String(dimming) });
    layer.show();
    this.showHandle(measured);
    if (this.held !== null) return;
    if (this.host.moving()) {
      this.move();
      return;
    }
    const lines = this.linesNear(measured, place);
    this.shift = lines ? lines.top - place.top : 0;
    this.stretch = {
      by: lines ? lines.bottom - lines.top - measured.band : 0,
      at: this.renderer?.start ?? 0,
    };
    layer.toggleClass('is-settling', wasShown);
    this.draw(lines ?? { top: place.top, bottom: place.top + measured.band });
  }

  private showHandle(measured: Measured): void {
    const side = settleRulerHandle(deviceSetting('readingRulerHandle'));
    this.handle?.toggle(side !== 'off');
    this.handle?.toggleClass('is-left', side === 'left');
    // Under the back and forward buttons, which are at the top on the right.
    const page = this.layer?.parentElement;
    const nav = side === 'right' ? page?.querySelector('.orbis-history-nav')?.getBoundingClientRect() : null;
    const under = nav?.height ? nav.bottom - page!.getBoundingClientRect().top : 0;
    this.handle?.setCssProps({ '--orbis-ruler-handle-top': `${under}px`, '--orbis-ruler-line': `${measured.line}px` });
    this.handle?.setAttribute('aria-valuenow', String(Math.round(measured.restsAt * 100)));
  }

  private draw(band: Extent): void {
    this.drawn = band;
    const end = (this.measured?.end ?? 0) - (this.renderer?.start ?? 0);
    this.layer?.setCssProps({
      '--orbis-ruler-top': `${band.top}px`,
      '--orbis-ruler-bottom': `${band.bottom}px`,
      '--orbis-ruler-end': `${Math.max(band.bottom, end)}px`,
    });
  }

  private measure(layer: HTMLElement): Measured | null {
    const { renderer, host } = this;
    const doc = host.currentSectionDoc();
    const frame = doc?.defaultView?.frameElement;
    const parent = layer.parentElement;
    if (!renderer || !doc?.body || !frame || !parent) return null;
    const first = outermostLine(doc, 'start');
    const last = outermostLine(doc, 'end');
    const { size = 0, viewSize = 0, start = 0 } = renderer;
    if (!first || !last || !size) return null;
    const { top: from, left } = parent.getBoundingClientRect();
    // The part that scrolls: in Focus mode, and over a phone's own buttons, the page ends above the renderer's edge.
    const scroller = frame.parentElement?.parentElement;
    const bottom = (scroller ?? renderer).getBoundingClientRect().bottom - from;
    const bars =
      parent.parentElement?.querySelector('.orbis-overlay-container')?.getBoundingClientRect().bottom ?? from;
    const origin = frame.getBoundingClientRect().top - from + start;
    const button = host.nextSection.box();
    const line = lineHeight(doc, renderer);
    const top = Math.max(bottom - size, bars - from);
    const count = linesWithRoom(settleRulerLines(deviceSetting('readingRulerLines')), bottom - top, line);
    const blank = (l: Extent) => Math.max(0, (line - (l.bottom - l.top)) / 2);
    // Over the text only. A scrollbar beside it would be dimmed in part, as if it were text.
    if (scroller) {
      const text = scroller.getBoundingClientRect().left - left;
      layer.setCssProps({ '--orbis-ruler-left': `${text}px`, '--orbis-ruler-width': `${scroller.clientWidth}px` });
    }
    return {
      doc,
      top,
      bottom,
      first: origin + first.top - blank(first),
      last: origin + last.bottom + blank(last),
      furthest: host.nextSection.furthest() ?? Math.max(0, viewSize - size),
      band: count * line,
      restsAt: settleRulerPlace(deviceSetting('readingRulerPlace')),
      origin,
      end: button ? button.top - from + start - ABOVE_BUTTON : origin + viewSize,
      line,
      count,
    };
  }

  /** The whole lines nearest to the band. */
  private linesNear(measured: Measured, place: BandPlace): Extent | null {
    const { doc, line, count, band, origin } = measured;
    const { inView, renderer } = this;
    if (!inView || inView.startContainer.ownerDocument !== doc) return null;
    const down = origin - (renderer?.start ?? 0);
    const center = place.top + band / 2;
    const near = band + 2 * line;
    // The reader can put the band at the edge of the page, which cuts lines off.
    const inPage = (r: Extent) => r.top > measured.top - 1 && r.bottom < measured.bottom + 1;
    const pieces: Extent[] = [];
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    walker.currentNode = inView.startContainer;
    let node: Node | null = isBlank(inView.startContainer) ? walker.nextNode() : inView.startContainer;
    for (let i = 0; node && i < MOST_NODES; i++, node = walker.nextNode()) {
      if (isBlank(node)) continue;
      const found = piecesOf(node).map((r) => ({ top: r.top + down, bottom: r.bottom + down }));
      pieces.push(...found.filter((r) => r.bottom > center - near && r.top < center + near && inPage(r)));
      if (found.length && found[0].top > measured.bottom) break;
    }
    return wholeLines(linesFrom(pieces), count, center, line);
  }

  /** The book closes. */
  dispose(): void {
    this.resized?.disconnect();
    this.resized = null;
    this.measured = this.inView = this.renderer = this.layer = this.handle = this.button = null;
    this.held = this.grabbed = null;
    this.forgetOffsets();
  }
}
