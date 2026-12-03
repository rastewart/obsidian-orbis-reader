// The shape the Navigator's lists of what the reader kept share: collapsible sections, and within each, the items in
// the order they appear in the book under the chapter each is in.
//
// Used by the Annotations tab (`ReaderPanels.ts`) and the Recall list tab (`recall/RecallListPane.ts`), so the two
// look and behave alike.

import { t } from '../i18n';
import { chapterKey, flattenTocWithDisambiguation, type TocItemLike } from '../toc-utils';
import { onActivate } from '../ui-utils';
import { inReadingOrder } from './cfi-sort';

/**
 * One collapsible section: a header with its title and how many it holds, then its items, or "None yet".
 *
 * **Whether it is collapsed is the caller's**, kept under a key of its own rather than the title, so the state does
 * not depend on the language the title is in. `toggle` flips it and redraws.
 */
export function savedSection(
  parent: HTMLElement,
  section: { title: string; count: number; collapsed: boolean; toggle(): void },
  renderItems: (el: HTMLElement) => void
): void {
  const { title, count, collapsed } = section;
  const hdr = parent.createDiv({ cls: 'orbis-saved-hdr' });
  hdr.createSpan({ cls: 'orbis-saved-chevron', text: collapsed ? '▶' : '▼' });
  hdr.createSpan({ text: `  ${title}` });
  if (count > 0) hdr.createSpan({ cls: 'orbis-saved-badge', text: String(count) });
  // A header that opens and closes a section: focusable, and it says which state it is in — a chevron is a picture,
  // and `aria-expanded` is the same fact for anyone who cannot see it.
  hdr.setAttribute('aria-expanded', String(!collapsed));
  onActivate(hdr, () => section.toggle());

  if (!collapsed) {
    const body = parent.createDiv();
    if (count === 0) {
      body.createDiv({ cls: 'orbis-saved-empty', text: t('annotations_tab.none_yet') });
    } else {
      renderItems(body);
    }
  }
}

/** Where an item is: its place, for reading order, and the chapter it was saved under. */
export interface ChapterPlace {
  cfi: string;
  chapter?: string;
  chapterHref?: string;
}

/**
 * The items under a sub-header for each chapter, all in the order they appear in the book (`inReadingOrder`). Sorting
 * first and grouping second puts each chapter where its first item is, and keeps each chapter's items in that order.
 * Items without a chapter come under no header.
 *
 * **Grouped by the chapter's href, not its label.** Labels repeat across parts in many books ("PART I > CHAPTER I",
 * "PART II > CHAPTER I"), and the contents' own disambiguated label is shown where there is one.
 */
export function chapterGrouped<T extends { loc?: number; createdAt: number }>(
  el: HTMLElement,
  items: readonly T[],
  toc: readonly TocItemLike[],
  placeOf: (item: T) => ChapterPlace,
  renderRow: (container: HTMLElement, item: T) => void
): void {
  const hrefToDisplayLabel = new Map(flattenTocWithDisambiguation([...toc]).map((e) => [e.href, e.displayLabel]));
  const grouped = new Map<string, T[]>();
  for (const item of inReadingOrder(items, (i) => placeOf(i).cfi)) {
    const key = chapterKey(placeOf(item));
    const list = grouped.get(key);
    if (list) list.push(item);
    else grouped.set(key, [item]);
  }
  for (const [key, groupItems] of grouped) {
    const label = hrefToDisplayLabel.get(key) ?? (groupItems[0] ? placeOf(groupItems[0]).chapter : '') ?? '';
    if (label) el.createDiv({ cls: 'orbis-saved-chapter-hdr', text: label });
    for (const item of groupItems) renderRow(el, item);
  }
}
