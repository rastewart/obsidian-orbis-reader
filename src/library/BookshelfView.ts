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
import { guardDragSwipe } from '../ui-utils';
import { surnameOf } from './arrange';
import { COVER_SHAPE, inkFor, type SpineLook, shadeFor, spineLook, TALLEST, titleColor } from './bookshelf';
import { CoverColors } from './cover-color';
import { renderGeneratedCover } from './generated-cover';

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

/** One drawn shelf. */
interface Shelf {
  id: string;
  row: HTMLElement;
  /** Several shelves down the page, rather than one that scrolls sideways. */
  wrapped: boolean;
  stop: () => void;
}

/** A book on its shelf. The slot holds the book and, while it's out, the panel beside it. */
interface Placed {
  book: ShelfBook;
  look: SpineLook;
  shelf: Shelf;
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
/** The longest a book waits for its cover to load before it turns. */
const COVER_WAIT_MS = 350;
/** The panel's width, in px, and what stays clear beside it. */
const PANEL = { least: 150, most: 270, margin: 16 };

export class Bookshelves {
  private readonly colors: CoverColors;
  private readonly shelves = new Map<string, Shelf>();
  private readonly scrolled = new Map<string, number>();
  /** The one book that's out, by its shelf and its note. */
  private out: { shelf: string; path: string } | null = null;
  private placedOut: Placed | null = null;
  /** The shape of each cover that has been out, so it has its own width at once when the page is drawn again. */
  private readonly shapes = new Map<string, number>();
  private pen: CanvasRenderingContext2D | null = null;

  constructor(
    private readonly app: App,
    log: (message: string) => void,
    /** When a title's menu last closed. */
    private readonly menuClosedAt: () => number
  ) {
    this.colors = new CoverColors(app, log);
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
    const root = parent.createDiv({ cls: 'orbis-shelf' });
    // Nothing moves until the shelf is on the page, so a book that was already out is simply there again.
    const row = root.createDiv({ cls: 'orbis-shelf-row is-still' });
    row.toggleClass('is-wrapped', wrapped);
    row.setCssProps({ '--orbis-shelf-tallest': `${TALLEST}px` });
    if (!wrapped) guardDragSwipe(row);

    const seen = new Map<Element, Placed>();
    const onScreen = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        const placed = isIntersecting ? seen.get(target) : undefined;
        if (!placed) continue;
        onScreen.unobserve(target);
        const { cover } = placed.book;
        if (cover) this.colors.request(cover, (color) => paint(placed.el, color));
      }
    });
    // Its first call comes once the shelf has a size and before it's painted. Later ones are the pane being resized.
    const sized = new ResizeObserver(() => {
      if (!row.clientWidth) return;
      if (this.placedOut?.shelf.row === row) this.fitPanel(this.placedOut);
      if (!row.hasClass('is-still')) return;
      // After the panel has its width, or the shelf would be too short to go back to where it was.
      row.scrollLeft = this.scrolled.get(id) ?? 0;
      window.requestAnimationFrame(() => row.removeClass('is-still'));
    });
    const shelf: Shelf = {
      id,
      row,
      wrapped,
      stop: () => {
        onScreen.disconnect();
        sized.disconnect();
      },
    };
    this.shelves.set(id, shelf);

    for (const book of books) {
      const placed = this.place(shelf, book);
      if (book.cover && !this.colors.get(book.cover)) {
        seen.set(placed.el, placed);
        onScreen.observe(placed.el);
      }
      if (this.out?.shelf === id && this.out.path === book.path) this.takeOut(placed);
    }
    sized.observe(row);

    const remember = (): void => {
      // Not while it's being put back: the Library gives the focus back first, which scrolls a shelf not yet full length.
      if (!row.hasClass('is-still')) this.scrolled.set(id, row.scrollLeft);
    };
    row.addEventListener('scroll', remember, { passive: true });
    row.addEventListener('click', (e) => {
      // An empty part of the shelf. The books and the panel answer for themselves.
      if (e.target === row) this.putBack();
    });
    row.addEventListener('keydown', (e) => {
      // An Escape that closed a menu a moment ago has been used already.
      if (e.key !== 'Escape' || !this.placedOut || Date.now() - this.menuClosedAt() < 300) return;
      e.preventDefault();
      e.stopPropagation();
      const { el } = this.placedOut;
      this.putBack();
      el.focus({ preventScroll: true });
    });
  }

  private place(shelf: Shelf, book: ShelfBook): Placed {
    const surname = surnameOf(book.author);
    const look = spineLook(
      book.title,
      this.lengthOf(book.title, TITLE_FONT),
      surname ? this.lengthOf(surname.toUpperCase(), AUTHOR_FONT) * AUTHOR_SPACING : 0
    );
    const slot = shelf.row.createDiv({ cls: 'orbis-shelf-slot' });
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
    if (look.showAuthor) spine.createSpan({ cls: 'orbis-shelf-author', text: surname });
    const placed: Placed = { book, look, shelf, slot, el, face: el.createDiv({ cls: 'orbis-shelf-face' }) };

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
    this.putBack();
    const here = { shelf: placed.shelf.id, path: placed.book.path };
    this.out = here;
    const cover = this.drawFace(placed);
    if (cover) {
      const enough = new Promise((resolve) => window.setTimeout(resolve, COVER_WAIT_MS));
      await Promise.race([cover.decode().catch(() => {}), enough]);
    }
    // Another book was selected, this one was put back or the page was drawn again in the meantime.
    if (this.out !== here || this.placedOut || !placed.el.isConnected) return;
    this.takeOut(placed);
    this.fitPanel(placed);
    this.keepInView(placed);
  }

  /** The book as it is while it's out. Drawing the page again comes straight here, with no turn. */
  private takeOut(placed: Placed): void {
    this.placedOut = placed;
    this.drawFace(placed);
    this.drawPanel(placed);
    placed.slot.addClass('is-out');
    placed.el.setAttribute('aria-expanded', 'true');
  }

  private putBack(): void {
    this.out = null;
    const placed = this.placedOut;
    this.placedOut = null;
    if (!placed) return;
    placed.slot.removeClass('is-out');
    placed.el.setAttribute('aria-expanded', 'false');
    const panel = placed.slot.querySelector('.orbis-shelf-panel');
    panel?.addClass('is-leaving');
    window.setTimeout(() => panel?.remove(), TURN_MS);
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
    img.src = this.app.vault.getResourcePath(book.cover);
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
  private fitPanel({ slot, shelf, face }: Placed): void {
    const panel = slot.querySelector<HTMLElement>('.orbis-shelf-panel');
    const inner = panel?.querySelector<HTMLElement>('.orbis-shelf-panel-inner');
    if (!panel || !inner) return;
    const room = shelf.row.clientWidth - face.offsetWidth - 2 * PANEL.margin;
    panel.setCssProps({ '--orbis-panel-most': `${Math.max(PANEL.least, Math.min(PANEL.most, room))}px` });
    panel.setCssProps({ '--orbis-panel-width': `${Math.max(PANEL.least, inner.offsetWidth)}px` });
  }

  /** Move the shelf along as the book and its panel widen, so both stay on the screen. */
  private keepInView(placed: Placed): void {
    const { slot, shelf } = placed;
    const { row } = shelf;
    const until = performance.now() + TURN_MS + 60;
    const step = (): void => {
      if (this.placedOut !== placed || !slot.isConnected) return;
      const done = performance.now() > until;
      if (shelf.wrapped) {
        if (done) slot.scrollIntoView({ block: 'nearest' });
      } else {
        const [view, mine] = [row.getBoundingClientRect(), slot.getBoundingClientRect()];
        const past = Math.max(0, mine.right - (view.right - PANEL.margin));
        const short = mine.left - past - (view.left + PANEL.margin);
        row.scrollLeft += past + Math.min(0, short);
      }
      if (!done) window.requestAnimationFrame(step);
    };
    window.requestAnimationFrame(step);
  }
}

/** Give a spine its color, and lettering that can be read on it. */
function paint(el: HTMLElement, color: string): void {
  const shade = shadeFor(color);
  el.setCssProps({ '--orbis-spine-color': shade, '--orbis-spine-ink': inkFor(shade) });
}
