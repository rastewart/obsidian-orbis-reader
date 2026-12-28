// Every place a recall list entry appears in its book: what is searched for, and how each device's results are read
// and kept.
//
// Pure, so the rules are tests. The search itself is `reader/recall/find-places.ts`, and the files are
// `recall-index-store.ts`. See docs/design/look-up-recall-list.md, Every place it appears.

import { plainWords, type RecallEntry } from './recall-entry';

/**
 * The version of the matching rules. What is found depends only on what was searched for, these rules and the book
 * file, so a result made under other rules is not used, and the device searches again. Raise it whenever a change to
 * `find-places.ts` would find a different set of places.
 */
// 2: each place records its chapter. 3: and the words found. 4: a file that carries on a chapter is in that chapter.
export const RECALL_RULES_VERSION = 4;

/**
 * One place an entry appears: where, the sentence it is in, so review across books need not open the book, and the
 * contents entry it falls under, as book search heads a result.
 */
export interface FoundPlace {
  cfi: string;
  sentence: string;
  /**
   * The words found, as they are in the sentence: *ran* for an entry *run*, so a **Fill in the blank** card hides them.
   * Absent in a result made before rules 3, which is not used.
   */
  words?: string;
  chapter?: string;
  /** Tells apart chapters whose names repeat across parts, as book search groups by it. */
  chapterHref?: string;
}

/** What one device found for one thing searched for, labeled with what the places depend on. */
export interface RecallIndexResult {
  /** What was searched for. See `searchKey`. */
  key: string;
  rules: number;
  /** The SHA-256 hash of the book file, in hex. */
  hash: string;
  /** In reading order. */
  places: FoundPlace[];
}

/** `<book>.recall-index.<deviceId>.json`: one device's results. */
export interface RecallIndexFile {
  version: 1;
  device: string;
  results: RecallIndexResult[];
}

/**
 * What an entry is searched for by, or null for a passage, which is not searched.
 *
 * - **A word or phrase a dictionary knows, by its dictionary form**, `h:run`, so *runs* and *running* are found.
 * - **Anything else, by the entry's words**, `w:miss havisham`, as the reader has them now. Changing them changes the
 *   key, and the new words are searched for.
 *
 * **Keyed by what is searched for, not by entry**, so the same word in two entries is one search.
 */
export function searchKey(entry: RecallEntry): string | null {
  if (entry.kind !== 'term') return null;
  if (entry.headword) return `h:${entry.headword}`;
  const words = plainWords(entry.text);
  return words ? `w:${words}` : null;
}

/** Does `result` hold for this book file under these rules? */
function usable(result: RecallIndexResult, hash: string): boolean {
  return result.rules === RECALL_RULES_VERSION && result.hash === hash && Array.isArray(result.places);
}

/**
 * Every usable result from every device's file, by key. **Any copy whose labels match is right**, since the places
 * depend only on the labels, so the first one found is taken.
 */
export function usableResults(files: readonly RecallIndexFile[], hash: string): Map<string, FoundPlace[]> {
  const out = new Map<string, FoundPlace[]>();
  for (const file of files) {
    for (const result of file.results) {
      if (!out.has(result.key) && usable(result, hash)) out.set(result.key, result.places);
    }
  }
  return out;
}

/** The keys the entries need that no result has. Each once, in the order the entries are given. */
export function missingKeys(entries: readonly RecallEntry[], known: ReadonlyMap<string, unknown>): string[] {
  const out: string[] = [];
  for (const entry of entries) {
    const key = searchKey(entry);
    if (key && !known.has(key) && !out.includes(key)) out.push(key);
  }
  return out;
}

/**
 * This device's file after a save: its own results for keys some entry still uses, with `found` added.
 *
 * - **Only this device's own searches.** Another device's results are read, never copied here, so a file holds what
 *   its device searched for, and no device carries a full copy of every other's.
 * - **Results no entry uses are dropped**, and so are results for another book file or older rules.
 */
export function ownResults(
  own: readonly RecallIndexResult[],
  found: readonly RecallIndexResult[],
  liveKeys: ReadonlySet<string>,
  hash: string
): RecallIndexResult[] {
  const byKey = new Map<string, RecallIndexResult>();
  for (const result of [...own, ...found]) {
    if (liveKeys.has(result.key) && usable(result, hash)) byKey.set(result.key, result);
  }
  return [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key));
}
