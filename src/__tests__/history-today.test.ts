import { describe, expect, it } from 'vitest';
import { formatDuration } from '../history-panel';
import { HistoryRecorder } from '../history-recorder';
import {
  cycleLocMode,
  formatLocLabel,
  LOC_MODE_MAP,
  type LocLabelState,
  spokenLocLabel,
  widestLocLabels,
} from '../reader/stats-math';
import {
  booksAcross,
  dailyNoticeDue,
  dailyStreak,
  dayMet,
  daysAcross,
  emptyRollup,
  type GoalEntry,
  type Rollup,
  settleGoals,
  shiftDate,
  withGoal,
} from '../reading-history';

const SEC = 1000;
const at = (h: number, m = 0, s = 0, day = 13) => new Date(2026, 11, day, h, m, s).getTime();

/** A rollup with whole days and books, as a device would have built it. */
function rollup(deviceId: string, days: Record<string, [number, number]>, books: Rollup['books'] = {}): Rollup {
  const r = emptyRollup(deviceId, deviceId);
  for (const [date, [readSec, listenSec]] of Object.entries(days)) {
    r.days[date] = { readSec, listenSec, words: 0, chapters: 0, books: {} };
  }
  r.books = books;
  return r;
}

/** Seconds a day, for the streak. */
const secs = (entries: Record<string, number>) => new Map(Object.entries(entries));

/** Goals with a daily goal from a date. */
const goalFrom = (from: string, minutes: number, goals: GoalEntry[] = []) =>
  withGoal(settleGoals(goals), from, 'minutes.day', minutes);

describe('reading history dates', () => {
  it('moves a date by days across a month and a year', () => {
    expect(shiftDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(shiftDate('2026-12-13', 0)).toBe('2026-12-13');
  });

  it('moves a date across a clock change without skipping a day', () => {
    // US daylight saving starts on 8 March 2026 and ends on 1 November.
    expect(shiftDate('2026-03-07', 1)).toBe('2026-03-08');
    expect(shiftDate('2026-03-08', 1)).toBe('2026-03-09');
    expect(shiftDate('2026-11-02', -1)).toBe('2026-11-01');
  });
});

describe('reading history totals across devices', () => {
  it('adds every device up by date', () => {
    const days = daysAcross([
      rollup('mac', { '2026-12-13': [600, 0], '2026-12-12': [300, 60] }),
      rollup('phone', { '2026-12-13': [120, 240] }),
    ]);
    expect(days.get('2026-12-13')).toEqual({ readSec: 720, listenSec: 240 });
    expect(days.get('2026-12-12')).toEqual({ readSec: 300, listenSec: 60 });
  });

  it('merges a book read on two devices, the most recent first', () => {
    const book = (title: string, readSec: number, lastRead: string) => ({
      title,
      readSec,
      listenSec: 0,
      words: 0,
      lastRead,
    });
    const books = booksAcross([
      rollup('mac', {}, { 'a.epub': book('Old title', 600, '2026-12-10'), 'b.epub': book('B', 60, '2026-12-11') }),
      rollup('phone', {}, { 'a.epub': book('New title', 300, '2026-12-13') }),
    ]);
    expect(books.map((b) => b.path)).toEqual(['a.epub', 'b.epub']);
    expect(books[0]).toMatchObject({ title: 'New title', readSec: 900, lastRead: '2026-12-13' });
  });
});

describe('reading history daily goal and streak', () => {
  it('meets a day by its goal, or by a minute read with no goal', () => {
    const goals = goalFrom('2026-12-10', 30);
    expect(dayMet(29 * 60, goals, '2026-12-13')).toBe(false);
    expect(dayMet(30 * 60, goals, '2026-12-13')).toBe(true);
    expect(dayMet(59, goals, '2026-12-01')).toBe(false); // before the goal: a day read needs a minute
    expect(dayMet(60, goals, '2026-12-01')).toBe(true);
  });

  it('counts the days in a row to today, and today not yet met does not break it', () => {
    const goals = goalFrom('2026-12-01', 10);
    const days = secs({ '2026-12-10': 600, '2026-12-11': 900, '2026-12-12': 700, '2026-12-13': 120 });
    expect(dailyStreak(days, goals, '2026-12-13')).toEqual({ current: 3, longest: 3 });
    days.set('2026-12-13', 600);
    expect(dailyStreak(days, goals, '2026-12-13')).toEqual({ current: 4, longest: 4 });
  });

  it('breaks the streak at a day missed and keeps the longest', () => {
    const goals = goalFrom('2026-12-01', 10);
    const days = secs({
      '2026-12-01': 600,
      '2026-12-02': 600,
      '2026-12-03': 600,
      '2026-12-04': 100, // missed
      '2026-12-12': 600,
      '2026-12-13': 600,
    });
    expect(dailyStreak(days, goals, '2026-12-13')).toEqual({ current: 2, longest: 3 });
    expect(dailyStreak(days, goals, '2026-12-15')).toEqual({ current: 0, longest: 3 });
  });

  it('judges a day by the goal it had, so a goal raised today leaves yesterday met', () => {
    const goals = withGoal(goalFrom('2026-12-01', 10), '2026-12-13', 'minutes.day', 60);
    const days = secs({ '2026-12-12': 600, '2026-12-13': 1200 });
    expect(dailyStreak(days, goals, '2026-12-13')).toEqual({ current: 1, longest: 1 });
  });

  it('counts days read in a row with no goal', () => {
    const days = secs({ '2026-12-11': 60, '2026-12-12': 3000, '2026-12-13': 30 });
    expect(dailyStreak(days, [], '2026-12-13')).toEqual({ current: 2, longest: 2 });
  });

  it('has a notice due once a day, when the goal is met', () => {
    expect(dailyNoticeDue(29 * 60, 30, null, '2026-12-13')).toBe(false);
    expect(dailyNoticeDue(30 * 60, 30, null, '2026-12-13')).toBe(true);
    expect(dailyNoticeDue(30 * 60, 30, '2026-12-13', '2026-12-13')).toBe(false);
    expect(dailyNoticeDue(30 * 60, 30, '2026-12-12', '2026-12-13')).toBe(true);
    expect(dailyNoticeDue(99 * 60, 0, null, '2026-12-13')).toBe(false); // no goal, no notice
  });
});

describe('reading history time not yet written', () => {
  it('keeps the time counted since the last write, by date, and hands it over with the writes', () => {
    const r = new HistoryRecorder(120);
    r.start(at(10), true, false);
    r.tick(at(10, 0, 15), false);
    r.input(at(10, 0, 20));
    r.tick(at(10, 0, 30), false);
    expect(r.unwrittenSec('2026-12-13')).toBe(30);
    const handed = new Map<string, number>();
    r.takeWrites(handed);
    expect(handed.get('2026-12-13')).toBe(30);
    expect(r.unwrittenSec('2026-12-13')).toBe(0);
  });

  it('splits it at midnight', () => {
    const r = new HistoryRecorder(120);
    r.start(at(23, 59, 50), true, false);
    r.tick(at(23, 59, 50) + 20 * SEC, false);
    expect(r.unwrittenSec('2026-12-13')).toBe(10);
    expect(r.unwrittenSec('2026-12-14')).toBe(10);
  });
});

describe('the Today mode', () => {
  const TODAY = LOC_MODE_MAP.indexOf('today');
  const label = (partial: Partial<LocLabelState>): string =>
    formatLocLabel(TODAY, {
      fraction: null,
      location: null,
      chapterProgress: null,
      wpm: 0,
      wordsRemainingBook: 0,
      wordsRemainingChapter: 0,
      ...partial,
    });

  it('shows the minutes of the goal, with ✓ once met', () => {
    expect(label({ today: { sec: 12 * 60 + 59, goalMin: 30 } })).toBe('⏱ 12 of 30 min today');
    expect(label({ today: { sec: 34 * 60, goalMin: 30 } })).toBe('⏱ 34 of 30 min today ✓');
    expect(label({ today: null })).toBe('—');
  });

  it('adds the chapter end within 15 minutes of the goal, with the pace known', () => {
    const near = { sec: 22 * 60, goalMin: 30 };
    expect(label({ today: near, wpm: 200, wordsRemainingChapter: 1200 })).toBe('⏱ 22 of 30 min · 📑 ~6m');
    expect(label({ today: near, wpm: 0, wordsRemainingChapter: 1200 })).toBe('⏱ 22 of 30 min today');
    expect(label({ today: { sec: 10 * 60, goalMin: 30 }, wpm: 200, wordsRemainingChapter: 1200 })).toBe(
      '⏱ 10 of 30 min today'
    );
    // A chapter an hour or more away is no near place to stop.
    expect(label({ today: near, wpm: 200, wordsRemainingChapter: 12_000 })).toBe('⏱ 22 of 30 min today');
  });

  it('spells it out for a screen reader', () => {
    const s: LocLabelState = {
      fraction: null,
      location: null,
      chapterProgress: null,
      wpm: 0,
      wordsRemainingBook: 0,
      wordsRemainingChapter: 0,
      today: { sec: 34 * 60, goalMin: 30 },
    };
    expect(spokenLocLabel(TODAY, s)).toBe('34 of 30 minutes read today, goal met');
  });

  it('comes after the other modes in the cycle, before blank', () => {
    const ids = ['book-percent', 'today'] as const;
    expect(LOC_MODE_MAP[cycleLocMode(0, ids)]).toBe('today');
    expect(LOC_MODE_MAP[cycleLocMode(TODAY, ids)]).toBe('blank');
  });

  it('keeps room on the toolbar for both its forms', () => {
    const book = { locTotal: 100, pageTotal: null, longestPageLabel: null, pageDisplay: 'locations' as const };
    const labels = widestLocLabels(['book-percent', 'today'], book);
    expect(labels).toContain('⏱ 999 of 999 min today ✓');
    expect(labels.some((l) => l.includes('📑 ~59m'))).toBe(true);
    expect(widestLocLabels(['book-percent'], book).some((l) => l.startsWith('⏱'))).toBe(false);
  });
});

describe('reading history panel', () => {
  it('formats a time in minutes and hours', () => {
    expect(formatDuration(59)).toBe('0 min');
    expect(formatDuration(12 * 60)).toBe('12 min');
    expect(formatDuration(65 * 60)).toBe('1 h 5 min');
    expect(formatDuration(120 * 60)).toBe('2 h');
  });
});
