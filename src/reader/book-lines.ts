// A book's text as lines, for building a table of contents (`build-toc.ts`).

import type { BookLine } from '../build-toc';

/** The elements that start a new line. */
const BLOCK =
  'address, article, aside, blockquote, body, center, dd, div, dl, dt, figcaption, figure, footer, form, h1, h2, h3, ' +
  'h4, h5, h6, header, hr, li, main, nav, ol, p, pre, section, table, td, th, tr, ul';
const HEADING = 'h1, h2, h3, h4, h5, h6';

/** A line, and the block that it's in. */
export interface PlacedLine extends BookLine {
  block: Element;
}

const wordsIn = (text: string): number => text.split(/\s+/).filter(Boolean).length;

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
      block,
    });
    // A box begins where the first line inside it does.
    for (let el: Element | null = block; el && !begun.has(el); el = el.parentElement) begun.add(el);
    before += wordsIn(line);
  };
  const read = (node: Node): void => {
    if (node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE) {
      text += node.nodeValue ?? '';
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    if (el.localName === 'br') return endLine();
    if (el.matches('script, style, template')) return;
    const outer = block;
    const isBlock = el.matches(BLOCK);
    if (isBlock) {
      endLine();
      block = el;
    }
    for (const child of Array.from(el.childNodes)) read(child);
    if (!isBlock) return;
    endLine();
    block = outer;
  };
  read(body);
  return lines;
}
