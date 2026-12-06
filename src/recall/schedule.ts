// When a recall list entry is next due, worked out from its review history and never stored.
//
// Every device works out the same answer from the same reviews, so there is nothing to sync and nothing to conflict,
// and the method can change later (to FSRS, say) with no migration, since it reads the same history.
//
// The method is boxes, the Leitner system, each box with a gap in days. Each entry has a schedule of its own, from its
// own answers. See docs/design/look-up-recall-list.md, Review history and Reviewing when the reader likes.

import type { RecallResult, RecallReview } from './recall-entry';

/**
 * The gap after an answer, in days, for each box from the first. Seven boxes, reaching 64 days. An entry in the last
 * box stays there on **Got it** or **Easy**.
 */
export const DEFAULT_GAPS: readonly number[] = [1, 2, 4, 8, 16, 32, 64];

/** The hour a day starts at, so a review just after midnight counts as the evening before, as Anki counts days. */
const DAY_STARTS_AT_HOUR = 4;

/**
 * The day `time` falls on, in this device's time zone, as a count of days, with each day starting at 4 am. Two times
 * on the same day give the same number, and the next day's is one more, whatever the length of the day between.
 */
export function dayOf(time: number): number {
  const d = new Date(time);
  d.setHours(d.getHours() - DAY_STARTS_AT_HOUR);
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}

/**
 * The box an entry is in after `result`, from `box`, with `boxes` boxes. **Forgot** sends it back to the first,
 * **Hard** keeps it, **Got it** moves it up one and **Easy** up two, no further than the last.
 */
export function nextBox(box: number, result: RecallResult, boxes = DEFAULT_GAPS.length): number {
  if (result === 'again') return 1;
  if (result === 'hard') return Math.min(box, boxes);
  return Math.min(box + (result === 'easy' ? 2 : 1), boxes);
}

/** The gap after an answer that leaves an entry in `box`, in days. */
export function gapOf(box: number, gaps: readonly number[] = DEFAULT_GAPS): number {
  return gaps[Math.min(box, gaps.length) - 1] ?? 1;
}

/**
 * Reviews in the order they happened. Ties keep the order given, which the rebuild already makes the same everywhere.
 */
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
export function standing(
  entryId: string,
  reviews: readonly RecallReview[],
  gaps: readonly number[] = DEFAULT_GAPS
): RecallStanding {
  let box = 1;
  let lastReviewed: number | null = null;
  for (const r of inOrder(reviews.filter((r) => r.entryId === entryId))) {
    box = nextBox(box, r.result, gaps.length);
    lastReviewed = r.at;
  }
  return { box, lastReviewed };
}

/**
 * The day the entry is next due, as `dayOf` counts days, or null for an entry never reviewed, which is due at once.
 * It is due on the day its box's gap ends, counted from the day of its last review, whatever time of day that was.
 */
export function dueDay(
  entryId: string,
  reviews: readonly RecallReview[],
  gaps: readonly number[] = DEFAULT_GAPS
): number | null {
  const { box, lastReviewed } = standing(entryId, reviews, gaps);
  if (lastReviewed === null) return null;
  return dayOf(lastReviewed) + gapOf(box, gaps);
}

/** Is the entry due at `now`? */
export function isDue(
  entryId: string,
  reviews: readonly RecallReview[],
  now: number,
  gaps: readonly number[] = DEFAULT_GAPS
): boolean {
  const day = dueDay(entryId, reviews, gaps);
  return day === null || day <= dayOf(now);
}

/** An entry's status, in days, as the card's top line and the Recall list tab's rows say it. */
export interface RecallStatus {
  box: number;
  /** How many days ago it was last reviewed, 0 for today. Null when it never has been. */
  lastDaysAgo: number | null;
  /** The gap of the box it is in, in days: how often it is coming back. */
  every: number;
  /** In how many days it is due, 0 or less when it is due now. 0 for an entry never reviewed. */
  dueIn: number;
}

/** The status of the entry `entryId` at `now`. */
export function statusOf(
  entryId: string,
  reviews: readonly RecallReview[],
  now: number,
  gaps: readonly number[] = DEFAULT_GAPS
): RecallStatus {
  const { box, lastReviewed } = standing(entryId, reviews, gaps);
  const today = dayOf(now);
  const due = dueDay(entryId, reviews, gaps);
  return {
    box,
    lastDaysAgo: lastReviewed === null ? null : today - dayOf(lastReviewed),
    every: gapOf(box, gaps),
    dueIn: due === null ? 0 : due - today,
  };
}

/** In how many days an entry in `box` comes back after `result`. */
export function daysAfter(box: number, result: RecallResult, gaps: readonly number[] = DEFAULT_GAPS): number {
  return gapOf(nextBox(box, result, gaps.length), gaps);
}
