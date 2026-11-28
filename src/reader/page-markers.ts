// Page breaks in the text: a small, muted `| p. 13 ›` where each page of the printed edition begins.
//
// See docs/design/page-numbers.md ("Page breaks in the text"). Off by default (`showPageBreaks`), and never with
// **Page numbers or locations** set to **Locations**.
//
// **Drawn by CSS, on the book's own markers.** Each page-list entry points at an element, usually an empty page-break
// marker; Orbis gives that element an attribute holding the label (`data-orbis-page`) and the stylesheet draws it with
// `::before`. Nothing is added to the book's document: an attribute moves no CFI, so highlights, notes, bookmarks and
// the page index stay where they are, and text drawn by CSS is in no text node, so search, read-aloud, the location
// index, selection and Save as Markdown never see it. A screen reader is given empty alternative text, since the
// book's own `doc-pagebreak` role already announces the page.
//
// **Which markers.** By the marker's own text:
// - none (the usual empty marker): drawn, with the book's own styling of it undone — many books hide their markers;
// - a few characters the book shows (a printed `[12]`): left alone, since the page number is already on the page;
// - a few characters the book hides: drawn, with its own text kept hidden;
// - more (an id on a paragraph or a wrapper round the page's text): drawn at its start, the element untouched.
// An entry naming a whole file has no marker and draws nothing, nor does a void element (`<br>`), which has no
// `::before`.

import { deviceSetting } from '../device-settings';
import { t } from '../i18n';
import type { PageTarget } from './page-index';

/** The marker's text, the attribute's value and the stylesheet's `content`. */
const ATTR = 'data-orbis-page';
/** How the marker is drawn: `empty`, `hidden` or `wrap` — see the file comment. */
const KIND = 'data-orbis-page-kind';
/** Longer than a page number with its brackets and a word, such as `[Page 1204]`: the page's text, not its number. */
const NUMBER_LENGTH = 12;
const VOID = new Set(['AREA', 'BR', 'COL', 'EMBED', 'HR', 'IMG', 'INPUT', 'SOURCE', 'TRACK', 'WBR']);

type Kind = 'empty' | 'hidden' | 'wrap';

/** Whether a marker with text of its own keeps that text off the page. */
function hidesItself(el: Element): boolean {
  const style = el.ownerDocument.defaultView?.getComputedStyle(el);
  if (!style) return false;
  return (
    style.display === 'none' ||
    style.visibility === 'hidden' ||
    style.position === 'absolute' || // the screen-reader-only pattern, or moved off the page
    style.position === 'fixed'
  );
}

/** How to draw a page-list entry's marker, or null to leave it alone. */
export function markerKind(el: Element): Kind | null {
  if (VOID.has(el.tagName.toUpperCase())) return null;
  const text = (el.textContent ?? '').trim();
  if (!text) return 'empty';
  if (text.length > NUMBER_LENGTH) return 'wrap';
  return hidesItself(el) ? 'hidden' : null;
}

/** Give one section's page markers their labels. Returns how many it marked. */
export function markPageBreaks(doc: Document, targets: readonly PageTarget[]): number {
  let marked = 0;
  for (const target of targets) {
    if (!target.anchor) continue;
    const el = doc.getElementById(target.anchor) ?? doc.getElementsByName(target.anchor)[0] ?? null;
    if (!el || !doc.body?.contains(el)) continue;
    const kind = markerKind(el);
    if (!kind) continue;
    el.setAttribute(ATTR, t('progress.page_break', { page: target.label }));
    el.setAttribute(KIND, kind);
    marked++;
  }
  return marked;
}

/** Take a section's labels off again. */
export function unmarkPageBreaks(doc: Document): void {
  for (const el of Array.from(doc.querySelectorAll(`[${ATTR}]`))) {
    el.removeAttribute(ATTR);
    el.removeAttribute(KIND);
  }
}

/**
 * The rules that draw the markers. `rem`, not `em`: a marker inside a chapter heading would otherwise be drawn at the
 * heading's size, and `rem` follows the reader's text size, which is set on the root. `| p. 13 ›` says which way the
 * page lies: the bar is the break, the `›` points into the page that begins, and the label sits closer to that text
 * than to the text before it. `›` is mirrored in right-to-left text, so it points the way such a book reads. Muted by opacity, so it takes
 * the color of the text around it in every theme. `!important` throughout, because the book's own rules for its
 * markers (`span.pagebreak { display: none }`, or a `::before` of its own) are usually more specific.
 */
export const PAGE_BREAK_CSS = `
[${ATTR}]::before {
  content: attr(${ATTR}) !important;
  content: attr(${ATTR}) / "" !important;
  display: inline !important;
  margin: 0 !important;
  margin-inline: 0.4em 0.15em !important; /* leaning toward the page it begins */
  font-size: 0.7rem !important;
  font-style: normal !important;
  font-weight: normal !important;
  font-variant: normal !important;
  letter-spacing: normal !important;
  text-transform: none !important;
  text-decoration: none !important;
  text-indent: 0 !important;
  white-space: nowrap !important;
  opacity: 0.5 !important;
  vertical-align: baseline !important;
}
[${KIND}="empty"], [${KIND}="hidden"] {
  all: unset !important;
}
[${KIND}="hidden"] {
  font-size: 0 !important;
}`;

/** The device settings that turn the markers on: the toggle, and anything but **Locations**. */
export function pageBreaksWanted(): boolean {
  return deviceSetting('showPageBreaks') && deviceSetting('pageNumbersOrLocations') !== 'locations';
}

/**
 * The markers for one reader: marks or unmarks each section as its styles are applied, and says when the settings
 * have changed what the open sections show.
 */
export class PageBreakMarkers {
  /** Whether the sections were last given markers. */
  private shown = false;

  /** `targets` is the book's page list by section (`LocationIndex.pageTargets`). */
  constructor(private readonly targets: () => Map<number, PageTarget[]>) {}

  /** Mark or unmark one section, and return the CSS to add to its stylesheet (empty when off). */
  apply(doc: Document, section: number | undefined): string {
    this.shown = pageBreaksWanted();
    unmarkPageBreaks(doc);
    if (!this.shown || section === undefined) return '';
    const targets = this.targets().get(section);
    if (!targets?.length) return '';
    return markPageBreaks(doc, targets) ? PAGE_BREAK_CSS : '';
  }

  /** Whether the settings now ask for something other than what the sections show. */
  changed(): boolean {
    return pageBreaksWanted() !== this.shown;
  }
}
