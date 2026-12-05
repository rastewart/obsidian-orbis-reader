// The book's text around a recall entry, for **Show in context** on a review card: the paragraph it is in, with its
// own words marked, so the reader sees it as the book has it without leaving the review.
//
// See docs/design/look-up-recall-list.md, Reviewing when the reader likes.

/** The paragraph around an entry, cut where its words are. */
export interface EntryContext {
  before: string;
  words: string;
  after: string;
}

/** The elements that make a paragraph of a book's text. */
const BLOCKS = 'p, li, blockquote, dd, dt, td, th, h1, h2, h3, h4, h5, h6, pre, figcaption';

/** About how much text each side of the words keeps, cut at a space, with … where it was cut. */
const MOST_EACH_SIDE = 600;

function blockOf(node: Node): Element | null {
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  return el?.closest(BLOCKS) ?? el;
}

function collapse(text: string): string {
  return text.replace(/\s+/g, ' ');
}

/**
 * The paragraph `range` is in, from the start of the paragraph it starts in to the end of the one it ends in, so a
 * passage over several paragraphs has all of them. Long paragraphs are cut, about 600 characters each side.
 */
export function contextAround(range: Range): EntryContext | null {
  const doc = range.startContainer.ownerDocument;
  const first = blockOf(range.startContainer);
  const last = blockOf(range.endContainer);
  if (!doc || !first || !last) return null;
  const before = doc.createRange();
  before.setStart(first, 0);
  before.setEnd(range.startContainer, range.startOffset);
  const after = doc.createRange();
  after.setStart(range.endContainer, range.endOffset);
  after.setEnd(last, last.childNodes.length);
  let head = collapse(before.toString()).trimStart();
  let tail = collapse(after.toString()).trimEnd();
  const words = collapse(range.toString());
  if (!words.trim()) return null;
  if (head.length > MOST_EACH_SIDE) head = `…${head.slice(head.indexOf(' ', head.length - MOST_EACH_SIDE))}`;
  if (tail.length > MOST_EACH_SIDE) tail = `${tail.slice(0, tail.lastIndexOf(' ', MOST_EACH_SIDE))}…`;
  return { before: head, words, after: tail };
}
