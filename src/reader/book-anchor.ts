// The element a contents link's `#fragment` leads to, for everything that looks one up itself: sizing chapters, exports,
// search, listening. One answer, so that they and the page agree on where a chapter starts.

import { blockAt } from './book-lines';

/** A fragment Orbis made, for a heading with no id: how many letters of its file come before it. See `book-lines.ts`. */
const PLACE = /^orbis-at-(\d+)$/;

export const placeFragment = (at: number): string => `orbis-at-${at}`;

/** Whether `fragment` is one Orbis made. */
export const isPlaceFragment = (fragment: string): boolean => PLACE.test(fragment);

/** `name=` is accepted alongside `id=`, since older EPUBs anchor their contents with `<a name="ch1">`. */
export function anchorElement(doc: Document, fragment: string): Element | null {
  const place = PLACE.exec(fragment);
  if (place) return blockAt(doc, Number(place[1]));
  try {
    return doc.getElementById(fragment) ?? doc.querySelector(`[name="${fragment.replace(/["\\]/g, '\\$&')}"]`);
  } catch {
    return null; // not a usable selector
  }
}
