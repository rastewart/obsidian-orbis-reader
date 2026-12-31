// The rows a bookshelf's books stand on: one long shelf on a dashboard, and a bookcase in Show all.

import { guardDragSwipe } from '../ui-utils';
import { shareOut } from './bookshelf';

/** The space between two books, and at each end of a shelf, in px. The same as in the styles, `.orbis-shelf-row`. */
const GAP = 3;
const ENDS = 12;

/** Put books on a shelf, from one place in the order up to another. */
type Fill = (row: HTMLElement, from: number, to: number) => void;

export interface ShelfRows {
  /** Lay the rows out for this width. Returns whether any book is drawn anew. */
  arrange: (width: number) => boolean;
  /** The rows are on the page and have their size. Called again each time their width changes. */
  ready: () => void;
  stop: () => void;
}

/** A dashboard's shelf: every book on one row, which scrolls sideways and goes back to where it was. */
export class LongShelf implements ShelfRows {
  private row: HTMLElement | null = null;
  private restored = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly count: number,
    private readonly fill: Fill,
    /** Where it was, kept by the view from one draw to the next. */
    private readonly place: { get: () => number; set: (left: number) => void }
  ) {}

  arrange(): boolean {
    if (this.row) return false;
    const row = this.root.createDiv({ cls: 'orbis-shelf-row' });
    this.row = row;
    guardDragSwipe(row);
    this.fill(row, 0, this.count);
    row.addEventListener(
      'scroll',
      () => {
        // Not before it's back: the Library gives the focus back first, which scrolls a shelf not yet full length.
        if (this.restored) this.place.set(row.scrollLeft);
      },
      { passive: true }
    );
    return true;
  }

  ready(): void {
    if (this.restored || !this.row) return;
    this.row.scrollLeft = this.place.get();
    this.restored = true;
  }

  stop(): void {}
}

interface BookcaseOptions {
  /** How wide each book is, in px, in order. */
  widths: readonly number[];
  fill: Fill;
  /** The place of the book that's out, when it's one of these. */
  out: () => number | null;
  /** The place of the book that had the focus last, when it's one of these. */
  focused: () => number | null;
}

/**
 * The shelves of Show all: as many as the books need at this width, one under another.
 *
 * **Each shelf is a row of its own.** A book that's out needs the room of several others, and only its own shelf moves
 * to make it. One long row that wraps would move every book after it, on every shelf below.
 *
 * **Only the shelves near the screen have books on them.** Every shelf is the same height with or without them, so the
 * page has its full length from the start and scrolls like any other.
 */
export class Bookcase implements ShelfRows {
  private rows: HTMLElement[] = [];
  /** The first book on each shelf. */
  private starts: number[] = [];
  private readonly filled = new Set<number>();
  /** A book on the screen and how far down its shelf is, to come back to when the width changes. */
  private place: { book: number; top: number } | null = null;
  private scroller: HTMLElement | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly options: BookcaseOptions
  ) {}

  arrange(width: number): boolean {
    const starts = shareOut(this.options.widths, Math.floor(width) - 2 * ENDS, GAP);
    if (starts.length === this.starts.length && starts.every((start, i) => start === this.starts[i])) return false;
    this.starts = starts;
    this.filled.clear();
    const { activeElement } = this.root.ownerDocument;
    const focus = this.root.contains(activeElement) ? (activeElement as HTMLElement).dataset.orbisFocus : undefined;
    this.root.empty();
    this.rows = starts.map(() => {
      const row = this.root.createDiv({ cls: 'orbis-shelf-row is-fixed' });
      // Only the shelf of a book that's out has anywhere to scroll.
      guardDragSwipe(row, () => row.scrollWidth > row.clientWidth);
      return row;
    });
    // These two at once, wherever they are: the Library gives the focus back before the shelf is on the page.
    for (const book of [this.options.out(), this.options.focused()]) if (book !== null) this.fillRow(this.rowOf(book));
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

  stop(): void {
    this.scroller?.removeEventListener('scroll', this.fillNear);
  }

  /** Fill the shelves on the screen, and a screen's height above and below it. */
  private readonly fillNear = (): void => {
    const measured = this.measure();
    if (!measured) return;
    const { view, top, pitch } = measured;
    const at = (y: number): number => Math.max(0, Math.min(this.rows.length - 1, Math.floor((y - top) / pitch)));
    for (let i = at(view.top - view.height); i <= at(view.bottom + view.height); i++) this.fillRow(i);

    const out = this.options.out();
    const outTop = out === null ? 0 : top + this.rowOf(out) * pitch;
    if (out !== null && outTop < view.bottom && outTop + pitch > view.top) {
      this.place = { book: out, top: outTop - view.top };
    } else if (top < view.top && top + this.rows.length * pitch > view.top) {
      const first = at(view.top);
      // The same book while its shelf is still the first one, so turning a phone and turning it back changes nothing.
      const same = this.place && this.rowOf(this.place.book) === first ? this.place.book : null;
      this.place = { book: same ?? this.starts[first], top: top + first * pitch - view.top };
    } else this.place = null;
  };

  private fillRow(i: number): void {
    if (this.filled.has(i)) return;
    this.filled.add(i);
    this.options.fill(this.rows[i], this.starts[i], this.starts[i + 1] ?? this.options.widths.length);
  }

  /** The shelf a book is on. */
  private rowOf(book: number): number {
    const next = this.starts.findIndex((start) => start > book);
    return (next === -1 ? this.starts.length : next) - 1;
  }

  /** Scroll so the book that was in `place` is as far down the screen as it was. */
  private goBack(): void {
    const measured = this.place && this.measure();
    if (!this.place || !measured) return;
    const { view, top, pitch } = measured;
    if (this.scroller) this.scroller.scrollTop += top + this.rowOf(this.place.book) * pitch - view.top - this.place.top;
  }

  /** Where the first shelf is, and how far it is from one to the next. Null while there is nothing on the screen. */
  private measure(): { view: DOMRect; top: number; pitch: number } | null {
    const first = this.rows[0]?.getBoundingClientRect();
    if (!this.scroller || !first?.height) return null;
    const last = this.rows[this.rows.length - 1].getBoundingClientRect();
    const pitch = this.rows.length > 1 ? (last.top - first.top) / (this.rows.length - 1) : first.height;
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
