// The Bookshelf view of a widget: books standing on a shelf, and one of them pulled out to show its cover.
//
// The idea, the turn from spine to cover and the panel beside the book are adapted from the Bookcase plugin by Mike
// Schmitz (https://github.com/bobbleheadjoe/bookcase, MIT). See NOTICES. The rules for sizes and colors are in
// `bookshelf.ts`.
//
// **It outlives a repaint.** The Library builds its page again whenever a note changes, so what this remembers, which
// book is out and how far along each shelf is, belongs to the view and not to the elements.

import { type App, setIcon, type TFile } from 'obsidian';
import { t } from '../i18n';
import { asksForLessMotion } from '../page-turn';
import { surnameOf } from './arrange';
import { alongShelf, COVER_SHAPE, inkFor, type SpineLook, shadeFor, spineLook, TALLEST, titleColor } from './bookshelf';
import { CoverColors } from './cover-color';
import { renderGeneratedCover } from './generated-cover';
import { Bookcase, holdRoom, LongShelf, releaseRoom, type ShelfBooks, type ShelfRows } from './shelf-rows';

/** One book on a shelf, and what the Library does with it. */
export interface ShelfBook {
  /** The title note's path, which tells one book from another. */
  path: string;
  title: string;
  author: string;
  cover: TFile | null;
  /** The widget's chosen properties, as lines for the panel. */
  facts: string[];
  /** What the button in the panel says, such as Read. */
  action: string;
  activate: () => void;
  menu: (event: MouseEvent) => void;
  /** Open the same menu from a right-click or a long press on an element. */
  wireMenu: (el: HTMLElement) => void;
}

/** What one draw made: a dashboard's one shelf, or the shelves of Show all. */
interface Shelf {
  id: string;
  root: HTMLElement;
  /** Several shelves down the page, rather than one that scrolls sideways. */
  wrapped: boolean;
  rows: ShelfRows;
  /** The books that are on the page now, by their place in the order. */
  placed: Map<number, Placed>;
  stop: () => void;
}

/** A book the view remembers from one draw to the next, by its shelf and its note. */
interface Kept {
  shelf: string;
  path: string;
}

/** What the shelf needs from the Library it's in. */
interface ShelfHost {
  app: App;
  log: (message: string) => void;
  /** When a title's menu last closed. */
  menuClosedAt: () => number;
}

/** A book on its shelf. The slot holds the book and, while it's out, the panel beside it. */
interface Placed {
  book: ShelfBook;
  look: SpineLook;
  shelf: Shelf;
  /** Its place in the order. */
  index: number;
  /** The one shelf it stands on, of several in Show all. */
  row: HTMLElement;
  slot: HTMLElement;
  el: HTMLElement;
  face: HTMLElement;
}

/**
 * The type on a spine, in px like the spines themselves, so a title that was measured to fit does fit. The same fonts
 * and sizes are in the styles, `.orbis-shelf-title` and `.orbis-shelf-author`.
 */
const TITLE_FONT = '14px "Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, serif';
const AUTHOR_FONT = '11px sans-serif';
/** Capitals with space between them, against the same name measured without. */
const AUTHOR_SPACING = 1.08;

/** How long a book takes to turn, as in the styles, and a little more for the last frame. */
const TURN_MS = 550;
/** How long a book takes to close, as in the styles. */
const CLOSE_MS = 300;
/** The longest a book waits for its cover to load before it turns. */
const COVER_WAIT_MS = 350;
/** An Escape or a select this soon after a menu closed is the one that closed it. */
const MENU_CLOSED_MS = 400;
/** The panel's width, in px, and what stays clear beside it. */
const PANEL = { least: 150, most: 270, margin: 16 };

export class Bookshelves {
  private readonly colors: CoverColors;
  private readonly shelves = new Map<string, Shelf>();
  private readonly scrolled = new Map<string, number>();
  /** The one book that's out. */
  private out: Kept | null = null;
  private placedOut: Placed | null = null;
  /** The shelf a book is closing on, and when it will be closed. */
  private closing: { row: HTMLElement; until: number } | null = null;
  /** How wide the shelves were when they were last on the page, or 0 before that. */
  private width = 0;
  /** The book Tab goes to on each shelf: the one that had the focus last, itself or its panel. */
  private readonly stops = new Map<string, string>();
  /** The shape of each cover that has been out, so it has its own width at once when the page is drawn again. */
  private readonly shapes = new Map<string, number>();
  private pen: CanvasRenderingContext2D | null = null;

  constructor(private readonly host: ShelfHost) {
    this.colors = new CoverColors(host.app, host.log);
  }

  /** For when the Library closes. */
  close(): void {
    for (const shelf of this.shelves.values()) shelf.stop();
    this.shelves.clear();
    this.colors.flush();
  }

  /** Draw one shelf, or several down the page when `wrapped`. `id` is the same each time the same shelf is drawn. */
  draw(parent: HTMLElement, id: string, books: readonly ShelfBook[], wrapped: boolean): void {
    this.shelves.get(id)?.stop();
    // Nothing moves until the shelf is on the page, so a book that was already out is simply there again.
    const root = parent.createDiv({ cls: 'orbis-shelf is-still' });
    // As wide as the shelf and no height, so watching it never answers to what is drawn beside it.
    const ruler = root.createDiv();
    const looks = books.map((book) => this.lookOf(book));
    const tallest = wrapped ? TALLEST : Math.max(...looks.map((look) => look.height));
    root.setCssProps({ '--orbis-shelf-tallest': `${tallest}px` });
    const colors = this.colorsAsSeen();
    const placeOf = (path: string | undefined): number | null => {
      const i = path === undefined ? -1 : books.findIndex((book) => book.path === path);
      return i === -1 ? null : i;
    };
    const stop = (): number => placeOf(this.stops.get(id)) ?? 0;
    const onRows: ShelfBooks = {
      widths: looks.map((look) => look.width),
      fill: (row, part, from, to) => {
        const first = stop();
        for (let index = from; index < to; index++) {
          const placed = this.place({ shelf, index, row, book: books[index], look: looks[index] }, part);
          placed.el.tabIndex = index === first ? 0 : -1;
          shelf.placed.set(index, placed);
          colors.watch(placed);
          if (this.out?.shelf === id && this.out.path === placed.book.path) this.takeOut(placed);
        }
      },
      clear: (from, to) => {
        for (let index = from; index < to; index++) {
          const placed = shelf.placed.get(index);
          if (placed) colors.forget(placed);
          shelf.placed.delete(index);
        }
      },
      out: () => (this.out?.shelf === id ? placeOf(this.out.path) : null),
      stop,
    };
    const holder = root.createDiv();
    const rows: ShelfRows = wrapped
      ? new Bookcase(holder, onRows)
      : new LongShelf(holder, onRows, {
          get: () => this.scrolled.get(id) ?? 0,
          set: (left) => this.scrolled.set(id, left),
        });

    // Its first call comes once the shelf has a size and before it's painted. Later ones are the pane being resized.
    const sized = new ResizeObserver(() => {
      if (!root.isConnected) shelf.stop();
      else if (ruler.clientWidth) this.settle(shelf, ruler.clientWidth);
    });
    const shelf: Shelf = {
      id,
      root,
      wrapped,
      rows,
      placed: new Map(),
      stop: () => {
        colors.stop();
        sized.disconnect();
        rows.stop();
      },
    };
    this.shelves.set(id, shelf);
    // The width it had last, so a page drawn again has its books at once, for the focus and the scroll to go back to.
    if (this.width) rows.arrange(this.width);
    sized.observe(ruler);
    this.listen(shelf);
  }

  /** Give a shelf its places for the width it has, all at once and with nothing seen to move. */
  private settle({ root, rows, wrapped }: Shelf, width: number): void {
    this.width = width;
    if (rows.arrange(width)) root.addClass('is-still');
    const out = this.placedOut && root.contains(this.placedOut.el) ? this.placedOut : null;
    if (out) this.fitPanel(out);
    // After the panel has its width, or the shelf would be too short to go back to where it was.
    rows.ready();
    if (out && wrapped) moveIntoView(out);
    window.requestAnimationFrame(() => root.removeClass('is-still'));
  }

  private listen(shelf: Shelf): void {
    const { root } = shelf;
    root.addEventListener('click', (e) => {
      // An empty part of a shelf. A book and its panel have their own handlers.
      if (!(e.target as HTMLElement).closest('.orbis-shelf-slot') && !this.menuJustClosed()) this.putBack();
    });
    root.addEventListener('keydown', (e) => {
      this.moveFocus(shelf, e);
      if (e.key !== 'Escape' || !this.placedOut || this.menuJustClosed()) return;
      e.preventDefault();
      e.stopPropagation();
      const { el } = this.placedOut;
      this.putBack();
      el.focus({ preventScroll: true });
    });
  }

  /** Whether a menu closed a moment ago. The Escape or the select that closed it does nothing more. */
  private menuJustClosed(): boolean {
    return Date.now() - this.host.menuClosedAt() < MENU_CLOSED_MS;
  }

  /** The arrow keys, Home and End move from book to book. Whether a book is out makes no difference. */
  private moveFocus(shelf: Shelf, e: KeyboardEvent): void {
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const from = Array.from(shelf.placed.values()).find(({ el }) => el === e.target);
    const index = from && nextBook(shelf, from, e.key);
    if (index === undefined || index === null) return;
    e.preventDefault();
    shelf.rows.reveal(index);
    const to = shelf.placed.get(index);
    if (!to) return;
    to.el.focus({ preventScroll: true });
    to.row.scrollIntoView({ block: 'nearest' });
    moveIntoView(to);
  }

  /** Read each cover's color when its spine comes onto the screen, unless it's known already. */
  private colorsAsSeen(): Record<'watch' | 'forget', (placed: Placed) => void> & { stop: () => void } {
    const waiting = new Map<Element, Placed>();
    const seen = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const placed = isIntersecting ? waiting.get(target) : undefined;
        if (!placed) continue;
        seen.unobserve(target);
        waiting.delete(target);
        if (placed.book.cover) this.colors.request(placed.book.cover, (color) => paint(placed.el, color));
      }
    });
    return {
      watch: (placed) => {
        if (!placed.book.cover || this.colors.get(placed.book.cover)) return;
        waiting.set(placed.el, placed);
        seen.observe(placed.el);
      },
      forget: ({ el }) => {
        seen.unobserve(el);
        waiting.delete(el);
      },
      stop: () => seen.disconnect(),
    };
  }

  private lookOf(book: ShelfBook): SpineLook {
    const surname = surnameOf(book.author);
    return spineLook(
      book.title,
      this.lengthOf(book.title, TITLE_FONT),
      surname ? this.lengthOf(surname.toUpperCase(), AUTHOR_FONT) * AUTHOR_SPACING : 0
    );
  }

  private place(at: Pick<Placed, 'shelf' | 'index' | 'row' | 'book' | 'look'>, part: HTMLElement): Placed {
    const { shelf, book, look } = at;
    const slot = part.createDiv({ cls: 'orbis-shelf-slot' });
    // One stop for Tab on each shelf. The arrow keys go from book to book.
    slot.addEventListener('focusin', () => {
      this.stops.set(shelf.id, book.path);
      for (const other of shelf.placed.values()) other.el.tabIndex = other.el === el ? 0 : -1;
    });
    const el = slot.createEl('button', { cls: 'orbis-shelf-book' });
    el.setAttribute('aria-label', book.author ? `${book.title} · ${book.author}` : book.title);
    el.setAttribute('aria-expanded', 'false');
    el.dataset.orbisFocus = `shelf|${shelf.id}|${book.path}`;
    el.toggleClass('is-two-line', look.lines === 2);
    el.setCssProps({
      '--orbis-spine-width': `${look.width}px`,
      '--orbis-spine-height': `${look.height}px`,
      '--orbis-spine-title': `${look.titleRoom}px`,
      '--orbis-face-width': `${Math.round(look.height * (this.shapes.get(book.path) ?? COVER_SHAPE))}px`,
    });
    paint(el, (book.cover && this.colors.get(book.cover)) ?? titleColor(book.title));

    const spine = el.createDiv({ cls: 'orbis-shelf-spine' });
    spine.createSpan({ cls: 'orbis-shelf-title', text: book.title });
    if (look.showAuthor) spine.createSpan({ cls: 'orbis-shelf-author', text: surnameOf(book.author) });
    const placed: Placed = { ...at, slot, el, face: el.createDiv({ cls: 'orbis-shelf-face' }) };

    // The first select pulls the book out, and the next one puts it back. The button in the panel opens it.
    el.addEventListener('click', () => {
      if (this.placedOut?.el === el) this.putBack();
      else void this.pullOut(placed);
    });
    book.wireMenu(el);
    return placed;
  }

  /** How long some text is in px, without putting it on the page. */
  private lengthOf(text: string, font: string): number {
    this.pen ??= createEl('canvas').getContext('2d');
    if (!this.pen) return text.length * 7.5;
    this.pen.font = font;
    return this.pen.measureText(text).width;
  }

  /** Turn a book to show its cover, once the cover has loaded, so it never turns to an empty one. */
  private async pullOut(placed: Placed): Promise<void> {
    this.putBack(placed.row);
    const here = { shelf: placed.shelf.id, path: placed.book.path };
    this.out = here;
    this.keepInView(placed, here);
    const cover = this.drawFace(placed);
    // A book that was out on the same shelf closes first, or the two would cross.
    const closing = this.closing?.row === placed.row ? this.closing.until - performance.now() : 0;
    await Promise.all([
      closing > 0 ? pause(closing) : null,
      cover ? Promise.race([cover.decode().catch(() => {}), pause(COVER_WAIT_MS)]) : null,
    ]);
    // Another book was selected, this one was put back or the page was drawn again in the meantime.
    if (this.out !== here || this.placedOut || !placed.el.isConnected) return;
    this.takeOut(placed);
    this.fitPanel(placed);
    releaseRoom(placed.row);
  }

  /** The book as it is while it's out. Drawing the page again comes straight here, with no turn. */
  private takeOut(placed: Placed): void {
    this.placedOut = placed;
    this.drawFace(placed);
    this.drawPanel(placed);
    placed.slot.addClass('is-out');
    placed.el.setAttribute('aria-expanded', 'true');
  }

  /** Put back the book that's out. `next` is the shelf of the book that comes out after it, if there is one. */
  private putBack(next?: HTMLElement): void {
    this.out = null;
    const placed = this.placedOut;
    this.placedOut = null;
    // The shelf stays where it is between the two, or it would slide back and then over again.
    if (placed && placed.row === next) holdRoom(next, placed.slot.offsetWidth - placed.look.width);
    else if (this.closing && this.closing.row !== next) releaseRoom(this.closing.row);
    if (!placed) return;
    const motion = !asksForLessMotion(placed.row);
    this.closing = { row: placed.row, until: motion ? performance.now() + CLOSE_MS : 0 };
    placed.slot.removeClass('is-out');
    placed.el.setAttribute('aria-expanded', 'false');
    const panel = placed.slot.querySelector('.orbis-shelf-panel');
    panel?.addClass('is-leaving');
    window.setTimeout(() => panel?.remove(), CLOSE_MS);
  }

  /** The front of the book, drawn the first time it's needed. Returns the image, or null for a book without one. */
  private drawFace({ book, look, el, face }: Placed): HTMLImageElement | null {
    if (face.childElementCount) return face.querySelector('img');
    if (!book.cover) {
      renderGeneratedCover(face, book.title, book.author);
      return null;
    }
    const img = face.createEl('img');
    img.alt = '';
    img.draggable = false;
    img.addEventListener('load', () => {
      // A cover keeps its own shape, within reason: some are square.
      const shape = Math.max(0.5, Math.min(1.05, img.naturalWidth / img.naturalHeight || COVER_SHAPE));
      this.shapes.set(book.path, shape);
      el.setCssProps({ '--orbis-face-width': `${Math.round(look.height * shape)}px` });
    });
    img.addEventListener('error', () => renderGeneratedCover(face, book.title, book.author));
    img.src = this.host.app.vault.getResourcePath(book.cover);
    return img;
  }

  /** What the book is, beside its cover, with a button that opens it and the menu every view has. */
  private drawPanel({ book, look, slot, el }: Placed): void {
    slot.querySelector('.orbis-shelf-panel')?.remove();
    const panel = slot.createDiv({ cls: 'orbis-shelf-panel' });
    panel.setCssProps({ '--orbis-spine-height': `${look.height}px` });
    const inner = panel.createDiv({ cls: 'orbis-shelf-panel-inner' });
    inner.createDiv({ cls: 'orbis-shelf-panel-title', text: book.title });
    if (book.author) inner.createDiv({ cls: 'orbis-shelf-panel-author', text: book.author });
    if (book.facts.length) {
      const facts = inner.createDiv({ cls: 'orbis-shelf-panel-facts' });
      for (const text of book.facts) facts.createDiv({ text });
    }
    const actions = inner.createDiv({ cls: 'orbis-shelf-panel-actions' });
    const open = actions.createEl('button', { cls: 'mod-cta', text: book.action });
    open.dataset.orbisFocus = `${el.dataset.orbisFocus}|open`;
    open.addEventListener('click', () => book.activate());
    const more = actions.createEl('button', { cls: 'clickable-icon' });
    more.dataset.orbisFocus = `${el.dataset.orbisFocus}|more`;
    setIcon(more, 'more-horizontal');
    more.setAttribute('aria-label', t('library.more_actions'));
    more.addEventListener('click', (e) => book.menu(e));
  }

  /** As wide as its text needs, so the other books move as little as possible, and no wider than the shelf has room. */
  private fitPanel({ slot, row, face }: Placed): void {
    const panel = slot.querySelector<HTMLElement>('.orbis-shelf-panel');
    const inner = panel?.querySelector<HTMLElement>('.orbis-shelf-panel-inner');
    if (!panel || !inner) return;
    const room = row.clientWidth - face.offsetWidth - 2 * PANEL.margin;
    panel.setCssProps({ '--orbis-panel-most': `${Math.max(PANEL.least, Math.min(PANEL.most, room))}px` });
    panel.setCssProps({ '--orbis-panel-width': `${Math.max(PANEL.least, inner.offsetWidth)}px` });
  }

  /** Move the shelf along, from when a book is selected until it and its panel are fully open, so both stay in view. */
  private keepInView(placed: Placed, here: Kept): void {
    if (placed.shelf.wrapped) {
      const behavior = asksForLessMotion(placed.row) ? 'auto' : 'smooth';
      placed.row.scrollIntoView({ block: 'nearest', behavior });
    }
    let until = Number.POSITIVE_INFINITY;
    const step = (): void => {
      if (this.out !== here || !placed.slot.isConnected) return;
      moveIntoView(placed);
      if (this.placedOut === placed) until = Math.min(until, performance.now() + TURN_MS + 60);
      if (performance.now() <= until) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }
}

/** Where a key moves the focus from a book, by its place in the order. Null for other keys and at the ends. */
function nextBook(shelf: Shelf, from: Placed, key: string): number | null {
  const { root, rows } = shelf;
  const line = rows.line(from.index, 0);
  if (!line) return null;
  const along = alongShelf(key, from.index, line, rows.count, getComputedStyle(root).direction === 'rtl');
  if (along !== null) return along;
  const step = { ArrowUp: -1, ArrowDown: 1 }[key];
  return step ? bookBelow(shelf, from, step) : null;
}

/** The book most nearly above or below one, on the shelf `step` below it. Null when there's no such shelf. */
function bookBelow({ rows, placed }: Shelf, { index, el }: Placed, step: number): number | null {
  const line = rows.line(index, step);
  if (!line) return null;
  rows.reveal(line.from);
  const away = (of: Placed): number => {
    const [mine, here] = [of.el.getBoundingClientRect(), el.getBoundingClientRect()];
    return Math.abs(mine.left + mine.right - here.left - here.right);
  };
  const there = Array.from(placed.values()).filter((book) => book.index >= line.from && book.index < line.to);
  return (
    there.reduce<Placed | null>((best, book) => (best && away(best) <= away(book) ? best : book), null)?.index ?? null
  );
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/**
 * Move a shelf sideways just enough to have a book and its panel in view, the book first if there's no room for both.
 */
function moveIntoView({ row, slot }: Placed): void {
  const [view, mine] = [row.getBoundingClientRect(), slot.getBoundingClientRect()];
  const past = Math.max(0, mine.right - (view.right - PANEL.margin));
  const short = mine.left - past - (view.left + PANEL.margin);
  row.scrollLeft += past + Math.min(0, short);
}

/** Give a spine its color, and lettering that can be read on it. */
function paint(el: HTMLElement, color: string): void {
  const shade = shadeFor(color);
  el.setCssProps({ '--orbis-spine-color': shade, '--orbis-spine-ink': inkFor(shade) });
}
