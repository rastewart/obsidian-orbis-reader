// A book's text as lines, for building a table of contents (`build-toc.ts`), and the way back from a line's place to its
// element, for the links in one (`built-toc.ts`).
//
// **A place is a count of letters, not a path through the elements.** The page on screen and the copy that search and
// the exports read have the same text, but not always the same elements: the page is parsed as HTML, which gives a table
// its missing `<tbody>` and ends a `<p>` at a `<div>`, and it has lost its frames and scripts (`book-html-guard.ts`). A
// path from one led to the wrong place in the other. Whitespace isn't counted, since a parser can drop some.

import type { BookLine } from '../build-toc';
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

/** The lines of a whole book. A part that can't be read has none. */
export async function bookLinesOf(sections: readonly RawSection[]): Promise<PlacedLine[]> {
  const lines: PlacedLine[] = [];
  let words = 0;
  for (const [i, section] of sections.entries()) {
    const doc = await section.createDocument?.().catch(() => null);
    if (!doc) continue;
    const found = linesOf(doc, i, words);
    const last = found[found.length - 1];
    if (last) words = last.words + wordsIn(last.text);
    lines.push(...found);
  }
  return lines;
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

/** The run holding the letter after the first `at`. */
function runAt(runs: readonly TextRun[], at: number): TextRun | undefined {
  let low = 0;
  let high = runs.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (runs[middle].to > at) high = middle;
    else low = middle + 1;
  }
  return runs[low];
}

/** The block with `at` letters of its document before it, or null past the end. */
export function blockAt(doc: Document, at: number): Element | null {
  if (!doc.body) return null;
  let run = runAt(runsOf.get(doc) ?? readRuns(doc), at);
  if (run && !run.node.isConnected) run = runAt(readRuns(doc), at);
  return run?.node.parentElement?.closest(BLOCK) ?? null;
}
