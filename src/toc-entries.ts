// The contents a book's `.orbis` keeps, made from the book's own. Each entry has its `href`, which is what a chapter is
// known by in the reading history and what a finish-by end point is saved as.

import type { TocEntry } from './progress';

/** A contents entry as foliate gives it. */
export interface BookTocItem {
  label?: string;
  href?: string | number | null;
  subitems?: readonly unknown[] | null;
  /** See `TocItemLike.part`. */
  part?: boolean;
}

/** A section, by its id: a path in an EPUB, a number in a MOBI. */
interface BookSection {
  id?: string | number;
}

const baseName = (href: string): string => href.split('#')[0].split('/').pop() ?? href;

/** The section an entry starts in, by its `href`, or -1. */
function sectionOf(href: BookTocItem['href'], sections: readonly BookSection[]): number {
  if (typeof href === 'number') return href;
  if (!href) return -1;
  const clean = href.split('#')[0];
  return sections.findIndex((s) => {
    const id = String(s.id ?? '');
    return baseName(id) === baseName(href) || id === clean;
  });
}

/**
 * The entries to keep. A MOBI's sections have numbers for ids and its entries a `kindle:pos:` link, which goes in as the
 * position too, since the reader goes to it as it is. Any other entry's position is the start of its section.
 */
export function tocEntriesOf(toc: readonly BookTocItem[], sections: readonly BookSection[]): TocEntry[] {
  const isMobi = typeof sections[0]?.id === 'number';
  const entry = (item: BookTocItem): TocEntry => {
    const href = typeof item.href === 'string' ? item.href : '';
    const at = isMobi ? -1 : sectionOf(item.href, sections);
    const out: TocEntry = {
      label: item.label ?? '',
      cfi: isMobi ? href : at >= 0 ? `epubcfi(/6/${(at + 1) * 2}!/4)` : '',
    };
    if (href) out.href = href;
    const under = (item.subitems ?? []).filter(Boolean) as BookTocItem[];
    if (item.subitems) out.subitems = under.map(entry);
    return out;
  };
  return toc.map(entry);
}

/** Whether any entry says where it leads. Contents kept before entries had an `href` have none. */
export const tocHasLinks = (toc: readonly TocEntry[]): boolean =>
  toc.some((e) => !!e.href || tocHasLinks(e.subitems ?? []));
