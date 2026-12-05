// The cards a recall list entry makes for a review, which one it shows next, and which entries are due.
//
// Pure, with no vault and no reader, so the rules in docs/design/look-up-recall-list.md, Reviewing, are tests before
// they are device tests. The first version makes four of the design's five cards. **Choice**, and **Blank** from a
// sentence other than the one saved with the entry, wait for the open questions on them to be decided.

import type { RecallCard, RecallEntry, RecallReview } from './recall-entry';
import { DEFAULT_GAPS, dayOf, dueDay } from './schedule';

/** The most of a sentence an entry's words can be, for the sentence to make a **Blank** card: about half. */
const MOST_BLANK_SHARE = 0.5;

/** A piece of a **Blank** card's sentence: words shown, or the entry's words, hidden on the front. */
export interface BlankPart {
  text: string;
  gap: boolean;
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** `words`, wherever they are in a text as whole words, ignoring capitals, with any spaces between them. */
function wholeWords(words: readonly string[]): RegExp | null {
  const alternatives = words
    .map((w) => w.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .map((w) => escaped(w).replace(/ /g, '\\s+'));
  if (!alternatives.length) return null;
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${alternatives.join('|')})(?![\\p{L}\\p{N}])`, 'giu');
}

/**
 * The sentence saved with the entry, cut where the words as selected are, for a **Blank** card. Every place they are in
 * it is a gap, so the answer is not left showing in a second one.
 *
 * **Null when it would ask nothing**: the words are not in the sentence, or they are more than about half its words, so
 * too little is left to be a clue. The gap hides the words as they are in the sentence, not the entry's text, which may
 * be the dictionary form.
 */
export function blankOf(entry: RecallEntry): BlankPart[] | null {
  const sentence = entry.source.sentence.replace(/\s+/g, ' ').trim();
  const selected = entry.source.selectedText.replace(/\s+/g, ' ').trim();
  if (!sentence || !selected) return null;
  if (wordCount(selected) > wordCount(sentence) * MOST_BLANK_SHARE) return null;
  const pattern = wholeWords([selected]);
  if (!pattern) return null;
  const parts: BlankPart[] = [];
  let from = 0;
  for (const match of sentence.matchAll(pattern)) {
    const at = match.index ?? 0;
    if (at > from) parts.push({ text: sentence.slice(from, at), gap: false });
    parts.push({ text: match[0], gap: true });
    from = at + match[0].length;
  }
  if (!parts.some((p) => p.gap)) return null;
  if (from < sentence.length) parts.push({ text: sentence.slice(from), gap: false });
  return parts;
}

/**
 * `text` with the entry's own words taken out, for the front of a **Reverse** card. A definition that quotes the word,
 * as Webster's examples do, would otherwise give the answer away.
 */
export function withoutEntry(text: string, entry: RecallEntry): string {
  const pattern = wholeWords([entry.text, entry.headword ?? '', entry.source.selectedText]);
  return pattern ? text.replace(pattern, '___') : text;
}

/** Does the entry have a definition to be reviewed by: a sense kept, or the reader's own? */
function defined(entry: RecallEntry): boolean {
  return entry.senses.length > 0 || !!entry.notes?.trim();
}

/**
 * The cards the entry can make, in the order they take turns.
 *
 * - **A word or phrase with a definition**: **Meaning**, then **Blank** when its sentence makes one, then **Reverse**.
 * - **A question**: **Question**. Only a passage is given one now. A word saved with one before keeps its card.
 *
 * None for an entry with nothing to ask, such as a passage without a question. It is kept, but not reviewed.
 */
export function cardsFor(entry: RecallEntry): RecallCard[] {
  const cards: RecallCard[] = [];
  if (entry.kind === 'term' && defined(entry)) {
    cards.push('meaning');
    if (blankOf(entry)) cards.push('blank');
    cards.push('reverse');
  }
  if (entry.question?.trim()) cards.push('question');
  return cards;
}

/**
 * The card the entry shows in this review: the one after the card its last review showed, in turn. The first card for
 * an entry never reviewed, or whose last card it can no longer make.
 */
export function nextCard(entry: RecallEntry, reviews: readonly RecallReview[]): RecallCard | null {
  const cards = cardsFor(entry);
  if (!cards.length) return null;
  let last: RecallReview | null = null;
  for (const r of reviews) if (r.entryId === entry.id && (!last || r.at >= last.at)) last = r;
  const at = last ? cards.indexOf(last.card) : -1;
  return at < 0 ? cards[0] : cards[(at + 1) % cards.length];
}

/** The entries with a card to show, each with the day it is due, longest overdue first. */
function byDue(entries: readonly RecallEntry[], reviews: readonly RecallReview[], gaps: readonly number[]) {
  return entries
    .filter((e) => cardsFor(e).length > 0)
    .map((entry, i) => ({ entry, i, due: dueDay(entry.id, reviews, gaps) ?? Number.NEGATIVE_INFINITY }))
    .sort((a, b) => a.due - b.due || a.i - b.i);
}

/**
 * The entries that have a card to show, in the order a review takes them: those never reviewed first, then the longest
 * overdue, then the soonest due. Entries due on the same day keep the list's order, which is the order they were made.
 * **All entries** and **Choose** review in this order, so what most needs a review comes first.
 */
export function inDueOrder(
  entries: readonly RecallEntry[],
  reviews: readonly RecallReview[],
  gaps: readonly number[] = DEFAULT_GAPS
): RecallEntry[] {
  return byDue(entries, reviews, gaps).map((d) => d.entry);
}

/** The entries due at `now` that have a card to show, in the order `inDueOrder` gives. `gaps` is the schedule's. */
export function dueEntries(
  entries: readonly RecallEntry[],
  reviews: readonly RecallReview[],
  now: number,
  gaps: readonly number[] = DEFAULT_GAPS
): RecallEntry[] {
  const today = dayOf(now);
  return byDue(entries, reviews, gaps)
    .filter((d) => d.due <= today)
    .map((d) => d.entry);
}
