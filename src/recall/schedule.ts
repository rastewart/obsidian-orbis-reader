// When a recall list entry is next due, worked out from its review history and never stored.
//
// Every device works out the same answer from the same reviews, so there is nothing to sync and nothing to conflict,
// and the method can change later (to FSRS, say) with no migration, since it reads the same history.
//
// The first method is boxes, the Leitner system. See docs/design/look-up-recall-list.md, Review history.

import type { RecallResult, RecallReview } from './recall-entry';

const DAY_MS = 24 * 60 * 60 * 1000;

/** The box an entry is in after `result`, from `box`. Good or Easy moves it up, Again sends it back, Hard keeps it. */
export function nextBox(box: number, result: RecallResult): number {
  if (result === 'again') return 1;
  if (result === 'hard') return box;
  return box + 1;
}

/** Reviews in the order they happened. Ties keep the order given, which the rebuild already makes the same everywhere. */
function inOrder(reviews: readonly RecallReview[]): RecallReview[] {
  return reviews
    .map((r, i) => ({ r, i }))
    .sort((a, b) => a.r.at - b.r.at || a.i - b.i)
    .map(({ r }) => r);
}

/** Where one entry stands: its box, and when it was last reviewed. Box 1 and no review for an entry never reviewed. */
export interface RecallStanding {
  box: number;
  lastReviewed: number | null;
}

/** The standing of the entry `entryId`, from every review of every entry. */
export function standing(entryId: string, reviews: readonly RecallReview[]): RecallStanding {
  let box = 1;
  let lastReviewed: number | null = null;
  for (const r of inOrder(reviews.filter((r) => r.entryId === entryId))) {
    box = nextBox(box, r.result);
    lastReviewed = r.at;
  }
  return { box, lastReviewed };
}

/**
 * When the entry is next due, as a time. An entry never reviewed is due at once, which is time 0.
 *
 * An entry in box *n* is due 2<sup>*n*−1</sup> days after its last review. That is one day in box 1, two in box 2 and
 * four in box 3.
 */
export function dueAt(entryId: string, reviews: readonly RecallReview[]): number {
  const { box, lastReviewed } = standing(entryId, reviews);
  if (lastReviewed === null) return 0;
  return lastReviewed + 2 ** (box - 1) * DAY_MS;
}

/** Is the entry due at `now`? */
export function isDue(entryId: string, reviews: readonly RecallReview[], now: number): boolean {
  return dueAt(entryId, reviews) <= now;
}
