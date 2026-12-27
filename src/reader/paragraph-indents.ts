// Which paragraphs Paragraph indent changes, and which of them start a run.
//
// **Read before Orbis overrides anything**, as the rest of `tagBodyText` is: every answer comes from the book's own
// styles, and Paragraph spacing changes the margins this reads. So the tags are made when the chapter loads, whatever
// the setting is, and `paragraphIndentCss` styles them.
//
// **Two questions, each with a class.** `INDENT`: is this running text? Verse, quotations, lists and hanging indents
// are the book's layout and keep it. `INDENT_FIRST`: does it start a run? In print, the first paragraph after a
// heading, a picture or a break isn't indented, because nothing before it needs telling apart from it. After a letter
// or a verse quoted in the text, books differ, so there the book's own indent says.

import { DROP_CAP_TEXT } from './book-boxes';

/** On a paragraph whose indent the setting decides. */
export const INDENT = 'orbis-indent';
/** On one of those that starts a run, so it has no indent at any size. */
export const INDENT_FIRST = 'orbis-indent-first';

/** What a paragraph can be inside and be the book's layout rather than running text. */
const SET_APART = 'blockquote, li, dd, dt, td, th, figure, figcaption, aside, nav, header, footer, pre';
/** The elements a paragraph of text, or a heading, is written in. */
export const TEXT_BLOCKS =
  'p, div, li, dd, dt, blockquote, td, th, figcaption, section, article, aside, pre, h1, h2, h3, h4, h5, h6';
/** What ends a run of paragraphs, beside a block of other text, when it comes between two of them. */
const MEDIA = 'img, svg, hr, br, video, audio, object, table';
/** How much further in than the chapter's usual text a paragraph is before it is set apart, in font sizes. */
const SET_IN = 0.75;
/** How much more space than usual is above a paragraph before it starts a scene, in font sizes. */
const SCENE_GAP = 0.5;

const px = (length: string): number => Number.parseFloat(length) || 0;

/** The value that has the most weight. */
function commonest(values: Iterable<readonly [value: number, weight: number]>): number {
  const weights = new Map<number, number>();
  for (const [value, weight] of values) weights.set(value, (weights.get(value) ?? 0) + weight);
  let best = 0;
  let most = 0;
  for (const [value, weight] of weights) if (weight > most) [best, most] = [value, weight];
  return best;
}

/** Whether all of a paragraph's text is links, as in a contents page the book prints. */
function isAllLinks(el: Element, length: number): boolean {
  const links = Array.from(el.querySelectorAll('a[href]'));
  return links.length > 0 && links.reduce((n, a) => n + (a.textContent?.trim().length ?? 0), 0) >= length;
}

/** Whether a paragraph is a scene break drawn in characters, such as `* * *`. One in quotation marks is speech: “…” */
const isOrnament = (el: Element): boolean =>
  !/[\p{L}\p{N}\p{Pi}\p{Pf}"'„「『]/u.test(el.textContent ?? '') && !el.closest(SET_APART);

interface Paragraph {
  el: Element;
  /** Characters of text, which weighs it when the chapter's usual indent and margins are worked out. */
  length: number;
  fontSize: number;
  /** The book's own indent, in pixels. */
  indent: number;
  /** How far in both sides of it are, in pixels, with the boxes around it counted. */
  inset: number;
}

/** What a paragraph comes after when not another: a break, text set apart, or nothing, as it opens the file. */
type Before = 'break' | 'apart' | 'opening';

/** The body text `blocks` that are running text, in order, with what the book gives each. */
function runningText(win: Window, body: Element, blocks: readonly Element[]): Map<Element, Paragraph> {
  // How far in a box and the ones around it are. Many paragraphs share a parent, so each is worked out once.
  const insets = new Map<Element, number>([[body, 0]]);
  const insetOf = (el: Element): number => {
    const known = insets.get(el);
    if (known !== undefined) return known;
    const s = win.getComputedStyle(el);
    const own = px(s.marginLeft) + px(s.marginRight) + px(s.paddingLeft) + px(s.paddingRight);
    const inset = own + (el.parentElement ? insetOf(el.parentElement) : 0);
    insets.set(el, inset);
    return inset;
  };

  const read: Paragraph[] = [];
  for (const el of blocks) {
    if (!el.matches('p, div') || el.closest(SET_APART) || isOrnament(el)) continue;
    const s = win.getComputedStyle(el);
    const length = el.textContent?.trim().length ?? 0;
    // A negative indent hangs the first line out: a list, an index or verse.
    if (s.textIndent.startsWith('-') || isAllLinks(el, length)) continue;
    read.push({ el, length, fontSize: px(s.fontSize) || 16, indent: px(s.textIndent), inset: insetOf(el) });
  }
  const usual = commonest(read.map((p) => [Math.round(p.inset), p.length]));
  return new Map(read.filter((p) => p.inset <= usual + SET_IN * p.fontSize).map((p) => [p.el, p]));
}

/** The space above or below a paragraph. A box that it starts or ends adds its own. */
function spaceBeside(win: Window, body: Element, el: Element, edge: 'Top' | 'Bottom'): number {
  let gap = 0;
  for (let at: Element | null = el; at && at !== body; at = at.parentElement) {
    const s = win.getComputedStyle(at);
    gap = Math.max(gap, px(s[`margin${edge}`])) + px(s[`padding${edge}`]);
    if (edge === 'Top' ? at.previousElementSibling : at.nextElementSibling) break;
  }
  return gap;
}

/** The space between two paragraphs that follow each other: the larger of the two margins that meet. */
function spaceBetween(win: Window, body: Element, upper: Element, lower: Element): number {
  return Math.round(Math.max(spaceBeside(win, body, upper, 'Bottom'), spaceBeside(win, body, lower, 'Top')));
}

/** Whether an element between two paragraphs shows as something: not a wrapper, nor an empty anchor or page marker. */
function shows(win: Window, el: Element): boolean {
  if (el.matches(MEDIA)) return true;
  if (el.querySelector(TEXT_BLOCKS)) return false;
  // A line break or a space alone takes no room. A no-break space does, and makes a blank line.
  if (/[^ \t\r\n\f]/.test(el.textContent ?? '') || el.querySelector(MEDIA)) return true;
  const s = win.getComputedStyle(el);
  return px(s.marginTop) + px(s.marginBottom) + px(s.height) > SCENE_GAP * (px(s.fontSize) || 16);
}

/** The elements among `all`, in document order, that the book doesn't hide, by themselves or with a box around them. */
function notHidden(win: Window, body: Element, all: readonly Element[]): Element[] {
  const hidden = new Map<Element, boolean>([[body, false]]);
  const isHidden = (el: Element): boolean => {
    const known = hidden.get(el);
    if (known !== undefined) return known;
    const is = win.getComputedStyle(el).display === 'none' || (!!el.parentElement && isHidden(el.parentElement));
    hidden.set(el, is);
    return is;
  };
  return all.filter((el) => !isHidden(el));
}

/** Each paragraph of `running` with the space between it and the paragraph before, or what it follows instead. */
function whatPrecedes(
  win: Window,
  body: Element,
  running: ReadonlyMap<Element, Paragraph>,
  bodyText: ReadonlySet<Element>
): Map<Paragraph, number | Before> {
  const found = new Map<Paragraph, number | Before>();
  let before: Before = 'opening';
  /** The paragraph just before, until something comes between. */
  let previous: Element | null = null;
  /** The last text of any kind: a picture or a line break inside it is part of it. */
  let text: Element | null = null;
  const candidates = notHidden(win, body, Array.from(body.querySelectorAll(`${TEXT_BLOCKS}, ${MEDIA}`)));
  for (const el of candidates.filter((at) => running.has(at) || shows(win, at))) {
    if (text?.contains(el)) continue;
    const p = running.get(el);
    const kind = bodyText.has(el) && !isOrnament(el) ? 'apart' : 'break';
    if (p) {
      found.set(p, previous ? spaceBetween(win, body, previous, el) : before);
      before = 'opening';
    } else if (before !== 'break') {
      // A break before or after text set apart is still a break: a heading, then a quotation, then the chapter.
      before = kind;
    }
    previous = p?.el ?? null;
    if (kind === 'apart') text = el;
  }
  return found;
}

/**
 * Tag the running text among a chapter's body text `blocks`, and the paragraphs that start a run of it.
 *
 * Text in vertical lines is left alone, as drop caps are there: no such book has been tested.
 */
export function tagParagraphIndents(doc: Document, win: Window, blocks: readonly Element[]): void {
  const { body } = doc;
  if (win.getComputedStyle(body).writingMode?.startsWith('vertical')) return;
  const running = runningText(win, body, blocks);
  const precedes = whatPrecedes(win, body, running, new Set(blocks));
  const gaps = Array.from(precedes.values()).filter((before) => typeof before === 'number');
  const usualGap = commonest(gaps.map((gap) => [gap, 1]));
  const indented = commonest(Array.from(running.values(), (p) => [p.indent > 0 ? 1 : 0, p.length] as const)) === 1;

  const startsRun = (p: Paragraph, before: number | Before): boolean => {
    if (before === 'break' || p.el.classList.contains(DROP_CAP_TEXT)) return true;
    // A file can start in the middle of a chapter. There, and after text set apart, the book's own indent says.
    if (typeof before === 'string') return p.indent === 0;
    // A book that indents its text says which paragraphs start a run by leaving their indent out.
    return before > usualGap + SCENE_GAP * p.fontSize || (indented && p.indent === 0);
  };
  for (const [p, before] of precedes) {
    p.el.classList.add(INDENT);
    if (startsRun(p, before)) p.el.classList.add(INDENT_FIRST);
  }
}
