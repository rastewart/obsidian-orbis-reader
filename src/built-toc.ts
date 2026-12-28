// A table of contents that the reader had Orbis build (`find-toc.ts`): how it's kept, and how a book uses it in place
// of its own. See docs/design/table-of-contents-repair.md.
//
// **The book file never changes, and neither does what Orbis keeps of the book's own table of contents.** The built one
// is a value of its own in `.orbis`, so restoring the book's own is only a matter of taking it out. It's recorded per
// device like marks are (`book-marks-store.ts`), so a device that hasn't seen it yet can't overwrite it.

import { type FoundEntry, isPartName } from './find-toc';
import type { TocEntry } from './progress';
import { anchorElement, isPlaceFragment, placeFragment } from './reader/book-anchor';
import type { PlacedLine } from './reader/book-lines';
import { type BookTocItem, tocEntriesOf } from './toc-entries';

export interface BuiltToc {
  /** How many parts the book has. With another number, the file has been replaced and the links mean nothing. */
  sections: number;
  /** None for a book that was searched and has no chapters to find, so it isn't offered again. */
  entries: TocEntry[];
}

/** A part of the book, by its path. */
interface BookSection {
  id?: string | number;
}

/** What a book object from foliate has to do with its table of contents. */
export interface TocBook {
  toc?: BookTocItem[] | null;
  sections?: readonly BookSection[];
  resolveHref?(href: string): unknown;
  getTOCFragment?(doc: Document, id: string): unknown;
}

/**
 * The table of contents to keep, from the chapters found in `lines`. `keeps` says which: one left out gives its place
 * to those under it.
 *
 * A chapter at the start of a file links to the file, as a book's own does, so a picture above its heading is on its
 * first page.
 */
export function builtTocOf(
  found: readonly FoundEntry[],
  lines: readonly PlacedLine[],
  sections: readonly BookSection[],
  keeps: (entry: FoundEntry) => boolean = () => true
): BuiltToc {
  const itemsOf = (entries: readonly FoundEntry[]): BookTocItem[] =>
    entries.flatMap((entry) => {
      const subitems = itemsOf(entry.subitems);
      if (!keeps(entry)) return subitems;
      const { section, at } = lines[entry.line];
      const file = String(sections[section]?.id ?? '');
      const href = at ? `${file}#${placeFragment(at)}` : file;
      return [subitems.length ? { label: entry.label, href, subitems } : { label: entry.label, href }];
    });
  return { sections: sections.length, entries: tocEntriesOf(itemsOf(found), sections) };
}

const isEntry = (value: unknown): value is TocEntry => {
  const e = value as Partial<TocEntry> | null;
  if (typeof e !== 'object' || typeof e?.label !== 'string' || typeof e.href !== 'string' || !e.href) return false;
  return e.subitems === undefined || (Array.isArray(e.subitems) && e.subitems.every(isEntry));
};

/** A `builtToc` value as `.orbis` holds it, or null for anything else. */
export function parseBuiltToc(value: unknown): BuiltToc | null {
  const built = value as Partial<BuiltToc> | null | undefined;
  if (typeof built?.sections !== 'number' || !Array.isArray(built.entries)) return null;
  return built.entries.every(isEntry) ? (built as BuiltToc) : null;
}

/** The table of contents to show for a book from its `.orbis`: the built one, else the book's own. */
export function keptToc(orbis: { toc?: unknown; builtToc?: unknown }): TocEntry[] {
  const built = parseBuiltToc(orbis.builtToc);
  if (built?.entries.length) return built.entries;
  return Array.isArray(orbis.toc) ? (orbis.toc as TocEntry[]) : [];
}

const splitHref = (href: string): [string, string] => {
  const hash = href.lastIndexOf('#');
  return hash < 0 ? [href, ''] : [href.slice(0, hash), href.slice(hash + 1)];
};

/** Whether `href` is a link that only a built table of contents has. */
export const isPlaceHref = (href: string): boolean => isPlaceFragment(splitHref(href)[1]);

/**
 * Give `book` the table of contents in `built`, and the means to follow its links. Before the book is opened: foliate
 * takes its own copy of both then. False, and nothing changed, for one with no entries or made from another file.
 */
export function giveBuiltToc(book: TocBook, built: BuiltToc): boolean {
  const sections = book.sections ?? [];
  const indexOf = new Map(sections.map((s, i) => [String(s.id ?? ''), i]));
  const fits = (entries: readonly TocEntry[]): boolean =>
    entries.every((e) => indexOf.has(splitHref(e.href ?? '')[0]) && fits(e.subitems ?? []));
  if (!built.entries.length || built.sections !== sections.length || !fits(built.entries)) return false;

  const itemOf = ({ label, href, subitems }: TocEntry): BookTocItem =>
    subitems?.length ? { label, href, subitems: subitems.map(itemOf), part: isPartName(label) } : { label, href };
  book.toc = built.entries.map(itemOf);

  const resolveHref = book.resolveHref?.bind(book);
  book.resolveHref = (href) => {
    const [file, fragment] = splitHref(href);
    const index = !fragment || isPlaceFragment(fragment) ? indexOf.get(file) : undefined;
    if (index === undefined) return resolveHref?.(href);
    return { index, anchor: (doc: Document) => (fragment ? anchorElement(doc, fragment) : 0) };
  };
  const getTOCFragment = book.getTOCFragment?.bind(book);
  book.getTOCFragment = (doc, id) => (isPlaceFragment(id ?? '') ? anchorElement(doc, id) : getTOCFragment?.(doc, id));
  return true;
}

/**
 * A short text that differs when the links do, for telling whether what was measured for a table of contents was
 * measured for this one (`LocationsCache.tocKey`).
 */
export function tocKeyOf(built: BuiltToc): string {
  const hrefs = (entries: readonly TocEntry[]): string[] =>
    entries.flatMap((e) => [e.href ?? '', ...hrefs(e.subitems ?? [])]);
  let hash = 0x811c9dc5;
  for (const char of hrefs(built.entries).join('\n')) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193);
  return (hash >>> 0).toString(16);
}
