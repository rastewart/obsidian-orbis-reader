import { describe, expect, it } from 'vitest';
import { historyOrbisOf, sameHistoryOrbis } from '../finish-by';
import { finishedInYear, finishedPatch, unfinishedPatch, withFinished } from '../finished-books';
import { goalNoticeDue, goalStreak, periodTotal } from '../history-periods';
import {
  type BookSum,
  booksAcross,
  type DaySum,
  emptyHistoryFile,
  emptyRollup,
  parseRollup,
  settleGoals,
  withBook,
  withGoal,
} from '../reading-history';

const MONDAY = 1;
const book = (path: string, finished: string[], over: Partial<BookSum> = {}): BookSum => ({
  path,
  title: path.replace(/\.epub$/, ''),
  readSec: 0,
  listenSec: 0,
  lastRead: '',
  finished,
  ...over,
});

describe('the dates a book was finished', () => {
  it('reads them from the .orbis sorted, once each, and leaves out the wrong shape', () => {
    const held = historyOrbisOf({ finished: ['2026-12-13', '2026-03-02', '2026-12-13', 'later', 7] });
    expect(held.finished).toEqual(['2026-03-02', '2026-12-13']);
    expect(historyOrbisOf({ finished: [] }).finished).toBeUndefined();
    expect(sameHistoryOrbis(held, { finished: ['2026-03-02'] })).toBe(false);
  });

  it('adds a date once, and reaches a finish-by goal not yet reached', () => {
    expect(finishedPatch({}, '2026-12-16')).toEqual({ finished: ['2026-12-16'] });
    expect(finishedPatch({ finished: ['2026-12-16'] }, '2026-12-16')).toBeNull();
    expect(finishedPatch({ finished: ['2026-12-20'] }, '2026-12-16')?.finished).toEqual(['2026-12-16', '2026-12-20']);
    expect(finishedPatch({ finishBy: '2027-01-31' }, '2026-12-16')).toMatchObject({ finishReached: '2026-12-16' });
    const reached = finishedPatch({ finishBy: '2027-01-31', finishReached: '2026-12-10' }, '2026-12-16');
    expect(reached).not.toHaveProperty('finishReached');
  });

  it('leaves a finish-by goal set after the date alone', () => {
    const goal = { finishBy: '2027-01-31', finishSet: '2026-12-10' };
    expect(finishedPatch(goal, '2026-06-01')).toEqual({ finished: ['2026-06-01'] });
    expect(finishedPatch(goal, '2026-12-10')).toMatchObject({ finishReached: '2026-12-10' });
  });

  it('takes a date out, and the field with the last one', () => {
    expect(unfinishedPatch({ finished: ['2026-03-02', '2026-12-16'] }, '2026-12-16')).toEqual({
      finished: ['2026-03-02'],
    });
    expect(unfinishedPatch({ finished: ['2026-12-16'] }, '2026-12-16')).toEqual({ finished: undefined });
    expect(unfinishedPatch({}, '2026-12-16')).toBeNull();
  });
});

describe('finished books in the rollup', () => {
  it('keeps a book finished with no time on this device, and drops it with no date left', () => {
    const empty = emptyRollup('dev1', 'Phone');
    const kept = withBook(empty, 'Books/a.epub', 'A', null, { mtime: 1, finished: ['2026-12-16'] });
    expect(kept.books['Books/a.epub']).toMatchObject({ readSec: 0, lastRead: '', orbis: { finished: ['2026-12-16'] } });
    expect(kept.days).toEqual({});
    expect(withBook(kept, 'Books/a.epub', 'A', emptyHistoryFile('dev1', 'Phone'), { mtime: 2 }).books).toEqual({});
  });

  it('reads the copy back, and the newest copy across devices wins', () => {
    const phone = parseRollup({
      deviceId: 'phone',
      books: { 'a.epub': { title: 'A', lastRead: '', orbis: { mtime: 5, finished: ['2026-12-16', 'nope'] } } },
    });
    const desk = parseRollup({
      deviceId: 'desk',
      books: { 'a.epub': { title: 'A', lastRead: '2026-12-15', readSec: 60, orbis: { mtime: 2 } } },
    });
    expect(phone?.books['a.epub']?.orbis?.finished).toEqual(['2026-12-16']);
    if (!phone || !desk) throw new Error('not read');
    expect(booksAcross([desk, phone])[0]?.finished).toEqual(['2026-12-16']);
    expect(booksAcross([phone, desk])[0]?.finished).toEqual(['2026-12-16']);
  });
});

describe('books finished in a period', () => {
  const books = [
    book('a.epub', ['2026-03-02', '2026-12-14']),
    book('b.epub', ['2026-12-16']),
    book('c.epub', ['2025-12-31']),
  ];

  it('counts each date, so a book finished twice in a year counts twice', () => {
    const days = withFinished(new Map<string, DaySum>([['2026-12-16', { readSec: 600, listenSec: 0 }]]), [
      ...books,
      book('d.epub', ['2026-12-16']),
    ]);
    expect(days.get('2026-12-16')).toEqual({ readSec: 600, listenSec: 0, books: 2 });
    expect(periodTotal(days, 'books.week', '2026-12-16', MONDAY)).toBe(3);
    expect(periodTotal(days, 'books.year', '2026-12-16', MONDAY)).toBe(4);
    expect(
      periodTotal(
        withFinished(new Map(), [book('a.epub', ['2026-03-02', '2026-12-14'])]),
        'books.year',
        '2026-12-16',
        MONDAY
      )
    ).toBe(2);
  });

  it('meets a books goal, says so once, and keeps a streak of weeks', () => {
    const goals = withGoal(settleGoals([]), '2026-12-01', 'books.week', 1);
    const read = new Map<string, DaySum>([
      ['2026-12-08', { readSec: 600, listenSec: 0 }],
      ['2026-12-15', { readSec: 600, listenSec: 0 }],
    ]);
    const days = withFinished(read, [book('a.epub', ['2026-12-09']), book('b.epub', ['2026-12-16'])]);
    expect(goalNoticeDue(days, goals, 'books.week', '2026-12-16', MONDAY, null)).toBe(true);
    expect(goalNoticeDue(days, goals, 'books.week', '2026-12-16', MONDAY, '2026-12-14')).toBe(false);
    expect(goalStreak(days, goals, new Set(), 'books.week', '2026-12-16', MONDAY)).toEqual({ current: 2, longest: 2 });
  });

  it('lists the books finished in a year, the latest first', () => {
    expect(finishedInYear(books, '2026').map((b) => [b.path, b.date])).toEqual([
      ['b.epub', '2026-12-16'],
      ['a.epub', '2026-12-14'],
      ['a.epub', '2026-03-02'],
    ]);
  });
});
