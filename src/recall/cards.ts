// The cards a recall list entry makes for a review, which one it shows next, and which entries are due.
//
// Pure, with no vault and no reader, so the rules in docs/design/look-up-recall-list.md, Reviewing, are tests before
// they are device tests. Which sentences a **Blank** card may use is `blank-sentences.ts`.

import { type BlankPart, type BlankSentence, blankParts, savedSentence, wholeWords } from './blank-sentences';
import type { RecallCard, RecallEntry, RecallReview } from './recall-entry';
import { CHOOSABLE_CARDS } from './recall-settings';
import { DEFAULT_GAPS, dayOf, dueDay } from './schedule';

export type { BlankPart, BlankSentence };

/**
 * The sentence saved with the entry, cut where the words as selected are, for a **Blank** card. Null when it would ask
 * nothing (see `blankParts`). The gap hides the words as they are in the sentence, not the entry's text, which may be
 * the dictionary form.
 */
export function blankOf(entry: RecallEntry): BlankPart[] | null {
  const saved = savedSentence(entry);
  return blankParts(saved.sentence, saved.words);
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

/** Which kinds of card are allowed: by the settings, for every book. */
export type CardsAllowed = (card: RecallCard) => boolean;

/**
 * What decides the cards an entry makes, beyond the entry itself: the kinds the settings allow, and the sentences a
 * **Blank** card may use, worked out by the caller from the book's search (`blankSentences`). Without `sentences`,
 * only the sentence saved with the entry.
 */
export interface CardRules {
  allowed: CardsAllowed;
  sentences?: (entry: RecallEntry) => readonly BlankSentence[];
}

const ANY_CARD: CardRules = { allowed: () => true };

/** The sentences a **Blank** card for the entry may use, under `rules`. */
export function sentencesFor(entry: RecallEntry, rules: CardRules): readonly BlankSentence[] {
  if (rules.sentences) return rules.sentences(entry);
  return blankOf(entry) ? [savedSentence(entry)] : [];
}

/**
 * The kinds of card the reader can choose between for this entry in the editor: those the settings allow, of the
 * ones a word or phrase takes turns with. **Fill in the blank** only when a sentence makes one. None for a passage.
 */
export function choosableCards(entry: RecallEntry, rules: CardRules = ANY_CARD): RecallCard[] {
  if (entry.kind !== 'term') return [];
  return CHOOSABLE_CARDS.filter((c) => rules.allowed(c) && (c !== 'blank' || sentencesFor(entry, rules).length > 0));
}

/**
 * The kinds of card the reader chose for the entry in the editor, or null when it takes every kind the settings
 * allow. Anything not a kind of card that can be chosen is left out, as a newer device may know more.
 */
export function entryCards(entry: RecallEntry): RecallCard[] | null {
  const chosen: unknown = entry.cards;
  if (!Array.isArray(chosen)) return null;
  return CHOOSABLE_CARDS.filter((c) => chosen.includes(c));
}

/**
 * The cards the entry can make, in the order they take turns: those the settings allow, of the ones the reader chose
 * for it.
 *
 * - **A word or phrase with a definition**: **Meaning**, then **Blank** when a sentence makes one, then **Reverse**.
 * - **A question**: **Question**. Only a passage is given one now. A word saved with one before keeps its card. It is
 *   not one the reader turns off, being a passage's only card.
 *
 * None for an entry with nothing to ask, such as a passage without a question, or a word whose every kind of card is
 * turned off. It is kept, but not reviewed.
 */
export function cardsFor(entry: RecallEntry, rules: CardRules = ANY_CARD): RecallCard[] {
  const chosen = entryCards(entry);
  const cards = defined(entry) ? choosableCards(entry, rules).filter((c) => !chosen || chosen.includes(c)) : [];
  if (entry.question?.trim()) cards.push('question');
  return cards;
}

/**
 * The card the entry shows in this review: the one after the card its last review showed, in turn. The first card for
 * an entry never reviewed, or whose last card it can no longer make.
 */
export function nextCard(
  entry: RecallEntry,
  reviews: readonly RecallReview[],
  rules: CardRules = ANY_CARD
): RecallCard | null {
  const cards = cardsFor(entry, rules);
  if (!cards.length) return null;
  let last: RecallReview | null = null;
  for (const r of reviews) if (r.entryId === entry.id && (!last || r.at >= last.at)) last = r;
  const at = last ? cards.indexOf(last.card) : -1;
  return at < 0 ? cards[0] : cards[(at + 1) % cards.length];
}

/** The entries with a card to show, each with the day it is due, longest overdue first. */
function byDue(
  entries: readonly RecallEntry[],
  reviews: readonly RecallReview[],
  rules: CardRules,
  gaps: readonly number[]
) {
  return entries
    .filter((e) => cardsFor(e, rules).length > 0)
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
  rules: CardRules = ANY_CARD,
  gaps: readonly number[] = DEFAULT_GAPS
): RecallEntry[] {
  return byDue(entries, reviews, rules, gaps).map((d) => d.entry);
}

/** The entries due at `now` that have a card to show, in the order `inDueOrder` gives. `gaps` is the schedule's. */
export function dueEntries(
  entries: readonly RecallEntry[],
  reviews: readonly RecallReview[],
  now: number,
  rules: CardRules = ANY_CARD,
  gaps: readonly number[] = DEFAULT_GAPS
): RecallEntry[] {
  const today = dayOf(now);
  return byDue(entries, reviews, rules, gaps)
    .filter((d) => d.due <= today)
    .map((d) => d.entry);
}
