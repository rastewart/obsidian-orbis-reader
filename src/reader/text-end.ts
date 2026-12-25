// Whether a page holds the end of a chapter, of a finish-by goal's end point or of the book. Locations are too coarse
// for it: one is about 250 words, so a chapter's last can start a page or two before its text ends, and its closing
// lines can be in the next chapter's first. So the end is found by characters, as the location index counts them.
//
// See docs/design/reading-streaks-and-goals.md, Chapters read.

import type { SectionTexts } from './location-math';

/** The text on a page, as characters from the start of the book. */
export interface PageChars {
  from: number;
  to: number;
}

/** Text added to the stretches read or heard, which stay in order with no two touching. */
export function withStretch(stretches: readonly PageChars[], { from, to }: PageChars): PageChars[] {
  const apart = stretches.filter((s) => s.to < from || s.from > to);
  const joined = stretches.filter((s) => s.to >= from && s.from <= to);
  const all = { from: Math.min(from, ...joined.map((s) => s.from)), to: Math.max(to, ...joined.map((s) => s.to)) };
  return [...apart, all].sort((a, b) => a.from - b.from);
}

/** The stretches with some text taken out of them. */
export function withoutStretch(stretches: readonly PageChars[], { from, to }: PageChars): PageChars[] {
  return stretches
    .flatMap((s) => [
      { from: s.from, to: Math.min(s.to, from) },
      { from: Math.max(s.from, to), to: s.to },
    ])
    .filter((s) => s.to > s.from);
}

/** Where some text ends: its last location, and the character after its last. */
interface TextEnd {
  last: number;
  /** Null where the book's characters aren't known, which leaves the location to go by. */
  char: number | null;
  /** The end of the book, which nothing follows. */
  ofBook?: boolean;
}

/** A page being left, and the text on the page shown next, null when there is none. */
export interface LeftPage {
  locs: readonly number[];
  chars: PageChars | null;
  next: PageChars | null;
}

/** How far short of an end a page may stop and still hold it, in characters: a mark the page's range leaves out. */
const END_SLACK = 5;

/**
 * How much of a page is before an end that it holds, 0 to 1, or null when it doesn't hold it. That share of the page's
 * time is all the end needs, so closing the book on a chapter's last lines counts it, whatever follows on the page.
 *
 * **A page also holds an end just after it when the next page is past it**: what lies between is text the book doesn't
 * show, such as notes that open as pop-ups, and waiting for it would never count the chapter. `locChars` is the
 * characters in a location, the most that may be passed over so, since a link can leave a page for anywhere.
 */
export function shareToEnd(page: LeftPage, end: TextEnd, locChars: number): number | null {
  const { chars, next } = page;
  if (!chars || end.char === null) return page.locs.includes(end.last) ? 1 : null;
  // A picture or an empty page at the very end starts where the book's text ends.
  if (chars.from >= end.char) return end.ofBook && page.locs.includes(end.last) ? 1 : null;
  const short = end.char - chars.to;
  if (short <= END_SLACK) return Math.min(1, (end.char - chars.from) / Math.max(1, chars.to - chars.from));
  return next !== null && next.from >= end.char && short <= locChars ? 1 : null;
}

/**
 * The text a page shows, by its range in section `index`. Blank text after it is taken in, so a page that ends with a
 * chapter's last word reaches the heading that starts the next page, and so are sections with no words, such as a
 * picture between two chapters. So is blank text before a section's first word. `atSectionEnd` is whether the
 * section's last page is on screen: text the section hides after it isn't waited for. Null where the index has no
 * characters or the range is no longer in a page.
 */
export function pageChars(
  range: Range | null,
  index: number,
  atSectionEnd: boolean,
  { sectionCharCounts, sectionWordCounts }: SectionTexts
): PageChars | null {
  const size = sectionCharCounts[index];
  const body = range?.startContainer.ownerDocument?.body;
  if (!range || !body || size === undefined) return null;
  const before = sectionCharCounts.slice(0, index).reduce((sum, n) => sum + n, 0);
  const text = body.textContent ?? '';
  const offsetOf = (node: Node, offset: number): number => {
    const upTo = body.ownerDocument.createRange();
    upTo.setStart(body, 0);
    upTo.setEnd(node, offset);
    return upTo.toString().length;
  };
  try {
    const top = Math.min(size, offsetOf(range.startContainer, range.startOffset));
    const from = text.slice(0, top).trim() ? top : 0;
    let to = offsetOf(range.endContainer, range.endOffset);
    while (to < text.length && !text[to]?.trim()) to++;
    if (!atSectionEnd && to < text.length) return { from: before + from, to: before + Math.min(size, to) };
    let end = before + size;
    for (let i = index + 1; sectionWordCounts[i] === 0; i++) end += sectionCharCounts[i] ?? 0;
    return { from: before + from, to: end };
  } catch {
    return null;
  }
}
