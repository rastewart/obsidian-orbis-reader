// The cards a recall list entry makes for a review, which one it shows next, and which entries are due.
//
// Pure, with no vault and no reader, so the rules in docs/design/look-up-recall-list.md, Reviewing, are tests before
// they are device tests. Which sentences a **Blank** card may use is `blank-sentences.ts`.

import { type BlankPart, type BlankSentence, blankParts, savedSentence, wholeWords } from './blank-sentences';
import { hiddenParts } from './hidden-words';
import type { RecallCard, RecallEntry, RecallReview } from './recall-entry';
import { CHOOSABLE_CARDS, PASSAGE_CARDS, TERM_CARDS } from './recall-settings';
import { DEFAULT_GAPS, dayOf, dueDay } from './schedule';
import { shuffled } from './shuffle';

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
  /** The book's entries, whose definitions are a **Choice** card's wrong answers. Without them, no Choice card. */
  entries?: readonly RecallEntry[];
}

/** How many other entries with a definition a book needs for a **Choice** card: one for each wrong answer. */
export const CHOICE_OTHERS = 3;

/** A **Choice** card's possible wrong answers: the book's other words and phrases with a definition. */
export function choiceOthers(entry: RecallEntry, entries: readonly RecallEntry[]): RecallEntry[] {
  return entries.filter((e) => e.id !== entry.id && e.kind === 'term' && !!definitionOf(e));
}

/**
 * The definition an entry is known by on a **Choice** card: its first sense kept, or the first line of the reader's
 * own. Empty when it has neither.
 */
export function definitionOf(entry: RecallEntry): string {
  const sense = entry.senses[0]?.text.trim();
  if (sense) return sense;
  return (entry.notes ?? '').trim().split('\n')[0]?.trim() ?? '';
}

const ANY_CARD: CardRules = { allowed: () => true };

/** The sentences a **Blank** card for the entry may use, under `rules`. */
export function sentencesFor(entry: RecallEntry, rules: CardRules): readonly BlankSentence[] {
  if (rules.sentences) return rules.sentences(entry);
  return blankOf(entry) ? [savedSentence(entry)] : [];
}

/** Can the entry make a card of this kind, whatever the settings say? */
function canMake(entry: RecallEntry, card: RecallCard, rules: CardRules): boolean {
  if (card === 'blank') return sentencesFor(entry, rules).length > 0;
  if (card === 'question') return !!entry.question?.trim();
  if (card === 'hidden') return !!hiddenParts(entry);
  if (card === 'choice') return choiceOthers(entry, rules.entries ?? []).length >= CHOICE_OTHERS;
  return true;
}

/**
 * How many more of the book's other words or phrases need a definition before the entry can have a **Choice** card,
 * which takes its wrong answers from them. 0 when it has enough, and for a passage or a question and answer.
 */
export function choiceShortBy(entry: RecallEntry, rules: CardRules): number {
  if (entry.kind !== 'term') return 0;
  return Math.max(0, CHOICE_OTHERS - choiceOthers(entry, rules.entries ?? []).length);
}

/**
 * The kinds of card the reader can choose between for this entry in the editor: those the settings allow, of the
 * ones its kind takes turns with, that it can make. For a word or phrase, **Fill in the blank** only when a sentence
 * makes one. For a passage, **Passage recall** when it has a question, and **Hidden words** when words are hidden.
 */
export function choosableCards(entry: RecallEntry, rules: CardRules = ANY_CARD): RecallCard[] {
  if (entry.kind === 'card') return [];
  const kinds = entry.kind === 'passage' ? PASSAGE_CARDS : TERM_CARDS;
  return kinds.filter((c) => rules.allowed(c) && canMake(entry, c, rules));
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
 * - **A word or phrase with a definition**: **Meaning**, then **Blank** when a sentence makes one, then **Reverse**,
 *   then **Choice** when the book has enough other entries with one. A word saved with a question, before words
 *   stopped being given one, keeps its **Question** card after them.
 * - **A passage**: **Question** when it has one, then **Hidden words** when words are hidden.
 * - **A question and answer**: **Answer**, its only card, once it has both.
 *
 * None for an entry with nothing to ask, such as a passage with neither, or a word whose every kind of card is
 * turned off. It is kept, but not reviewed.
 */
export function cardsFor(entry: RecallEntry, rules: CardRules = ANY_CARD): RecallCard[] {
  if (entry.kind === 'card') return entry.text.trim() && entry.notes?.trim() ? ['answer'] : [];
  const chosen = entryCards(entry);
  const mine = (c: RecallCard): boolean => !chosen || chosen.includes(c);
  if (entry.kind === 'passage') return choosableCards(entry, rules).filter(mine);
  const cards = defined(entry) ? choosableCards(entry, rules).filter(mine) : [];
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
 * overdue, then the soonest due, so what most needs a review comes first. **Entries due on the same day are shuffled**,
 * a new order each review, so a batch saved together is not always met in the order it was made, and its place in the
 * run is no cue. With `all`, the start page's **Shuffle all the cards**, the whole review is shuffled and what is due
 * does not count. `random` is the shuffle's, 0 to 1, given in tests.
 */
export function reviewOrder(
  entries: readonly RecallEntry[],
  reviews: readonly RecallReview[],
  rules: CardRules,
  all: boolean,
  random: () => number = Math.random,
  gaps: readonly number[] = DEFAULT_GAPS
): RecallEntry[] {
  const mixed = shuffled(
    entries.filter((e) => cardsFor(e, rules).length > 0),
    random
  );
  if (all) return mixed;
  // A stable sort, so entries due the same day keep the shuffled order.
  return mixed
    .map((entry) => ({ entry, due: dueDay(entry.id, reviews, gaps) ?? Number.NEGATIVE_INFINITY }))
    .sort((a, b) => a.due - b.due)
    .map((d) => d.entry);
}

/**
 * The entries due at `now` that have a card to show, longest overdue first, those due the same day in the order made.
 * The tab counts them and **Due today** reviews them, in `reviewOrder`. `gaps` is the schedule's.
 */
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
