import { describe, expect, it } from 'vitest';
import {
  bookTimesIn,
  calendarLevel,
  historyTotals,
  milestoneReached,
  personalBests,
  yearReview,
  yearsRead,
} from '../history-bests';
import { type DaySum, daysAcross, emptyRollup, type Rollup, withEntry } from '../reading-history';

const MONDAY = 1;
const day = (readSec: number, over: Partial<DaySum> = {}): DaySum => ({ readSec, listenSec: 0, ...over });

/** A made-up year and a bit: a run of days in March, a big week in June, chapters and books here and there. */
function madeUpDays(): Map<string, DaySum> {
  const days = new Map<string, DaySum>();
  days.set('2025-12-30', day(1800, { books: 1 }));
  for (let d = 2; d <= 6; d++) days.set(`2026-03-0${d}`, day(1200, { words: 10_000 }));
  days.set('2026-03-08', day(30));
  days.set('2026-06-01', day(3600, { listenSec: 600, chapters: 4 }));
  days.set('2026-06-02', day(4200, { chapters: 2, books: 1 }));
  days.set('2026-06-03', day(600, { books: 1 }));
  days.set('2026-09-10', day(4200, { chapters: 4 }));
  return days;
}

describe('personal bests', () => {
  it('finds the best day, week and month, the most chapters and books, and the longest run', () => {
    const bests = personalBests(madeUpDays(), MONDAY, '2026-12-17');
    expect(bests.longestRun).toBe(5);
    // 4,200 s on Jun 2 equals Jun 1's 3,600 + 600 listening, and Sep 10's: the earliest keeps it.
    expect(bests.day).toEqual({ start: '2026-06-01', amount: 4200 });
    expect(bests.week).toEqual({ start: '2026-06-01', amount: 9000 });
    expect(bests.month).toEqual({ start: '2026-06-01', amount: 9000 });
    expect(bests.chapters).toEqual({ start: '2026-06-01', amount: 4 });
    expect(bests.books).toEqual({ start: '2026-01-01', amount: 2 });
  });

  it('finds the longest weekly streak, which a marked rest day does not add to, and none with the weekly streak off', () => {
    // March 2 to 6, a Monday to a Friday, is one week of 5 days read.
    expect(personalBests(madeUpDays(), MONDAY, '2026-12-17').longestWeeks).toBe(1);
    const four = madeUpDays();
    four.delete('2026-03-06');
    expect(personalBests(four, MONDAY, '2026-12-17').longestWeeks).toBe(0);
    expect(personalBests(four, MONDAY, '2026-12-17', [], new Set(['2026-03-06'])).longestWeeks).toBe(0);
    const off = withEntry([], '2025-01-01', (e) => (e.weekStreakDays = 0));
    expect(personalBests(madeUpDays(), MONDAY, '2026-12-17', off).longestWeeks).toBeNull();
  });

  it('has none with nothing read, and leaves out days after today', () => {
    expect(personalBests(new Map(), MONDAY, '2026-12-17').day).toBeNull();
    const later = new Map([['2026-12-18', day(9000)]]);
    expect(personalBests(later, MONDAY, '2026-12-17').day).toBeNull();
  });
});

describe('milestones', () => {
  it('gives the highest reached of each kind, or 0', () => {
    const totals = (sec: number, words: number, books: number) => ({ sec, words, books });
    expect(milestoneReached('hours', totals(9 * 3600 + 3599, 0, 0))).toBe(0);
    expect(milestoneReached('hours', totals(10 * 3600, 0, 0))).toBe(10);
    expect(milestoneReached('hours', totals(2000 * 3600, 0, 0))).toBe(1000);
    expect(milestoneReached('words', totals(0, 99_999, 0))).toBe(0);
    expect(milestoneReached('words', totals(0, 450_000, 0))).toBe(100_000);
    expect(milestoneReached('words', totals(0, 3_200_000, 0))).toBe(3_000_000);
    expect(milestoneReached('books', totals(0, 0, 24))).toBe(10);
    expect(milestoneReached('books', totals(0, 0, 25))).toBe(25);
  });

  it('adds up every day: time with listening, words and books', () => {
    expect(historyTotals(madeUpDays())).toEqual({
      sec: 1800 + 6000 + 30 + 4200 + 4200 + 600 + 4200,
      words: 50_000,
      books: 3,
    });
  });
});

describe('the year', () => {
  it('reviews a year from its days alone', () => {
    const review = yearReview(madeUpDays(), '2026', MONDAY);
    expect(review).toMatchObject({ daysRead: 9, books: 2, chapters: 10, words: 50_000, longestRun: 5, listenSec: 600 });
    expect(review.bestWeek).toEqual({ start: '2026-06-01', amount: 9000 });
    expect(yearReview(madeUpDays(), '2025', MONDAY)).toMatchObject({ daysRead: 1, books: 1, longestRun: 1 });
  });

  it('offers each year from the first read to this one, the latest first', () => {
    expect(yearsRead(madeUpDays(), '2027-01-04')).toEqual(['2027', '2026', '2025']);
    expect(yearsRead(new Map(), '2026-12-17')).toEqual(['2026']);
  });

  it('finds the most-read book in a year across devices', () => {
    const rollup = (id: string, days: Record<string, Record<string, number>>): Rollup => {
      const r = emptyRollup(id, id);
      for (const [date, books] of Object.entries(days)) {
        const totals = Object.fromEntries(
          Object.entries(books).map(([p, readSec]) => [p, { readSec, listenSec: 0, words: 0, chapters: 0 }])
        );
        r.days[date] = { readSec: 0, listenSec: 0, words: 0, chapters: 0, books: totals };
      }
      return r;
    };
    const mac = rollup('mac', { '2026-03-02': { 'a.epub': 600, 'b.epub': 900 }, '2025-12-30': { 'c.epub': 9999 } });
    const phone = rollup('phone', { '2026-06-01': { 'a.epub': 600 } });
    expect(bookTimesIn([mac, phone], '2026')).toEqual([
      { path: 'a.epub', sec: 1200 },
      { path: 'b.epub', sec: 900 },
    ]);
    expect(daysAcross([mac]).get('2026-03-02')?.words).toBeUndefined();
  });

  it('shades a day by fixed steps of time', () => {
    expect([0, 59, 60, 899, 900, 1799, 1800, 3599, 3600].map(calendarLevel)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4]);
  });
});
