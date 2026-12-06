// The sentences a **Fill in the blank** card may use, and the gap in each.
//
// Pure, with no vault and no reader, so the rules in docs/design/look-up-recall-list.md, Cards, are tests before they
// are device tests. The CFI comparison is foliate's, as `recall-entry.ts` uses it.

import { collapse, compare } from 'foliate-js/epubcfi.js';
import { type BlankFrom, type RecallEntry, type RecallReview, rangesOverlap } from './recall-entry';
import type { FoundPlace } from './recall-index';

/** The most of a sentence an entry's words can be, for the sentence to make a **Blank** card: about half. */
const MOST_BLANK_SHARE = 0.5;

/** A piece of a **Blank** card's sentence: words shown, or the entry's words, hidden on the front. */
export interface BlankPart {
  text: string;
  gap: boolean;
}

/** A sentence a **Blank** card can use: where it is, the sentence, and the words in it that are the gap. */
export interface BlankSentence {
  cfi: string;
  sentence: string;
  /** The entry's words as they are in this sentence. */
  words: string;
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `words`, wherever they are in a text as whole words, ignoring capitals, with any spaces between them. */
export function wholeWords(words: readonly string[]): RegExp | null {
  const alternatives = words
    .map((w) => w.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((w) => escaped(w).replace(/ /g, '\\s+'));
  if (!alternatives.length) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
}

/**
 * `sentence`, cut where `words` are, for a **Blank** card. Every place they are in it is a gap, so the answer is not
 * left showing in a second one.
 *
 * **Null when it would ask nothing**: the words are not in the sentence, or they are more than about half its words, so
 * too little is left to be a clue.
 */
export function blankParts(sentence: string, words: string): BlankPart[] | null {
  const text = sentence.replace(/\s+/g, ' ').trim();
  const gap = words.replace(/\s+/g, ' ').trim();
  if (!text || !gap) return null;
  if (wordCount(gap) > wordCount(text) * MOST_BLANK_SHARE) return null;
  const pattern = wholeWords([gap]);
  if (!pattern) return null;
  const parts: BlankPart[] = [];
  let from = 0;
  for (const match of text.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (at > from) parts.push({ text: text.slice(from, at), gap: false });
    parts.push({ text: match[0], gap: true });
    from = at + match[0].length;
  }
  if (!parts.some((p) => p.gap)) return null;
  if (from < text.length) parts.push({ text: text.slice(from), gap: false });
  return parts;
}

/** The sentence saved with the entry, as a **Blank** card's sentence. */
export function savedSentence(entry: RecallEntry): BlankSentence {
  return { cfi: entry.source.cfiRange, sentence: entry.source.sentence, words: entry.source.selectedText };
}

/**
 * The sentences the reader added to the entry with **This sentence**'s **Add** in the entry view. Any of the wrong shape
 * is left out, as a newer device or a damaged file may have written it.
 */
export function addedSentences(entry: RecallEntry): BlankSentence[] {
  const added: unknown = entry.sentences;
  if (!Array.isArray(added)) return [];
  return added.filter(
    (s): s is BlankSentence =>
      typeof s === 'object' &&
      s !== null &&
      typeof (s as BlankSentence).cfi === 'string' &&
      typeof (s as BlankSentence).sentence === 'string' &&
      typeof (s as BlankSentence).words === 'string'
  );
}

/** Is `cfi` before `than` in the book? False when either cannot be read. */
function before(cfi: string, than: string): boolean {
  try {
    return compare(collapse(cfi, false), collapse(than, false)) < 0;
  } catch {
    return false;
  }
}

/** The text a sentence is told apart by: two sentences that read the same are one, wherever they are. */
function sameText(sentence: string): string {
  return sentence.replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * The furthest into the book of the sentences the reader picked: the one the entry was saved from and the ones added.
 * The book's other sentences before it are ones the reader has passed. One whose place cannot be read never moves it.
 */
function furthestSentence(entry: RecallEntry): string {
  let furthest = savedSentence(entry).cfi;
  for (const added of addedSentences(entry)) if (before(furthest, added.cfi)) furthest = added.cfi;
  return furthest;
}

/** `value` as a `BlankFrom`, or `fallback` when it is not one, as a newer device or a damaged file may have written. */
export function asBlankFrom(value: unknown, fallback: BlankFrom): BlankFrom {
  return value === 'chosen' || value === 'furthest' ? value : fallback;
}

/**
 * Which sentences the entry's **Fill in the blank** uses: its own choice, made in its editor, or else `setting`, the
 * Recall list settings' **Sentences for Fill in the blank**.
 */
export function blankFromOf(entry: RecallEntry, setting: BlankFrom): BlankFrom {
  return asBlankFrom(entry.blankFrom, setting);
}

/**
 * The sentences a **Fill in the blank** card for the entry may use, in the order it takes them:
 *
 * 1. **The sentence saved with it.**
 * 2. **The sentences the reader added.**
 * 3. **The other places the search found**, `places`, **before the furthest of 1 and 2**, which the reader has passed.
 *    Only when the entry uses `furthest` (`blankFromOf`, with `setting` the Recall list setting). None until the
 *    book has been searched for it, when `places` is null.
 *
 * Each makes a card only if the words are at most about half of it (`blankParts`). A sentence that reads the same as
 * one before it is left out.
 */
export function blankSentences(
  entry: RecallEntry,
  places: readonly FoundPlace[] | null,
  setting: BlankFrom
): BlankSentence[] {
  const saved = savedSentence(entry);
  const found: BlankSentence[] = [];
  if (blankFromOf(entry, setting) === 'furthest') {
    const furthest = furthestSentence(entry);
    for (const place of places ?? []) {
      if (!place.words || rangesOverlap(place.cfi, saved.cfi) || !before(place.cfi, furthest)) continue;
      found.push({ cfi: place.cfi, sentence: place.sentence, words: place.words });
    }
  }
  const seen = new Set<string>();
  return [saved, ...addedSentences(entry), ...found].filter((s) => {
    const key = sameText(s.sentence);
    if (!key || seen.has(key) || !blankParts(s.sentence, s.words)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * The sentence this review's **Fill in the blank** card shows: the one after the last it showed, in turn. Each card
 * answered moves it on, and **Skip**, which records nothing, does not. Null when there is none.
 */
export function blankFor(
  entry: RecallEntry,
  reviews: readonly RecallReview[],
  sentences: readonly BlankSentence[]
): BlankSentence | null {
  if (!sentences.length) return null;
  const shown = reviews.filter((r) => r.entryId === entry.id && r.card === 'blank').length;
  return sentences[shown % sentences.length];
}
