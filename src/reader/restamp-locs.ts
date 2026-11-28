// Every stored location onto the index's numbering, and every stored page onto the book's page list.
//
// A passage, a note or a bookmark stores the location it begins in. One stored before the book's index was up — or by
// an earlier numbering, when the indicator counted foliate's bytes from 0 and a bookmark its section's start — is off
// by a few. **Run on every open, once the index is up**, so those are corrected without anyone asking, and by the
// Recalculate locations command; only what changed is written, so an open with nothing to correct writes nothing.
//
// The page is restamped the same way (docs/design/page-numbers.md): a mark made before the book's page numbers were
// read, or rewritten by an older version that drops the field, gains it on the next open.
//
// The caller guards a book whose index has no locations (some MOBI/AZW3): there it would erase every number.

import type { Bookmark } from '../progress';
import { bookmarkLabel, bookmarkLocCfi } from './bookmark-utils';

/** `AnnotationController`: gives each passage and note the location `getLoc` puts it in, and writes and counts only
 *  those that changed. */
interface Annotations {
  remapLocs(getLoc: (cfi: string) => number | undefined, getPage: (cfi: string) => string | undefined): number;
}

interface Bookmarks {
  readonly all: readonly Bookmark[];
  replaceAll(bookmarks: Bookmark[]): void;
}

/** Where a position is: its location by the index, and its printed page (`ReaderContext`). */
interface Positions {
  getLocForCfi(cfi: string): number | null;
  pageForCfi(cfi: string): { label: string } | null;
}

/** Restamp every passage, note and bookmark; answer how many changed. */
export function restampLocs(at: Positions, annotations: Annotations, bookmarks: Bookmarks): number {
  const getLoc = (cfi: string) => at.getLocForCfi(cfi) ?? undefined;
  const getPage = (cfi: string) => at.pageForCfi(cfi)?.label;
  const changed = annotations.remapLocs(getLoc, getPage);
  let moved = 0;
  const updated = bookmarks.all.map((b) => {
    const at = restamped(b, getLoc(bookmarkLocCfi(b)), getPage(bookmarkLocCfi(b)));
    if (at === b) return b;
    moved++;
    return at.loc === b.loc ? at : { ...at, label: bookmarkLabel(b.chapter, at.loc) };
  });
  if (moved) bookmarks.replaceAll(updated);
  return changed + moved;
}

/**
 * A mark with a new location and page, or the same object when neither changed. A page of none removes the field, so a
 * book whose page list is gone (or a later edition's that no longer covers the passage) leaves no stale page behind.
 */
export function restamped<T extends { loc?: number; page?: string }>(
  mark: T,
  loc: number | undefined,
  page: string | undefined
): T {
  if (loc === mark.loc && page === mark.page) return mark;
  const { page: _old, ...rest } = mark;
  return { ...rest, loc, ...(page ? { page } : {}) } as T;
}
