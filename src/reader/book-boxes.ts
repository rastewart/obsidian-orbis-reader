// Drop caps, and boxes with a width of their own: the parts of a book's layout that the display style would spoil.
//
// **Read before the display styles go in**, as `tagBodyText` reads the body text: both passes ask the browser what the
// book says, and tag what they find. `bookBoxesCss` styles the tags.

/** On the element holding a floated first letter that takes its line spacing from the paragraph. */
export const DROP_CAP = 'orbis-drop-cap';
/** On a box directly in `body` that the book gives a width, so its own margins place it. */
export const OWN_WIDTH = 'orbis-own-width';
/** The letter's size over the paragraph's, for `bookBoxesCss`. */
const DROP_CAP_SIZE = '--orbis-drop-cap-size';

/** How much larger than its paragraph a floated letter is before it counts as a drop cap. */
const MIN_SIZE = 1.4;
/** A quotation mark, a letter and a mark after it. More is a floated word or note, not a drop cap. */
const MAX_LETTERS = 3;

/** A block's first text that isn't blank: an empty anchor or a page number with no text can come before it. */
function firstText(block: Element): Node | null {
  const texts = block.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let text = texts.nextNode();
  while (text && !text.textContent?.trim()) text = texts.nextNode();
  return text;
}

/** The floated element that a paragraph's first letter is in, or null. */
function floatedStart(block: Element, win: Window): HTMLElement | null {
  for (let el = firstText(block)?.parentElement; el && el !== block; el = el.parentElement) {
    if ((el.textContent ?? '').trim().length > MAX_LETTERS) return null;
    // `cssFloat` is the property's name in script.
    if (win.getComputedStyle(el).cssFloat === 'left') return el;
  }
  return null;
}

/** Whether a letter's line height comes from its paragraph: the same length, or the same multiple of the font size. */
function inheritsLineHeight(letter: CSSStyleDeclaration, block: CSSStyleDeclaration): boolean {
  if (letter.lineHeight === block.lineHeight) return true;
  const times = (style: CSSStyleDeclaration) => Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize);
  return Math.abs(times(letter) - times(block)) < 0.01;
}

/** Tag the drop caps among a chapter's body text blocks. One whose line height the book sets is left as it is. */
export function tagDropCaps(blocks: Iterable<Element>, win: Window): void {
  const found: { letter: HTMLElement; size: number }[] = [];
  for (const block of blocks) {
    const letter = floatedStart(block, win);
    if (!letter) continue;
    const own = win.getComputedStyle(letter);
    const around = win.getComputedStyle(block);
    const size = Number.parseFloat(own.fontSize) / Number.parseFloat(around.fontSize);
    if (size >= MIN_SIZE && inheritsLineHeight(own, around)) found.push({ letter, size });
  }
  for (const { letter, size } of found) {
    letter.classList.add(DROP_CAP);
    letter.style.setProperty(DROP_CAP_SIZE, size.toFixed(2));
  }
}

/**
 * Tag the boxes directly in `body` that the book gives a width.
 *
 * With the page not laid out, a computed width is what the book wrote, and `auto` when it wrote none. Laid out, it is
 * always a length, so `body` is taken out of the layout while the widths are read.
 */
export function tagOwnWidths(doc: Document, win: Window): void {
  const boxes = Array.from(doc.body.children).filter((el) => el.localName === 'div');
  if (!boxes.length) return;
  const { style } = doc.body;
  const [display, priority] = [style.getPropertyValue('display'), style.getPropertyPriority('display')];
  style.setProperty('display', 'none', 'important');
  const wide = boxes.filter((el) => !/^(auto|)$/.test(win.getComputedStyle(el).width));
  if (display) style.setProperty('display', display, priority);
  else style.removeProperty('display');
  for (const el of wide) el.classList.add(OWN_WIDTH);
}

/** The boxes a book sets text and pictures in. Not tables, whose cells decide their width. */
const BOXES =
  'div, p, figure, figcaption, section, article, aside, header, footer, main, center, blockquote, pre, hr, ul, ol, dl, h1, h2, h3, h4, h5, h6';

/**
 * The rules for drop caps and boxes, at a line spacing of `lineHeight`.
 *
 * **A drop cap's box is its letter.** It inherits the paragraph's line spacing, multiplied by its own size, which put
 * the letter low and indented a line too many. The box ends at the letter's foot, and the margin puts the top
 * of the letter level with the capitals beside it. The gap after it gives way to the book's own.
 *
 * **No box is wider than its column.** A picture's box is often as wide as the picture was, such as 550 pixels, and on a
 * phone its caption ran into the next page. `:where` gives way to any limit the book sets. The limit is on the inline
 * size, the height in vertical text.
 */
export function bookBoxesCss(lineHeight: number): string[] {
  const down = (lineHeight / 2 - 0.375).toFixed(3);
  return [
    `.${DROP_CAP} { line-height: 0.75 !important; margin-top: calc(${down}em / var(${DROP_CAP_SIZE}, 2.5)) !important; }`,
    `:where(.${DROP_CAP}) { padding-right: 0.08em; }`,
    `:where(${BOXES}) { max-inline-size: 100%; }`,
    // The text fills the page, whose margins are the reader's (foliate's gap), and so does a wrapper around it. A box with a width keeps its place in the page.
    'body { margin-left: 0 !important; margin-right: 0 !important; max-width: none !important; }',
    `body > div:not(.${OWN_WIDTH}) { max-width: none !important; margin-left: 0 !important; margin-right: 0 !important; }`,
  ];
}
