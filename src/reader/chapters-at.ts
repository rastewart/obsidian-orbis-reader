// The chapter of each of a book's marks, looked up again after its table of contents changed (`BookToc.ts`).

import { hardenBookHtml, parseBookHtml } from './book-html-guard';
import type { FoliateViewEl, RawSection } from './foliate-view';
import { type PassageEntry, tocEntryAt } from './toc-entry';

/** The chapter each place is in, by its CFI: null before the first one, and nothing for a place that can't be found. */
export type ChaptersAt = ReadonlyMap<string, PassageEntry | null>;

/**
 * The page as it is on screen. A mark's place is from there, and the page doesn't always have the elements of the file
 * it was made from (`book-lines.ts`).
 */
const shownCopy = (doc: Document): Document =>
  parseBookHtml(hardenBookHtml(new XMLSerializer().serializeToString(doc))) ?? doc;

type View = Pick<FoliateViewEl, 'resolveNavigation' | 'getProgressOf'>;
type Place = NonNullable<ReturnType<FoliateViewEl['resolveNavigation']>>;

/** Where each of `cfis` is, by the part of the book it's in. */
function placesByPart(cfis: Iterable<string>, view: View): Map<number, Map<string, Place>> {
  const parts = new Map<number, Map<string, Place>>();
  for (const cfi of cfis) {
    const place = view.resolveNavigation(cfi);
    if (place) parts.set(place.index, (parts.get(place.index) ?? new Map<string, Place>()).set(cfi, place));
  }
  return parts;
}

/** The chapter at `place`, or undefined when it isn't in `doc`: a mark there keeps the chapter it has. */
function chapterAt(place: Place, doc: Document, view: View): PassageEntry | null | undefined {
  try {
    const range = place.anchor(doc);
    return range && 'startContainer' in range ? tocEntryAt(view, place.index, range) : undefined;
  } catch {
    return undefined;
  }
}

/** The chapter at each of `cfis`, reading each part of the book that has one. It stops when `stopped` says so. */
export async function chaptersAt(
  cfis: Iterable<string>,
  view: View,
  sections: readonly RawSection[],
  stopped: () => boolean
): Promise<ChaptersAt> {
  const found = new Map<string, PassageEntry | null>();
  for (const [index, places] of placesByPart(cfis, view)) {
    const source = await sections[index]?.createDocument?.().catch(() => null);
    if (stopped()) return new Map();
    if (!source) continue;
    const doc = shownCopy(source);
    for (const [cfi, place] of places) {
      const chapter = chapterAt(place, doc, view);
      if (chapter !== undefined) found.set(cfi, chapter);
    }
  }
  return found;
}

/** `mark` with the chapter at `cfi`, or the same object when it has it already or none was looked up. */
export function inChapter<T extends { chapter?: string; chapterHref?: string }>(
  mark: T,
  cfi: string,
  chapters: ChaptersAt
): T {
  const at = chapters.get(cfi);
  if (at === undefined) return mark;
  const label = at?.label || undefined;
  if (label === mark.chapter && at?.href === mark.chapterHref) return mark;
  const { chapter: _chapter, chapterHref: _href, ...rest } = mark;
  return { ...rest, ...(label ? { chapter: label } : {}), ...(at ? { chapterHref: at.href } : {}) } as T;
}
