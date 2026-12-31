// The rows a bookshelf's books stand on: one long shelf on a dashboard, and a bookcase in Show all.
//
// **Only the books near the screen are on the page.** Opening a book moves every book after it, so a long shelf that
// held a large collection would lag. Both kinds are made of parts, whose size is known without their books: a part is
// filled as it comes near the screen and cleared when it's far away, and nothing else moves.

import { guardDragSwipe } from '../ui-utils';
import { shareOut } from './bookshelf';

/** The space between two books, and at each end of a shelf, in px. The same as in the styles, `.orbis-shelf-row`. */
const GAP = 3;
const ENDS = 12;
/** How many books are in one part of a long shelf. */
const PART_BOOKS = 16;

/** The books, as the rows need them. Each is known by its place in the order. */
export interface ShelfBooks {
  /** How wide each book is, in px. */
  widths: readonly number[];
  /** Put books in a part of a shelf, from one place in the order up to another. */
  fill: (row: HTMLElement, part: HTMLElement, from: number, to: number) => void;
  /** The same books are about to leave the page. */
  clear: (from: number, to: number) => void;
  /** The book that's out, when it's one of these. */
  out: () => number | null;
  /**
   * The book that Tab goes to. It stays on the page wherever the page is scrolled to, and so does the one that's out.
   */
  stop: () => number;
}

export interface ShelfRows {
  /** How many books there are. */
  readonly count: number;
  /** Lay the rows out for this width. Returns whether any book is drawn anew. */
  arrange: (width: number) => boolean;
  /** The rows are on the page and have their size. Called again each time their width changes. */
  ready: () => void;
  /** Have a book on the page, so it can take the focus. */
  reveal: (book: number) => void;
  /** The books on the same shelf as this one, or on the shelf `step` below it. Null when there's no such shelf. */
  line: (book: number, step: number) => { from: number; to: number } | null;
  stop: () => void;
}

/** The parts of a shelf or a bookcase, with their books on the page or not. */
class Parts {
  /** The first book of each part. */
  starts: readonly number[] = [];
  els: readonly HTMLElement[] = [];
  private readonly filled = new Set<number>();

  constructor(private readonly books: ShelfBooks) {}

  /** Start again with other parts, all of them empty. */
  set(starts: readonly number[], els: readonly HTMLElement[]): void {
    for (const i of this.filled) this.books.clear(this.starts[i], this.endOf(i));
    this.filled.clear();
    this.starts = starts;
    this.els = els;
  }

  /** The place after a part's last book. */
  endOf(i: number): number {
    return this.starts[i + 1] ?? this.books.widths.length;
  }

  /** The part a book is in. */
  of(book: number): number {
    const next = this.starts.findIndex((start) => start > book);
    return (next === -1 ? this.starts.length : next) - 1;
  }

  fill(i: number): void {
    if (this.filled.has(i) || !this.els[i]) return;
    this.filled.add(i);
    const el = this.els[i];
    el.addClass('is-filled');
    this.books.fill(el.closest<HTMLElement>('.orbis-shelf-row') ?? el, el, this.starts[i], this.endOf(i));
  }

  /**
   * Fill the parts from `first` to `last`, about three screens of them, and clear the ones over a screen from those.
   */
  show(first: number, last: number): void {
    const slack = Math.ceil((last - first + 1) / 3);
    const kept = [this.books.out(), this.books.stop()].flatMap((book) => (book === null ? [] : [this.of(book)]));
    for (const i of [...this.filled]) {
      if ((i >= first - slack && i <= last + slack) || kept.includes(i)) continue;
      this.filled.delete(i);
      this.books.clear(this.starts[i], this.endOf(i));
      this.els[i].empty();
      this.els[i].removeClass('is-filled');
    }
    for (const i of kept) this.fill(i);
    for (let i = first; i <= last; i++) this.fill(i);
  }
}

/** A dashboard's shelf: every book on one row, which scrolls sideways and goes back to where it was. */
export class LongShelf implements ShelfRows {
  private row: HTMLElement | null = null;
  private restored = false;
  private readonly parts: Parts;
  readonly count: number;

  constructor(
    private readonly root: HTMLElement,
    private readonly books: ShelfBooks,
    /** Where it was, kept by the view from one draw to the next. */
    private readonly place: { get: () => number; set: (left: number) => void }
  ) {
    this.parts = new Parts(books);
    this.count = books.widths.length;
  }

  arrange(width: number): boolean {
    if (this.row) return false;
    const row = this.root.createDiv({ cls: 'orbis-shelf-row' });
    this.row = row;
    guardDragSwipe(row);
    const { widths } = this.books;
    const starts = widths.flatMap((_, i) => (i % PART_BOOKS === 0 ? [i] : []));
    // Before the shelf is on the page there is nothing to measure, so where each part will be is added up instead.
    const left = Math.abs(this.place.get());
    const near: number[] = [];
    let end = ENDS;
    const els = starts.map((start, i) => {
      const part = widths.slice(start, start + PART_BOOKS);
      const wide = part.reduce((sum, each) => sum + each + GAP, -GAP);
      if (end + wide > left - width && end < left + 2 * width) near.push(i);
      end += wide + GAP;
      const el = row.createDiv({ cls: 'orbis-shelf-part' });
      el.setCssProps({ '--orbis-shelf-part': `${wide}px` });
      return el;
    });
    this.parts.set(starts, els);
    this.parts.show(near[0] ?? 0, near[near.length - 1] ?? 0);
    row.addEventListener('scroll', this.scrolled, { passive: true });
    return true;
  }

  ready(): void {
    if (!this.row) return;
    if (!this.restored) this.row.scrollLeft = this.place.get();
    this.restored = true;
    this.fillNear();
  }

  reveal(book: number): void {
    this.parts.fill(this.parts.of(book));
  }

  line(_book: number, step: number): { from: number; to: number } | null {
    return step ? null : { from: 0, to: this.count };
  }

  stop(): void {}

  private readonly scrolled = (): void => {
    // Not before it's back: the Library gives the focus back first, which scrolls a shelf that isn't laid out yet.
    if (!this.restored || !this.row) return;
    this.place.set(this.row.scrollLeft);
    this.fillNear();
  };

  /** Fill the parts on the screen, and a screen's width before and after it. */
  private fillNear(): void {
    const view = this.row?.getBoundingClientRect();
    if (!view?.width) return;
    const near = this.parts.els.flatMap((el, i) => {
      const { left, right } = el.getBoundingClientRect();
      return right > view.left - view.width && left < view.right + view.width ? [i] : [];
    });
    if (near.length) this.parts.show(near[0], near[near.length - 1]);
  }
}

/**
 * The shelves of Show all: as many as the books need at this width, one under another.
 *
 * **Each shelf is a row of its own.** A book that's out needs the room of several others, and only its own shelf moves
 * to make it. One long row that wraps would move every book after it, on every shelf below.
 */
export class Bookcase implements ShelfRows {
  /** Each part is one shelf. */
  private readonly parts: Parts;
  /** A book on the screen and how far down its shelf is, to come back to when the width changes. */
  private place: { book: number; top: number } | null = null;
  private scroller: HTMLElement | null = null;
  readonly count: number;

  constructor(
    private readonly root: HTMLElement,
    private readonly books: ShelfBooks
  ) {
    this.parts = new Parts(books);
    this.count = books.widths.length;
  }

  arrange(width: number): boolean {
    const starts = shareOut(this.books.widths, Math.floor(width) - 2 * ENDS, GAP);
    const was = this.parts.starts;
    if (starts.length === was.length && starts.every((start, i) => start === was[i])) return false;
    const { activeElement } = this.root.ownerDocument;
    const focus = this.root.contains(activeElement) ? (activeElement as HTMLElement).dataset.orbisFocus : undefined;
    this.root.empty();
    const rows = starts.map(() => {
      const row = this.root.createDiv({ cls: 'orbis-shelf-row is-fixed' });
      // Only the shelf of a book that's out has anywhere to scroll.
      guardDragSwipe(row, () => row.scrollWidth > row.clientWidth);
      return row;
    });
    this.parts.set(starts, rows);
    // These two at once, wherever they are: the Library gives the focus back before the shelf is on the page.
    for (const book of [this.books.out(), this.books.stop()]) if (book !== null) this.reveal(book);
    if (focus) {
      const books = Array.from(this.root.querySelectorAll<HTMLElement>('[data-orbis-focus]'));
      books.find((el) => el.dataset.orbisFocus === focus)?.focus({ preventScroll: true });
    }
    this.goBack();
    return true;
  }

  ready(): void {
    if (!this.scroller) {
      this.scroller = this.root.closest<HTMLElement>('.orbis-library');
      this.scroller?.addEventListener('scroll', this.fillNear, { passive: true });
    }
    this.fillNear();
  }

  reveal(book: number): void {
    this.parts.fill(this.parts.of(book));
  }

  line(book: number, step: number): { from: number; to: number } | null {
    const i = this.parts.of(book) + step;
    return this.parts.els[i] ? { from: this.parts.starts[i], to: this.parts.endOf(i) } : null;
  }

  stop(): void {
    this.scroller?.removeEventListener('scroll', this.fillNear);
  }

  /** Fill the shelves on the screen, and a screen's height above and below it. */
  private readonly fillNear = (): void => {
    const measured = this.measure();
    if (!measured) return;
    const { view, top, pitch } = measured;
    const { length } = this.parts.els;
    const at = (y: number): number => Math.max(0, Math.min(length - 1, Math.floor((y - top) / pitch)));
    this.parts.show(at(view.top - view.height), at(view.bottom + view.height));

    const out = this.books.out();
    const outTop = out === null ? 0 : top + this.parts.of(out) * pitch;
    if (out !== null && outTop < view.bottom && outTop + pitch > view.top) {
      this.place = { book: out, top: outTop - view.top };
    } else if (top < view.top && top + length * pitch > view.top) {
      const first = at(view.top);
      // The same book while its shelf is still the first one, so turning a phone and turning it back changes nothing.
      const same = this.place && this.parts.of(this.place.book) === first ? this.place.book : null;
      this.place = { book: same ?? this.parts.starts[first], top: top + first * pitch - view.top };
    } else this.place = null;
  };

  /** Scroll so the book that was in `place` is as far down the screen as it was. */
  private goBack(): void {
    const measured = this.place && this.measure();
    if (!this.place || !this.scroller || !measured) return;
    const { view, top, pitch } = measured;
    this.scroller.scrollTop += top + this.parts.of(this.place.book) * pitch - view.top - this.place.top;
  }

  /** Where the first shelf is, and how far it is from one to the next. Null while there is nothing on the screen. */
  private measure(): { view: DOMRect; top: number; pitch: number } | null {
    const { els } = this.parts;
    const first = els[0]?.getBoundingClientRect();
    if (!this.scroller || !first?.height) return null;
    const last = els[els.length - 1].getBoundingClientRect();
    const pitch = els.length > 1 ? (last.top - first.top) / (els.length - 1) : first.height;
    return { view: this.scroller.getBoundingClientRect(), top: first.top, pitch };
  }
}

/** Add room at the end of a shelf, so it can't slide back as a book on it closes. Nothing is seen of it. */
export function holdRoom(row: HTMLElement, width: number): void {
  const held = row.querySelector<HTMLElement>('.orbis-shelf-room');
  const room = held ?? row.createDiv({ cls: 'orbis-shelf-room' });
  room.setCssProps({ '--orbis-shelf-room': `${width + (held?.offsetWidth ?? 0)}px` });
  room.removeClass('is-leaving');
}

/** Give the room back as the next book opens, which needs about as much. */
export function releaseRoom(row: HTMLElement): void {
  row.querySelector('.orbis-shelf-room')?.addClass('is-leaving');
}
