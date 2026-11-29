// A selection put back by code, drawn on iOS. See docs/design/annotations.md, "The marks bar after a dialog".
//
// **iOS does not draw a selection that code made.** When Cancel in the note editor or a closed Look-up dialog puts
// the reader's selection back, the selection is real (the marks bar comes back and acts on it) but iOS shows nothing
// on the page. A debug log from an iPad ruled out focus: the book had it throughout and the selection was a range on
// the right words. So the passage is painted here, with the CSS Custom Highlight API, in iOS's own selection blue,
// until the selection changes. The Mac and Android draw it themselves and do not come here.
//
// **What it cannot do.** It is paint, not a selection: iOS shows no handles on it, so changing the selection means
// selecting again.

import { bookElement } from './book-element';

/** The highlight's name in the book's `CSS.highlights`, and in its `::highlight()` rule. */
export const RESTORED_SELECTION = 'orbis-restored-selection';
const STYLE_ID = 'orbis-restored-selection-style';
/**
 * **iOS's own selection blue**, so a restored selection looks like one the reader made. Measured from an iPad
 * screenshot in a dark theme: over a page of rgb(65, 65, 68), iOS's selection reads rgb(49, 70, 99), and its text
 * shifts the same way, which fits rgb(19, 80, 161) laid over the page at 34%. Not Obsidian's `--text-selection`: that
 * is the accent color, and a selection iOS draws does not follow it.
 */
export const IOS_SELECTION_COLOR = 'rgba(19, 80, 161, 0.34)';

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
 * Custom Highlight API, which leaves the selection as it was: real, and not drawn.
 */
export function paintRestoredSelection(doc: Document, range: Range, color = IOS_SELECTION_COLOR): boolean {
  const win = doc.defaultView as (Window & HighlightWindow) | null;
  const highlights = win?.CSS?.highlights;
  const Highlight = win?.Highlight;
  if (!highlights || !Highlight) return false;

  const style = doc.getElementById(STYLE_ID) ?? bookElement(doc, 'style');
  style.id = STYLE_ID;
  style.textContent = `::highlight(${RESTORED_SELECTION}) { background-color: ${color}; }`;
  if (!style.isConnected) (doc.head ?? doc.documentElement).appendChild(style);

  const mine = new Highlight(range);
  highlights.set(RESTORED_SELECTION, mine);
  // Off as soon as the selection is anything else: a tap elsewhere, a mark applied, a new selection. The first
  // event is usually the restore itself, which leaves the selection as `range`.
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
