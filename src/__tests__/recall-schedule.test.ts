import { describe, expect, it } from 'vitest';
import type { RecallResult, RecallReview } from '../recall/recall-entry';
import { dueAt, isDue, nextBox, standing } from '../recall/schedule';

const DAY = 24 * 60 * 60 * 1000;
const review = (at: number, result: RecallResult, entryId = 'a'): RecallReview => ({
  entryId,
  at,
  card: 'meaning',
  result,
});

describe('nextBox', () => {
  it('moves up on Good or Easy, back to the first on Again, and stays on Hard', () => {
    expect(nextBox(2, 'good')).toBe(3);
    expect(nextBox(2, 'easy')).toBe(3);
    expect(nextBox(3, 'again')).toBe(1);
    expect(nextBox(3, 'hard')).toBe(3);
  });
});

describe('standing', () => {
  it('is box 1, never reviewed, for an entry with no reviews', () => {
    expect(standing('a', [])).toEqual({ box: 1, lastReviewed: null });
  });

  it('replays the reviews in the order they happened, whatever order they are given in', () => {
    const reviews = [review(3 * DAY, 'good'), review(1 * DAY, 'good'), review(2 * DAY, 'again')];
    expect(standing('a', reviews)).toEqual({ box: 2, lastReviewed: 3 * DAY });
  });

  it('counts only its own entry', () => {
    expect(standing('a', [review(DAY, 'good', 'b')])).toEqual({ box: 1, lastReviewed: null });
  });
});

describe('dueAt', () => {
  it('is due at once when never reviewed', () => {
    expect(dueAt('a', [])).toBe(0);
    expect(isDue('a', [], 0)).toBe(true);
  });

  it('is due 2^(n-1) days after the last review in box n', () => {
    // Good from box 1 puts it in box 2: two days.
    expect(dueAt('a', [review(10 * DAY, 'good')])).toBe(12 * DAY);
    // Again puts it in box 1: one day.
    expect(dueAt('a', [review(10 * DAY, 'again')])).toBe(11 * DAY);
    // Three Goods put it in box 4: eight days after the last.
    expect(dueAt('a', [review(1 * DAY, 'good'), review(3 * DAY, 'good'), review(7 * DAY, 'good')])).toBe(15 * DAY);
  });

  it('is not due before then', () => {
    expect(isDue('a', [review(10 * DAY, 'good')], 11 * DAY)).toBe(false);
    expect(isDue('a', [review(10 * DAY, 'good')], 12 * DAY)).toBe(true);
  });
});
