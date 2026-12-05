// Making a recall list entry from a selection in the book, with the words, the sentence they are in, where they are,
// and what the dictionaries said.
//
// Split from `RecallController` so the shape of a new entry is a test rather than a device check. See
// docs/design/look-up-recall-list.md, Adding an entry.

import { kindOf, type RecallEntry, type RecallSense, type RecallSource } from '../../recall/recall-entry';
import { sentenceAt } from '../sentence-cursor';
import type { ReadingUnit } from '../tts/tts-blocks';

/** A selection in the book, as the recall list needs it: the live range, for its sentence, and its CFI. */
export interface RecallPlace {
  range: Range;
  cfiRange: string;
}

/** What one dictionary answered, as an entry keeps it. */
export interface RecallHit {
  /** The `DictionarySource.id`, `webster` or `wordnet`. */
  dictionary: string;
  /** The form of the word it had an entry for, lower-cased. */
  headword: string;
  senses: Omit<RecallSense, 'dictionary'>[];
}

/** Everything a new entry is made from. */
export interface NewRecallEntry {
  id: string;
  /** The words as selected, whitespace collapsed. */
  selectedText: string;
  /** Where they are, with the sentence that holds them and the place stamps a note carries. */
  source: Omit<RecallSource, 'selectedText'>;
  /** What the dictionaries said, in the order the Look-up dialog shows them. Empty when none answered. */
  hits: readonly RecallHit[];
  now: number;
}

/**
 * A new entry.
 *
 * - **Its words start as the dictionary form**, or as the selection when no dictionary answered.
 * - **Every sense is copied, and all are kept**, so nothing is lost before the reader chooses in the editor.
 * - **A passage keeps no senses and no headword.** The dialog does not ask the dictionaries about one.
 */
export function newRecallEntry(n: NewRecallEntry): RecallEntry {
  const kind = kindOf(n.selectedText);
  const hits = kind === 'passage' ? [] : n.hits;
  const headword = hits[0]?.headword;
  const senses: RecallSense[] = hits.flatMap((h) => h.senses.map((s) => ({ dictionary: h.dictionary, ...s })));
  return {
    id: n.id,
    text: headword ?? n.selectedText,
    kind,
    ...(headword ? { headword } : {}),
    source: { ...n.source, selectedText: n.selectedText },
    senses,
    createdAt: n.now,
  };
}

/** What the reader wrote in the new-entry editor, for an entry made from scratch. */
export interface OwnDraft {
  kind: 'term' | 'card';
  /** The word or phrase, or the question. */
  text: string;
  /** The reader's own definition, or the answer. */
  notes: string;
  /** The dictionary form that answered **Look up**, lower-cased, when one did and the word was not changed since. */
  headword?: string;
  /** The senses the reader kept from **Look up**. */
  senses: RecallSense[];
}

/**
 * An entry made from scratch, at the page the reader was on. **Marked `own`**, with no selected words and no sentence,
 * so nothing in the book is marked as its saved place, and its place is named as where it was made.
 */
export function ownRecallEntry(
  draft: OwnDraft,
  page: Omit<RecallSource, 'selectedText' | 'sentence'>,
  id: string,
  now: number
): RecallEntry {
  const text = draft.text.trim().replace(/\s+/g, ' ');
  const notes = draft.notes.trim();
  const term = draft.kind === 'term';
  return {
    id,
    text: term && draft.headword ? draft.headword : text,
    kind: draft.kind,
    ...(term && draft.headword ? { headword: draft.headword } : {}),
    own: true,
    source: { ...page, selectedText: '', sentence: '' },
    senses: term ? draft.senses : [],
    ...(notes ? { notes } : {}),
    createdAt: now,
  };
}

/**
 * The sentence or sentences holding `range`, found as Select sentence and listening find them. A selection that
 * spans sentences keeps all of them. Falls back to the selection itself when it is in no sentence the book's text
 * gives, such as a heading.
 */
export function sentenceAround(units: readonly ReadingUnit[], range: Range): string {
  const from = sentenceAt(units, range.startContainer, range.startOffset);
  const to = sentenceAt(units, range.endContainer, range.endOffset);
  const selected = range.toString().replace(/\s+/g, ' ').trim();
  if (from < 0 || to < from) return selected;
  const text = units
    .slice(from, to + 1)
    .map((u) => u.text)
    .join(' ');
  // A point outside every sentence lands on the last one before it, which may not hold the selection at all.
  return text.includes(selected) ? text : selected;
}
