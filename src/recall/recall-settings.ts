// The recall review's settings: which kinds of card it shows and which choices its start page offers. Both are on/off
// lists in the synced settings, for every book, and both keep at least one member on.
//
// Pure, so the rules are tests. See docs/design/look-up-recall-list.md, Choosing the cards and the choices.

import type { RecallToggle } from '../settings';
import type { RecallCard } from './recall-entry';

/**
 * The kinds of card a reader can turn off, for a word or phrase, in the order they take turns. **Passage recall** is
 * not among them, being a passage's only card.
 */
export const CHOOSABLE_CARDS: readonly RecallCard[] = ['meaning', 'blank', 'reverse'];

/** The start page's choices, in its order. */
export const REVIEW_CHOICES = ['due', 'all', 'choose'] as const;
export type ReviewChoice = (typeof REVIEW_CHOICES)[number];

/** A stored on/off list, with anything that is not a member left out. Not a list at all reads as none set: all on. */
export function recallToggles(stored: unknown): RecallToggle[] {
  if (!Array.isArray(stored)) return [];
  return stored.filter((m: unknown): m is RecallToggle => {
    if (typeof m !== 'object' || m === null) return false;
    const { id, visible } = m as Record<string, unknown>;
    return typeof id === 'string' && typeof visible === 'boolean';
  });
}

/** Is `id` on in `list`? A member absent from it is on, so a kind added later starts on. */
export function isOn(list: readonly RecallToggle[] | undefined, id: string): boolean {
  return list?.find((m) => m.id === id)?.visible ?? true;
}

/**
 * Which kinds of card the settings allow. Those the reader cannot turn off are always allowed. If every kind that
 * can be turned off is off, which the settings page does not allow, all of them are, so no entry loses its cards.
 */
export function cardsAllowed(list: readonly RecallToggle[] | undefined): (card: RecallCard) => boolean {
  const any = CHOOSABLE_CARDS.some((c) => isOn(list, c));
  return (card) => !any || !CHOOSABLE_CARDS.includes(card) || isOn(list, card);
}

/** The choices the start page offers, in its order. Every one, if the settings turn them all off. */
export function choicesOffered(list: readonly RecallToggle[] | undefined): ReviewChoice[] {
  const on = REVIEW_CHOICES.filter((c) => isOn(list, c));
  return on.length ? on : [...REVIEW_CHOICES];
}
