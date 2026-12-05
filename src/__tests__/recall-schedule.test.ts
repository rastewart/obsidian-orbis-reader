import { describe, expect, it } from 'vitest';
import type { RecallResult, RecallReview } from '../recall/recall-entry';
import { DEFAULT_GAPS, dayOf, daysAfter, dueDay, gapOf, isDue, nextBox, standing, statusOf } from '../recall/schedule';

const DAY = 24 * 60 * 60 * 1000;
const review = (at: number, result: RecallResult, entryId = 'a'): RecallReview => ({
  entryId,
  at,
  card: 'meaning',
  result,
});

describe('nextBox', () => {
  it('moves up one on Got it and two on Easy, back to the first on Forgot, and stays on Hard', () => {
    expect(nextBox(2, 'good')).toBe(3);
    expect(nextBox(2, 'easy')).toBe(4);
    expect(nextBox(3, 'again')).toBe(1);
    expect(nextBox(3, 'hard')).toBe(3);
  });

  it('goes no further than the last box', () => {
    expect(nextBox(7, 'good')).toBe(7);
    expect(nextBox(6, 'easy')).toBe(7);
    expect(nextBox(3, 'easy', 4)).toBe(4);
  });
});

describe('gapOf', () => {
  it("is the box's gap in days, and the last box's past the end", () => {
    expect(DEFAULT_GAPS).toEqual([1, 2, 4, 8, 16, 32, 64]);
    expect(gapOf(1)).toBe(1);
    expect(gapOf(3)).toBe(4);
    expect(gapOf(9)).toBe(64);
    expect(gapOf(2, [1, 3, 7])).toBe(3);
  });
});

describe('dayOf', () => {
  const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).getTime();

  it('counts calendar days in local time, starting at 4 am', () => {
    expect(dayOf(at(2, 9))).toBe(dayOf(at(2, 23)));
    expect(dayOf(at(3, 9)) - dayOf(at(2, 21))).toBe(1);
    // Just after midnight is still the evening before, until 4 am.
    expect(dayOf(at(3, 0, 30))).toBe(dayOf(at(2, 21)));
    expect(dayOf(at(3, 4))).toBe(dayOf(at(2, 21)) + 1);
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

describe('dueDay', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();

  it('is due at once when never reviewed', () => {
    expect(dueDay('a', [])).toBeNull();
    expect(isDue('a', [], 0)).toBe(true);
  });

  it("is due on the day its box's gap ends, counted from the day of the last review", () => {
    // Got it from box 1 puts it in box 2: two days.
    expect(dueDay('a', [review(at(10, 21), 'good')])).toBe(dayOf(at(12, 9)));
    // Forgot puts it in box 1: one day.
    expect(dueDay('a', [review(at(10, 21), 'again')])).toBe(dayOf(at(11, 9)));
    // Easy from box 1 puts it in box 3: four days.
    expect(dueDay('a', [review(at(10, 21), 'easy')])).toBe(dayOf(at(14, 9)));
  });

  it('is due from the start of that day, whatever time of day the answer was', () => {
    const reviews = [review(at(10, 21), 'again')];
    expect(isDue('a', reviews, at(11, 3))).toBe(false);
    expect(isDue('a', reviews, at(11, 5))).toBe(true);
  });

  it('follows the gaps it is given', () => {
    expect(dueDay('a', [review(at(10, 9), 'good')], [1, 3, 7])).toBe(dayOf(at(13, 9)));
  });
});

describe('statusOf', () => {
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();

  it('is box 1, never reviewed, due now and coming back daily for a new entry', () => {
    expect(statusOf('a', [], at(20, 9))).toEqual({ box: 1, lastDaysAgo: null, every: 1, dueIn: 0 });
  });

  it('says how many days ago it was last reviewed, how often it comes back, and when it is due', () => {
    const reviews = [review(at(18, 21), 'good'), review(at(18, 22), 'good')];
    expect(statusOf('a', reviews, at(20, 9))).toEqual({ box: 3, lastDaysAgo: 2, every: 4, dueIn: 2 });
  });

  it('is due by a negative count when overdue', () => {
    expect(statusOf('a', [review(at(10, 9), 'again')], at(20, 9)).dueIn).toBe(-9);
  });
});

describe('daysAfter', () => {
  it('says when each answer brings an entry back', () => {
    expect([daysAfter(1, 'again'), daysAfter(1, 'hard'), daysAfter(1, 'good'), daysAfter(1, 'easy')]).toEqual([
      1, 1, 2, 4,
    ]);
    expect([daysAfter(3, 'again'), daysAfter(3, 'hard'), daysAfter(3, 'good'), daysAfter(3, 'easy')]).toEqual([
      1, 4, 8, 16,
    ]);
  });
});
