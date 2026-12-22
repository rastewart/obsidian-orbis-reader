import { describe, expect, it } from 'vitest';
import { goalProgress } from '../history-format';

describe('a goal and how far along it is', () => {
  it('gives the total against the goal until it is met', () => {
    expect(goalProgress('chapters', 0, 1)).toEqual({ value: '0 of 1 chapter', note: undefined });
    expect(goalProgress('chapters', 1, 3)).toEqual({ value: '1 of 3 chapters', note: undefined });
    expect(goalProgress('minutes', 29 * 60, 30)).toEqual({ value: '29 min of 30 min', note: undefined });
  });

  it('says a goal just met is met', () => {
    expect(goalProgress('books', 1, 1)).toEqual({ value: '1 of 1 book', note: '✓ met' });
    expect(goalProgress('books', 2, 2)).toEqual({ value: '2 of 2 books', note: '✓ met' });
    expect(goalProgress('minutes', 30 * 60 + 40, 30)).toEqual({ value: '30 min of 30 min', note: '✓ met' });
  });

  it('gives a total past the goal alone, with the goal after it', () => {
    expect(goalProgress('chapters', 2, 1)).toEqual({ value: '2 chapters', note: '✓ goal of 1 met' });
    expect(goalProgress('books', 13, 12)).toEqual({ value: '13 books', note: '✓ goal of 12 met' });
    expect(goalProgress('minutes', 65 * 60, 30)).toEqual({ value: '1 h 5 min', note: '✓ goal of 30 min met' });
  });
});
