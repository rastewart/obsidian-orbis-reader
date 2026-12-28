// A book's text as lines, for building a table of contents (`find-toc.ts`), and the way back from a line's place to its
// element, for the links in one (`built-toc.ts`).
//
// **A place is a count of letters, not a path through the elements.** The page on screen and the copy that search and
// the exports read have the same text, but not always the same elements: the page is parsed as HTML, which gives a table
// its missing `<tbody>` and ends a `<p>` at a `<div>`, and it has lost its frames and scripts (`book-html-guard.ts`). A
// path from one led to the wrong place in the other. Whitespace isn't counted, since a parser can drop some.

import type { BookLine } from '../find-toc';
import type { RawSection } from './foliate-view';

/** The elements that start a new line. */
const BLOCK =
  'address, article, aside, blockquote, body, center, dd, div, dl, dt, figcaption, figure, footer, form, h1, h2, h3, ' +
  'h4, h5, h6, header, hr, li, main, nav, ol, p, pre, section, table, td, th, tr, ul';
const HEADING = 'h1, h2, h3, h4, h5, h6';
/** Text that is never shown, or that the page on screen has lost. */
const UNSEEN = 'script, style, template, iframe, noembed, noframes';

/** A line, and where it is in its part of the book: how many letters are before it. */
export interface PlacedLine extends BookLine {
  at: number;
}

const wordsIn = (text: string): number => text.split(/\s+/).filter(Boolean).length;
const lettersIn = (text: string): number => text.replace(/\s+/g, '').length;

/**
 * The lines of one part of a book, in order. `words` is how many words of the book are before it.
 *
 * A line is the text from the start of one block to the start or end of the next, or to a line break, as it is read:
 * text in a box and then in a paragraph inside it is two lines.
 */
export function linesOf(doc: Document, section: number, words: number): PlacedLine[] {
  const { body } = doc;
  if (!body) return [];
  const lines: PlacedLine[] = [];
  let before = words;
  let at = 0;
  let text = '';
  let block: Element = body;
  /** The blocks that have had a line. */
  const begun = new Set<Element>();
  const endLine = (): void => {
    const line = text.replace(/\s+/g, ' ').trim();
    text = '';
    if (!line) return;
    lines.push({
      text: line,
      words: before,
      section,
      heading: !!block.closest(HEADING),
      begins: !begun.has(block),
      at,
    });
    // A box begins where the first line inside it does.
    for (let el: Element | null = block; el && !begun.has(el); el = el.parentElement) begun.add(el);
    before += wordsIn(line);
    at += lettersIn(line);
  };
  const readElement = (el: Element): void => {
    if (el.localName === 'br') return endLine();
    if (el.matches(UNSEEN)) return;
    const outer = block;
    const isBlock = el.matches(BLOCK);
    if (isBlock) {
      endLine();
      block = el;
    }
    readChildren(el);
    if (!isBlock) return;
    endLine();
    block = outer;
  };
  const readChildren = (parent: Element): void => {
    for (const child of Array.from(parent.childNodes)) {
      if (child.nodeType === Node.TEXT_NODE) text += child.nodeValue ?? '';
      else if (child.nodeType === Node.ELEMENT_NODE) readElement(child as Element);
    }
  };
  readChildren(body);
  endLine();
  return lines;
}

/** Where a link leads: a part of the book, and what in it. Null or 0 is the start of the part. */
export interface LinkTarget {
  index: number;
  anchor(doc: Document): unknown;
}

/** What `bookLinesOf` reads. */
export interface BookLines {
  lines: PlacedLine[];
  leadsTo: Map<string, number>;
  starts: Map<string, number>;
}

/** Adds where `links` into one part lead to `read`, before that part's own `lines` are. `words` are those before it. */
function addLinks(
  read: BookLines,
  links: ReadonlyArray<[string, LinkTarget]>,
  doc: Document,
  lines: PlacedLine[],
  words: number
): void {
  for (const [href, target] of links) {
    if (!lines.length) {
      read.starts.set(href, words);
      continue;
    }
    const at = lettersBefore(doc, target.anchor(doc));
    const line = Math.max(
      0,
      lines.findLastIndex((l) => l.at <= at)
    );
    read.leadsTo.set(href, read.lines.length + line);
    read.starts.set(href, lines[line].words);
  }
}

/**
 * The lines of a whole book, and the line that each of `links` leads to, by its `href`. A part that can't be read has
 * no lines, and neither does a page with only a picture, so `leadsTo` leaves out a link to one. `starts` has the picture
 * too: it's how many words are before the place that each link leads to.
 *
 * `goOn` is asked before each part, and can wait. Reading stops there when it says false.
 */
export async function bookLinesOf(
  sections: readonly RawSection[],
  links: ReadonlyMap<string, LinkTarget> = new Map(),
  goOn: () => Promise<boolean> = () => Promise.resolve(true)
): Promise<BookLines> {
  const read: BookLines = { lines: [], leadsTo: new Map(), starts: new Map() };
  let words = 0;
  for (const [i, section] of sections.entries()) {
    if (!(await goOn())) break;
    const doc = await section.createDocument?.().catch(() => null);
    if (!doc) continue;
    const found = linesOf(doc, i, words);
    addLinks(
      read,
      [...links].filter(([, target]) => target.index === i),
      doc,
      found,
      words
    );
    for (const line of found) read.lines.push(line); // one file can have more lines than a call can take
    const last = found.at(-1);
    if (last) words = last.words + wordsIn(last.text);
  }
  return read;
}

/** A text node, and how many letters are before it and after its last one. */
interface TextRun {
  node: Node;
  from: number;
  to: number;
}

/** Each document's text, since a page asks for all of its chapters at every turn. */
const runsOf = new WeakMap<Document, TextRun[]>();

function readRuns(doc: Document): TextRun[] {
  const runs: TextRun[] = [];
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => {
    if (node.nodeType === Node.TEXT_NODE) return NodeFilter.FILTER_ACCEPT;
    return (node as Element).matches(UNSEEN) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP;
  });
  let from = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const to = from + lettersIn(node.nodeValue ?? '');
    if (to > from) runs.push({ node, from, to });
    from = to;
  }
  runsOf.set(doc, runs);
  return runs;
}

/** How many letters of its document are before what a link's anchor gives: an element, a range, or nothing. */
function lettersBefore(doc: Document, target: unknown): number {
  const node = ((target as Range | null)?.startContainer ?? target) as Node | null;
  if (!node?.compareDocumentPosition) return 0;
  const runs = runsOf.get(doc) ?? readRuns(doc);
  const isBefore = (run: TextRun): boolean =>
    (node.compareDocumentPosition(run.node) & Node.DOCUMENT_POSITION_PRECEDING) !== 0;
  return firstRun(runs, (run) => !isBefore(run))?.from ?? runs.at(-1)?.to ?? 0;
}

/** The first run that `is` true of, when it's true of every one after it. By halves, since a file can have 100,000. */
function firstRun(runs: readonly TextRun[], is: (run: TextRun) => boolean): TextRun | undefined {
  let low = 0;
  let high = runs.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (is(runs[middle])) high = middle;
    else low = middle + 1;
  }
  return runs[low];
}

/** The run holding the letter after the first `at`. */
const runAt = (runs: readonly TextRun[], at: number): TextRun | undefined => firstRun(runs, (run) => run.to > at);

/** The block with `at` letters of its document before it, or null past the end. */
export function blockAt(doc: Document, at: number): Element | null {
  if (!doc.body) return null;
  let run = runAt(runsOf.get(doc) ?? readRuns(doc), at);
  if (run && !run.node.isConnected) run = runAt(readRuns(doc), at);
  return run?.node.parentElement?.closest(BLOCK) ?? null;
}
