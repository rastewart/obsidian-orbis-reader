// Where the text in view ends in Scrolled mode. Foliate gives a page's size with its position only in Paged mode, so
// in Scrolled mode the end it reports is the top again, and the words in view can't be told from it.

/** What is read of Foliate's paginator. A fixed-layout book's renderer has none of these. */
export interface ScrolledRenderer {
  scrolled?: boolean;
  /** The height of the view, and of the whole section in it, in pixels. */
  size?: number;
  viewSize?: number;
  /** How far down the section the top of the view is, in pixels. */
  start?: number;
  /** Where it has scrolled to, which can be set. Below 0 in a book set in vertical lines. */
  containerPosition?: number;
  /** `anchor` gives how far down the section to go, 0 to 1. */
  goTo?(target: { index: number; anchor: () => number }): Promise<void>;
  /** Lays the section out again, at the same place. */
  render?(): void;
}

/**
 * The end of the view as a position in the book, 0 to 1, or `reported` when the book isn't scrolled. `ends` are the
 * positions the sections start at, with 1 after the last, and `index` is the section on screen.
 */
export function endOfView(
  renderer: ScrolledRenderer | undefined,
  ends: readonly number[],
  index: number,
  from: number | undefined,
  reported: number | undefined
): number | undefined {
  const start = ends[index];
  const end = ends[index + 1];
  if (!renderer?.scrolled || !renderer.size || !renderer.viewSize) return reported;
  if (from === undefined || start === undefined || end === undefined) return reported;
  return Math.min(end, from + (renderer.size / renderer.viewSize) * (end - start));
}

/** Whether a view that ends at `to` shows the end of its section, to a thousandth of it: scrolling stops short of it. */
export function endsSection(ends: readonly number[], index: number, to: number | undefined): boolean {
  const start = ends[index];
  const end = ends[index + 1];
  if (to === undefined || start === undefined || end === undefined) return false;
  return end - to <= (end - start) / 1000;
}
