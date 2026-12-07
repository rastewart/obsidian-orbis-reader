// What a recall list entry is, and when two are the same thing in a book.
//
// Pure, with no vault and no reader, so the rules in docs/design/look-up-recall-list.md are tests before they are
// device tests. The CFI comparison is foliate's, which the tests run as they do for search.

import { collapse, compare } from 'foliate-js/epubcfi.js';
import type { BlankSentence } from './blank-sentences';

/**
 * One item in a book's recall list: a word, phrase, name or passage the reader kept.
 *
 * Its id is minted when it is made, and its words are not it, since the reader can change them.
 */
export interface RecallEntry {
  id: string;
  /** The words on the card, which are the dictionary form, the selection, or what the reader typed. */
  text: string;
  /**
   * A word or phrase, a passage, or a question and answer the reader wrote, fixed when the entry is made.
   *
   * **Stored, not worked out from the words each time.** A passage is longer than any dictionary headword, and a
   * later dictionary with longer headwords would otherwise turn a saved passage into a phrase, changing how it is
   * matched and which cards it makes.
   */
  kind: RecallKind;
  /** The dictionary form that answered, lower-cased. Absent when no dictionary answered. */
  headword?: string;
  /** The reader's question, for an entry that is not its own prompt, such as a passage. */
  question?: string;
  /** Where in the book the entry was saved. Other places are in the index files. */
  source: RecallSource;
  /** The senses the reader kept, copied from the dictionaries. */
  senses: RecallSense[];
  /** The reader's own text, as Markdown. A question and answer's answer. */
  notes?: string;
  /**
   * Made from scratch, not from words selected in the book. Its `source` is the page the reader was on, with no
   * selected words or sentence, so nothing in the book is marked as its saved place. See `ownSource`.
   */
  own?: true;
  /**
   * The kinds of card the reader chose for this entry in the editor, of those the settings allow. Absent when the
   * entry takes every kind the settings allow, so a kind turned on later reaches it. See `cardsFor`.
   */
  cards?: RecallCard[];
  /**
   * Sentences elsewhere in the book the reader added for **Fill in the blank**, with **This sentence**'s **Add** in the
   * entry view. Absent when none. See `blankSentences`.
   */
  sentences?: BlankSentence[];
  /**
   * Which sentences **Fill in the blank** uses, as the reader chose in the editor. Absent when the entry follows the
   * Recall list settings' **Sentences for Fill in the blank**. See `blankFromOf`.
   */
  blankFrom?: BlankFrom;
  /**
   * For a passage, the words the reader chose to hide on a **Hidden words** card, by their place among the passage's
   * words (its text split at spaces), first is 0. Absent when none. Changing the passage's text clears them.
   */
  hidden?: number[];
  /**
   * When an **Export recall list** last wrote the entry to a note for the Spaced Repetition plugin. A later export
   * leaves it out, since the note keeps the plugin's schedule after each card and rewriting a card would lose it.
   * Absent when never exported. See `RecallExportModal.ts`.
   */
  exportedAt?: number;
  createdAt: number;
}

/**
 * Which sentences a **Fill in the blank** card uses (`blankSentences`):
 *
 * - **chosen**: *Only sentences you chose*, the one the entry was saved from and the ones the reader added.
 * - **furthest**: *Any sentence up to the furthest you chose*, those and the book's other sentences before the furthest
 *   of them.
 */
export type BlankFrom = 'chosen' | 'furthest';

/**
 * - **term**: a word or phrase, its `text`, with definitions.
 * - **passage**: a passage from the book, its `text`, reviewed by a question or hidden words.
 * - **card**: a question and answer the reader wrote, the question its `text` and the answer its `notes`.
 */
export type RecallKind = 'term' | 'passage' | 'card';

export interface RecallSource {
  cfiRange: string;
  /** The words as selected. */
  selectedText: string;
  /** The sentence or sentences holding them. */
  sentence: string;
  chapter?: string;
  chapterHref?: string;
  loc?: number;
  page?: string;
}

export interface RecallSense {
  /** The `DictionarySource.id`, `webster` or `wordnet`. */
  dictionary: string;
  pos?: string;
  text: string;
  examples?: string[];
}

/** One answer to one card. */
export interface RecallReview {
  entryId: string;
  at: number;
  card: RecallCard;
  result: RecallResult;
}

/**
 * A set of entries the reader named in **Select entries**, to review again from the start page. On every device,
 * since a set the reader went to the trouble of naming is worth having everywhere. It holds entry ids: an entry
 * deleted is dropped from it, and an entry added is not put in it. See docs/design/look-up-recall-list.md, Reviewing
 * when the reader likes.
 */
export interface RecallSet {
  id: string;
  name: string;
  entryIds: string[];
  createdAt: number;
}

export type RecallCard = 'meaning' | 'reverse' | 'blank' | 'choice' | 'question' | 'hidden' | 'answer';
export type RecallResult = 'again' | 'hard' | 'good' | 'easy';

/**
 * The book's own recall settings, one record for the book. See docs/design/look-up-recall-list.md, Settings.
 */
export interface RecallSettings {
  /** Add an entry for every look-up a dictionary answers. Not offered, so always off. */
  addAutomatically: boolean;
}

/**
 * A book's settings before any device has set one. A `sentencesAnywhere` an older version recorded (the review's start
 * page choice, removed 2026-12-06) is carried along and not read.
 */
export const DEFAULT_RECALL_SETTINGS: RecallSettings = { addAutomatically: false };

/** Words in a selection, counted as Look-up's `wordCount` counts them, after collapsing whitespace. */
function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/**
 * The most words a word or phrase in the recall list has. Webster's 1913's longest headword is 5 words. WordNet has
 * longer ones, up to 11, but a selection of 6 to 11 words is nearly always a sentence or part of one, not a name for
 * something.
 */
const MOST_TERM_WORDS = 5;

/** Ends as a sentence does, with `.`, `?`, `!` or `…`, and any closing quotation marks or brackets after it. */
const SENTENCE_END = /[.?!…]["'”’)\]]*$/;

/**
 * Whether a selection makes a word or phrase, or a passage.
 *
 * - **Past `MOST_TERM_WORDS` words, a passage.**
 * - **Ending as a sentence does, a passage too**, however short, such as *He left.* A sentence is something to recall
 *   with a question, not to define.
 * - **One word is always a word**, with or without a full stop. A selection dragged one character too far takes the
 *   full stop after *Rookhaven*, and *Mr.* ends in one.
 */
export function kindOf(selectedText: string): RecallKind {
  const n = words(selectedText);
  if (n > MOST_TERM_WORDS) return 'passage';
  return n > 1 && SENTENCE_END.test(selectedText.trim()) ? 'passage' : 'term';
}

/**
 * The words of an entry no dictionary knows, as they are compared. They are lower-cased, with spaces collapsed,
 * quotation marks and other punctuation around them taken off, and a final possessive `'s` dropped.
 *
 * **The possessive goes** because the search for every place an entry appears finds *Pip's* for *Pip*, so looking up
 * *Miss Havisham's* should open the entry for *Miss Havisham* rather than make a second one.
 */
export function plainWords(text: string): string {
  const trimmed = text
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  return trimmed.replace(/['’]s$/u, '');
}

/** What a word or phrase is matched by: its dictionary form when it has one, else its words. */
function termKey(headword: string | undefined, text: string): string {
  return headword ?? plainWords(text);
}

/** A selection about to become an entry, as matching sees it. */
export interface RecallCandidate {
  kind: RecallKind;
  /** The dictionary form that answered, lower-cased, when one did. */
  headword?: string;
  /** The words as selected. */
  selectedText: string;
  cfiRange: string;
}

/** Do two CFI ranges cover any of the same text? Touching at one point counts. */
export function rangesOverlap(a: string, b: string): boolean {
  try {
    return compare(collapse(a, false), collapse(b, true)) <= 0 && compare(collapse(b, false), collapse(a, true)) <= 0;
  } catch {
    return false;
  }
}

/** Is all of `inner` inside `outer`? The same range counts. */
export function rangeWithin(inner: string, outer: string): boolean {
  try {
    return (
      compare(collapse(outer, false), collapse(inner, false)) <= 0 &&
      compare(collapse(inner, true), collapse(outer, true)) <= 0
    );
  } catch {
    return false;
  }
}

/**
 * The entry in `entries` that `candidate` is the same thing as, or null.
 *
 * - A word or phrase matches by its dictionary form, or by its words when no dictionary answered. An entry saved where
 *   a dictionary answered keeps its headword, so a selection of the same word on a device without the dictionaries
 *   still finds it, since a bare headword is its own plain words.
 * - A passage matches a passage at an overlapping place in the book, since a reader rarely selects exactly the same
 *   words twice.
 */
export function findSame(entries: readonly RecallEntry[], candidate: RecallCandidate): RecallEntry | null {
  if (candidate.kind === 'passage') {
    return entries.find((e) => e.kind === 'passage' && rangesOverlap(e.source.cfiRange, candidate.cfiRange)) ?? null;
  }
  const key = termKey(candidate.headword, candidate.selectedText);
  if (!key) return null;
  return entries.find((e) => e.kind === 'term' && termKey(e.headword, e.text) === key) ?? null;
}
