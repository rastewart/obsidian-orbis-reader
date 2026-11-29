// A selection put back by code, drawn on iOS. See docs/design/annotations.md, "The marks bar after a dialog".
//
// **iOS does not draw a selection that code made.** When Cancel in the note editor or a closed Look-up dialog puts
// the reader's selection back, the selection is real (the marks bar comes back and acts on it) but iOS shows nothing
// on the page. A debug log from an iPad ruled out focus, since the book had it throughout and the selection was a
// range on the right words. So the passage is painted here, with the CSS Custom Highlight API, in iOS's own
// selection blue, until the selection changes. The Mac and Android draw it themselves and do not come here.
//
// **What it cannot do.** It is paint, not a selection, so iOS shows no handles on it, and changing the selection
// means selecting again.

import { bookElement } from './book-element';

/** The highlight's name in the book's `CSS.highlights`, and in its `::highlight()` rule. */
export const RESTORED_SELECTION = 'orbis-restored-selection';
const STYLE_ID = 'orbis-restored-selection-style';
/**
 * **iOS's own selection blue**, so a restored selection looks like one the reader made. Measured from iPad
 * screenshots, rgb(19, 80, 161) laid over the page at 34% gives what iOS draws within a few points on each channel, on
 * a black page rgb(7, 29, 56), on a gray one rgb(49, 70, 99), on a light one rgb(150, 172, 199). Not Obsidian's
 * `--text-selection`, which is the accent color and which a selection iOS draws does not follow.
 */
export const IOS_SELECTION_COLOR = 'rgba(19, 80, 161, 0.34)';

/**
 * **Light text under iOS's selection, tinted as iOS tints it**; dark text left as it is, as iOS leaves it.
 *
 * In a dark theme iOS turns white selected text into rgb(183, 205, 232), which is its blue over the text at 31%, or
 * the text at 69% plus rgb(7, 29, 56). In a light theme black selected text stays black. So only light text is
 * tinted, and `null` means the text keeps its own color.
 */
export function selectedTextColor(textColor: string): string | null {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(textColor);
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map(Number);
  if (0.2126 * r + 0.7152 * g + 0.0722 * b < 128) return null;
  const tint = (c: number, over: number) => Math.round(c * 0.69 + over);
  return `rgb(${tint(r, 7)}, ${tint(g, 29)}, ${tint(b, 56)})`;
}

interface HighlightWindow {
  CSS?: {
    highlights?: { set(name: string, h: unknown): unknown; get(name: string): unknown; delete(name: string): unknown };
  };
  Highlight?: new (...ranges: Range[]) => unknown;
}

/** Whether the document's selection is still exactly `range`. */
function stillSelected(doc: Document, range: Range): boolean {
  const sel = doc.defaultView?.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return false;
  const now = sel.getRangeAt(0);
  try {
    return (
      now.compareBoundaryPoints(range.START_TO_START, range) === 0 &&
      now.compareBoundaryPoints(range.END_TO_END, range) === 0
    );
  } catch {
    return false; // a range from another document
  }
}

/**
 * Paint `range` in `doc` as a selection, until the selection is no longer `range`. False when this browser has no
 * Custom Highlight API, which leaves the selection as it was, real but not drawn. The text's color is taken where the
 * range starts, so a passage that changes color partway (a link, say) is tinted from its first words.
 */
export function paintRestoredSelection(doc: Document, range: Range, color = IOS_SELECTION_COLOR): boolean {
  const win = doc.defaultView as (Window & HighlightWindow) | null;
  const highlights = win?.CSS?.highlights;
  const Highlight = win?.Highlight;
  if (!highlights || !Highlight) return false;

  const style = doc.getElementById(STYLE_ID) ?? bookElement(doc, 'style');
  style.id = STYLE_ID;
  const start = range.startContainer;
  const el = start.nodeType === Node.ELEMENT_NODE ? (start as Element) : start.parentElement;
  const text = el && win.getComputedStyle ? selectedTextColor(win.getComputedStyle(el).color) : null;
  // i18n-audit-disable-next-line -- CSS, not user-facing text
  style.textContent = `::highlight(${RESTORED_SELECTION}) { background-color: ${color};${text ? ` color: ${text};` : ''} }`;
  if (!style.isConnected) (doc.head ?? doc.documentElement).appendChild(style);

  const mine = new Highlight(range);
  highlights.set(RESTORED_SELECTION, mine);
  // Off as soon as the selection is anything else, such as a tap elsewhere, a mark applied or a new selection. The
  // first event is usually the restore itself, which leaves the selection as `range`.
  const onChange = () => {
    if (highlights.get(RESTORED_SELECTION) !== mine) {
      doc.removeEventListener('selectionchange', onChange); // a later restore owns the paint now
      return;
    }
    if (stillSelected(doc, range)) return;
    highlights.delete(RESTORED_SELECTION);
    doc.removeEventListener('selectionchange', onChange);
  };
  doc.addEventListener('selectionchange', onChange);
  return true;
}
