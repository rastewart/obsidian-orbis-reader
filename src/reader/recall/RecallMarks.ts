// The recall list in the book's text: a dotted underline under words and phrases, a bar beside passages, and a tap on
// either opening the entry. Only while the reader has turned it on. See docs/design/look-up-recall-list.md, Showing
// entries in the book.
//
// **The dots are one entry in each section's foliate overlayer**, under a key of its own. Foliate redraws every entry
// when the page lays out again, so the dots follow a resize or a new font with nothing to do here. The entry's own
// range is empty, so it has no boxes, and foliate's hit test never finds it: a tap on a mark under it still reaches the
// mark. The boxes the dots are drawn from, and a tap is tested against, are measured in its draw function.
//
// **The passages' bars are in a layer of the reader's own**, over the book and the page-arrow strips beside it, as the
// note icons are. Foliate's overlayer covers only the book's columns, and reaches no further than half the gap between
// them, so at a margin of 0 a bar beside the first column had nowhere to go. The bars are placed again whenever the
// overlayer is redrawn, the book scrolls or a page turns.

import { type OverlayRect, splitRangeForRects } from 'foliate-js/overlayer.js';
import type { App } from 'obsidian';
import { Platform } from 'obsidian';
import type { RecallEntry } from '../../recall/recall-entry';
import { hitNear, type OverlayerLike } from '../annotation-touch';
import type { ReaderContext } from '../ReaderContext';

/** Where this device keeps the switch. On each device and not synced, as the note icons' switch is. */
const RECALL_SHOWN_KEY = 'orbis-recall-visible';
/** Announced to every open book when the switch changes, wherever it was changed. */
export const RECALL_SHOWN_EVENT = 'orbis-reader:recall-shown';

/** The overlayer key the marks are drawn under, apart from every mark's, whose keys are CFIs. */
const LAYER_KEY = 'orbis-recall';
const SVG_NS = 'http://www.w3.org/2000/svg';
/** How far beside the text a passage's bar is drawn. Its width is the stylesheet's (`.orbis-recall-bar`). */
const BAR_GAP = 8;
const BAR_WIDTH = 3;
/** How long a click on a computer waits, so a double-click that selects a word is not taken for a tap. */
const DOUBLE_CLICK_MS = 300;

/** Is the switch on, on this device? Off until the reader turns it on. */
export function recallShown(app: App): boolean {
  return app.loadLocalStorage(RECALL_SHOWN_KEY) === 'true';
}

/** Turn the switch on or off, and tell every open book. */
export function setRecallShown(app: App, on: boolean): void {
  app.saveLocalStorage(RECALL_SHOWN_KEY, String(on));
  app.workspace.trigger(RECALL_SHOWN_EVENT, on);
}

/** What one section shows: each entry, with the places in this section it is drawn at. */
interface Drawn {
  entry: RecallEntry;
  ranges: Range[];
}

/** The boxes a tap is tested against, as last drawn. */
interface HitArea {
  entry: RecallEntry;
  rects: OverlayRect[];
}

interface SectionContent {
  index: number;
  doc?: Document;
  overlayer?: OverlayerLike & {
    add(key: string, range: Range, draw: (rects: OverlayRect[]) => SVGElement, options?: unknown): void;
    remove(key: string): void;
  };
}

/** What the marks need of the recall list. */
export interface RecallMarksSource {
  /** Is the recall list turned on? Off, nothing is drawn, whatever Show recall entries says. */
  enabled(): boolean;
  entries(): readonly RecallEntry[];
  /** The places an entry appears, or null for a passage and until the book has been searched for it. */
  placesOf(entry: RecallEntry): readonly { cfi: string }[] | null;
  /** The entry was tapped. */
  open(entry: RecallEntry): void;
}

export class RecallMarks {
  /** The section each place's CFI is in, and how to find it there, worked out once. */
  private readonly resolved = new Map<string, { index: number; anchor: (doc: Document) => Range | Node | null }>();
  /** What a tap is tested against, for each section document. */
  private readonly hits = new WeakMap<Document, HitArea[]>();
  /** Documents whose taps are already watched. */
  private readonly watched = new WeakSet<Document>();
  /** The passages on each section, as last drawn, for their bars. */
  private readonly passages = new WeakMap<Document, Range[]>();
  /** The layer the passages' bars are in, over the book. */
  private layerEl: HTMLElement | null = null;
  /** The frame the bars are waiting to be placed on. */
  private frame: number | null = null;

  constructor(
    private readonly ctx: ReaderContext,
    private readonly source: RecallMarksSource
  ) {}

  private get shown(): boolean {
    return this.source.enabled() && recallShown(this.ctx.app);
  }

  private contents(): SectionContent[] {
    const renderer = this.ctx.foliateView?.renderer as { getContents?: () => SectionContent[] } | undefined;
    return renderer?.getContents?.() ?? [];
  }

  /** Draw the marks again in every section on screen, for a change to the list, the places found, or the switch. */
  refresh(): void {
    for (const content of this.contents()) this.drawSection(content);
    this.placeBarsNextFrame();
  }

  /** Make the layer the passages' bars go in, over the book in `parent`, the reader's filter wrapper. */
  buildLayer(parent: HTMLElement): void {
    this.layerEl = parent.createDiv({ cls: 'orbis-recall-layer' });
  }

  /**
   * Follow the book's scrolling, on the renderer, as the note icons do (`NoteIcons.follow`). It fires for each frame
   * of a page turn too, so the bars move with the page.
   */
  follow(renderer: HTMLElement | undefined): void {
    renderer?.addEventListener('scroll', () => this.placeBarsNextFrame());
  }

  /** The book settled at a new place. */
  relocated(): void {
    this.placeBarsNextFrame();
  }

  private placeBarsNextFrame(): void {
    if (this.frame !== null) return;
    const win = this.ctx.contentEl.win;
    this.frame = win.requestAnimationFrame(() => {
      this.frame = null;
      this.placeBars();
    });
  }

  /** Draw the bars beside the passages on screen, measured now. */
  private placeBars(): void {
    const layer = this.layerEl;
    if (!layer) return;
    layer.empty();
    const view = this.ctx.foliateView;
    if (!this.shown || !view) return;
    const box = view.getBoundingClientRect();
    const origin = layer.getBoundingClientRect();
    for (const { doc } of this.contents()) {
      const ranges = doc ? this.passages.get(doc) : undefined;
      const frame = doc?.defaultView?.frameElement?.getBoundingClientRect();
      if (!doc || !ranges?.length || !frame) continue;
      const zoom = zoomOf(doc);
      // On the screen: the frame's place, and the boxes inside it, scaled as foliate scales them.
      const toScreen = (r: OverlayRect): OverlayRect => ({
        ...r,
        left: frame.left + r.left,
        right: frame.left + r.right,
        top: frame.top + r.top,
        bottom: frame.top + r.bottom,
      });
      for (const range of ranges) {
        // Only the lines on the page showing: the others are in the columns before and after it.
        const rects = rectsOf(range, zoom)
          .map(toScreen)
          .filter((r) => {
            const middle = (r.left + r.right) / 2;
            return middle >= box.left && middle <= box.right && r.bottom > box.top && r.top < box.bottom;
          });
        if (!rects.length) continue;
        for (const bar of barsBeside([range], rects, zoom, frame.left)) {
          const top = Math.max(bar.top, box.top);
          const bottom = Math.min(bar.bottom, box.bottom);
          const el = layer.createDiv({ cls: 'orbis-recall-bar' });
          el.style.left = `${bar.x - BAR_GAP - BAR_WIDTH - origin.left}px`;
          el.style.top = `${top - origin.top}px`;
          el.style.height = `${Math.max(0, bottom - top)}px`;
        }
      }
    }
  }

  private drawSection(content: SectionContent): void {
    const { doc, overlayer } = content;
    if (!doc || !overlayer) return;
    const drawn = this.shown ? this.inSection(content.index, doc) : [];
    if (!drawn.length) {
      overlayer.remove(LAYER_KEY);
      this.hits.delete(doc);
      this.passages.delete(doc);
      return;
    }
    // An empty range: no boxes, so foliate's hit test passes over it to the marks.
    overlayer.add(LAYER_KEY, doc.createRange(), () => this.draw(doc, drawn));
  }

  /** The entries with a place in section `index`, each with its ranges there. */
  private inSection(index: number, doc: Document): Drawn[] {
    const out: Drawn[] = [];
    for (const entry of this.source.entries()) {
      // A word is drawn everywhere the book was found to have it, and where it was saved until then. A passage is
      // drawn where it was saved, since it is not searched for. A question and answer has no words in the book, and a
      // word made from scratch was saved at a page, not at its words, so it is drawn only where it was found.
      if (entry.kind === 'card') continue;
      const found = entry.kind === 'passage' ? null : this.source.placesOf(entry);
      const saved = entry.own ? [] : [entry.source.cfiRange];
      const cfis = found?.length ? found.map((p) => p.cfi) : saved;
      const ranges: Range[] = [];
      for (const cfi of cfis) {
        const at = this.resolve(cfi);
        if (at?.index !== index) continue;
        try {
          const range = at.anchor(doc);
          if (range && 'getClientRects' in range && !range.collapsed) ranges.push(range);
        } catch {
          /* a place this copy of the book does not have */
        }
      }
      if (ranges.length) out.push({ entry, ranges });
    }
    return out;
  }

  /** The text at `cfi` in a section on screen, or null when it is not loaded. */
  rangeOf(cfi: string): Range | null {
    const at = this.resolve(cfi);
    const doc = at && this.contents().find((c) => c.index === at.index)?.doc;
    if (!at || !doc) return null;
    try {
      const range = at.anchor(doc);
      return range && 'getClientRects' in range && !range.collapsed ? range : null;
    } catch {
      return null;
    }
  }

  private resolve(cfi: string): { index: number; anchor: (doc: Document) => Range | Node | null } | null {
    let at = this.resolved.get(cfi);
    if (!at) {
      const r = this.ctx.foliateView?.resolveNavigation(cfi);
      if (!r) return null;
      at = r;
      this.resolved.set(cfi, at);
    }
    return at;
  }

  /** The marks for one section, measured now. Foliate calls it again whenever the page lays out again. */
  private draw(doc: Document, drawn: readonly Drawn[]): SVGElement {
    const g = doc.createElementNS(SVG_NS, 'g');
    // Obsidian's accent color, as the bars have it (`.orbis-recall-bar`), so the dots stand out on any theme. Read from
    // the reader, since the overlayer's drawing does not take Obsidian's variables.
    const color = getComputedStyle(this.ctx.contentEl).getPropertyValue('--color-accent').trim() || 'gray';
    const zoom = zoomOf(doc);
    const hits: HitArea[] = [];
    const passages: Range[] = [];
    for (const { entry, ranges } of drawn) {
      const rects = ranges.flatMap((r) => rectsOf(r, zoom));
      hits.push({ entry, rects });
      if (entry.kind === 'passage') {
        // Its bar is in the reader's layer, placed once this redraw is done.
        passages.push(...ranges);
      } else {
        // Just under the words, below where a mark's underline is drawn, so both are seen.
        for (const r of rects) {
          if (r.width < 2) continue;
          const y = r.bottom + 2.5;
          const el = doc.createElementNS(SVG_NS, 'line');
          el.setAttribute('x1', String(r.left + 1));
          el.setAttribute('x2', String(r.right - 1));
          el.setAttribute('y1', String(y));
          el.setAttribute('y2', String(y));
          el.setAttribute('stroke', color);
          el.setAttribute('stroke-width', '1.6');
          el.setAttribute('stroke-linecap', 'round');
          el.setAttribute('stroke-dasharray', '0 3.5');
          g.append(el);
        }
      }
    }
    this.hits.set(doc, hits);
    this.passages.set(doc, passages);
    this.placeBarsNextFrame();
    return g;
  }

  /** The entry drawn at (`x`, `y`) in `doc`, or near it for a finger. */
  private entryAt(doc: Document, x: number, y: number, finger: boolean): RecallEntry | null {
    const areas = this.hits.get(doc);
    if (!areas) return null;
    const near: readonly [number, number][] = finger ? [[0, 0], ...NEAR] : [[0, 0]];
    // Words and phrases before passages, so a dotted word inside a passage opens the word, the narrower of the two. A
    // finger beside a dotted word in a passage is taken to mean the word too, since the passage is under every other
    // spot of it.
    for (const passage of [false, true]) {
      for (const [dx, dy] of near) {
        const px = x + dx;
        const py = y + dy;
        for (const { entry, rects } of areas) {
          if ((entry.kind === 'passage') !== passage) continue;
          if (rects.some((r) => r.top <= py && py < r.bottom + 4 && r.left <= px && px < r.right)) return entry;
        }
      }
    }
    return null;
  }

  /**
   * Watch taps on a section's document. A tap on dotted words, or on a passage's text, opens the entry, when the
   * switch is on and no mark or note is under it. A mark keeps its own tap.
   */
  watch(doc: Document, index: number): void {
    if (this.watched.has(doc)) return;
    this.watched.add(doc);
    let pageAtDown = 0;
    let finger = false;
    const pageAt = (): number => (this.ctx.foliateView?.renderer as { start?: number } | undefined)?.start ?? 0;
    doc.addEventListener('pointerdown', (e: PointerEvent) => {
      pageAtDown = pageAt();
      finger = e.pointerType === 'touch' || e.pointerType === 'pen';
    });
    doc.addEventListener('click', (e: MouseEvent) => {
      if (!this.shown || e.defaultPrevented || e.detail > 1) return;
      if ((e.target as Element | null)?.closest?.('a,button,input,select,textarea,img')) return;
      if (selecting(doc)) return;
      const content = this.contents().find((c) => c.doc === doc && c.index === index);
      if (!content?.overlayer) return;
      const { clientX: x, clientY: y } = e;
      // A mark or a note under the tap keeps it. On a phone it is looked for beside the finger too, as the tap on a
      // mark is (`annotation-touch.ts`).
      if (finger ? hitNear(content.overlayer, x, y) : isMark(content.overlayer.hitTest({ x, y })[0])) return;
      const entry = this.entryAt(doc, x, y, finger);
      if (!entry) return;
      // The reader's window, not the book's: the book's frame runs no scripts, so a timer set on it never fires.
      const win = this.ctx.contentEl.win;
      // Decided once the page has settled: a quick flick turns the page and still clicks. On a computer, after a
      // double-click would have come, so a word double-clicked to select it is not opened.
      const decide = (): void => {
        if (pageAt() !== pageAtDown || selecting(doc)) return;
        this.source.open(entry);
      };
      if (finger) win.requestAnimationFrame(() => win.requestAnimationFrame(decide));
      else win.setTimeout(decide, DOUBLE_CLICK_MS);
    });
  }

  dispose(): void {
    this.resolved.clear();
    if (this.frame !== null) this.ctx.contentEl.win.cancelAnimationFrame(this.frame);
    this.frame = null;
    this.layerEl?.remove();
    this.layerEl = null;
  }
}

/** Where to look beside a finger, as `annotation-touch.ts` looks for a mark. */
const NEAR: readonly [number, number][] = [
  [-20, 0],
  [20, 0],
  [0, -10],
  [0, 10],
];

/** Is an overlayer key a mark or a note's? Book search's results are drawn there too, and are not. */
function isMark(key: string | undefined): boolean {
  return !!key && !key.startsWith('foliate-search:');
}

/** Is the reader selecting text in `doc`? A tap is then part of choosing words, not a tap on an entry. */
function selecting(doc: Document): boolean {
  const sel = doc.defaultView?.getSelection();
  return !!sel && !sel.isCollapsed && !!sel.toString().trim();
}

/** What foliate scales a box by: the zoom on the book's body, which only the iPhone and iPad app does not apply. */
function zoomOf(doc: Document): number {
  if (!Platform.isIosApp) return 1;
  const z = Number.parseFloat(doc.defaultView?.getComputedStyle(doc.body).zoom ?? '1');
  return Number.isFinite(z) && z > 0 ? z : 1;
}

/** A range's boxes, one per line of each piece, as foliate measures a mark's. */
function rectsOf(range: Range, zoom: number): OverlayRect[] {
  return splitRangeForRects(range).flatMap((piece) =>
    Array.from(piece.getClientRects())
      .filter((r) => r.width > 0 && r.height > 0)
      .map((r) => ({
        left: r.left * zoom,
        top: r.top * zoom,
        right: r.right * zoom,
        bottom: r.bottom * zoom,
        width: r.width * zoom,
        height: r.height * zoom,
      }))
  );
}

/**
 * The bars beside a passage: one for each column it is in, from its first line there to its last, at the column's
 * edge. The edge is the left of the block the passage is in, in that column, so a passage that starts partway through
 * a line still has a straight bar, and one across two columns or pages has a piece in each.
 */
function barsBeside(
  ranges: readonly Range[],
  rects: readonly OverlayRect[],
  zoom: number,
  /** Where the section's frame starts on the screen, which `rects` are already moved by. */
  frameLeft: number
): { x: number; top: number; bottom: number }[] {
  const frames = ranges.flatMap((r) => {
    const block = blockAround(r);
    return block
      ? Array.from(block.getClientRects()).map((f) => ({
          left: frameLeft + f.left * zoom,
          right: frameLeft + f.right * zoom,
        }))
      : [];
  });
  const bars = new Map<number, { x: number; top: number; bottom: number }>();
  for (const r of rects) {
    const middle = (r.left + r.right) / 2;
    const x = frames.find((f) => f.left <= middle && middle <= f.right)?.left ?? r.left;
    const key = Math.round(x);
    const bar = bars.get(key);
    if (bar) {
      bar.top = Math.min(bar.top, r.top);
      bar.bottom = Math.max(bar.bottom, r.bottom);
    } else {
      bars.set(key, { x, top: r.top, bottom: r.bottom });
    }
  }
  return [...bars.values()];
}

/** The nearest block that holds all of `range`. */
function blockAround(range: Range): Element | null {
  const node = range.commonAncestorContainer;
  let el: Element | null = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  const view = el?.ownerDocument.defaultView;
  while (el?.parentElement && view?.getComputedStyle(el).display.startsWith('inline')) el = el.parentElement;
  return el;
}
