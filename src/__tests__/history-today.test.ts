import { describe, expect, it } from 'vitest';
import { formatDuration } from '../history-format';
import { HistoryRecorder } from '../history-recorder';
import {
  cycleLocMode,
  formatLocLabel,
  LOC_MODE_MAP,
  type LocLabelState,
  spokenLocLabel,
  widestLocLabels,
} from '../reader/stats-math';
import { booksAcross, daysAcross, emptyRollup, type Rollup, shiftDate } from '../reading-history';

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

  it('shows the minutes today alone with no goal, and spells them out', () => {
    expect(label({ today: { sec: 12 * 60 + 59, goalMin: 0 } })).toBe('⏱ 12 min today');
    expect(label({ today: { sec: 0, goalMin: 0 } })).toBe('⏱ 0 min today');
    const spoken = (sec: number) =>
      spokenLocLabel(TODAY, {
        fraction: null,
        location: null,
        chapterProgress: null,
        wpm: 0,
        wordsRemainingBook: 0,
        wordsRemainingChapter: 0,
        today: { sec, goalMin: 0 },
      });
    expect(spoken(12 * 60)).toBe('12 minutes read today');
    expect(spoken(90)).toBe('1 minute read today');
  });

  it('shows the week with only a weekly goal, in hours and minutes', () => {
    expect(label({ today: { sec: 100 * 60, goalMin: 180, period: 'week' } })).toBe('⏱ 1 h 40 of 3 h this week');
    expect(label({ today: { sec: 40 * 60, goalMin: 90, period: 'week' } })).toBe('⏱ 40 min of 1 h 30 this week');
    expect(label({ today: { sec: 200 * 60, goalMin: 180, period: 'week' } })).toBe('⏱ 3 h 20 of 3 h this week ✓');
  });

  it('shows the month with only a monthly goal, in hours and minutes', () => {
    expect(label({ today: { sec: 380 * 60, goalMin: 1200, period: 'month' } })).toBe('⏱ 6 h 20 of 20 h this month');
    expect(label({ today: { sec: 45 * 60, goalMin: 120, period: 'month' } })).toBe('⏱ 45 min of 2 h this month');
    expect(label({ today: { sec: 1260 * 60, goalMin: 1200, period: 'month' } })).toBe('⏱ 21 h of 20 h this month ✓');
    const month = { fraction: null, location: null, chapterProgress: null, wpm: 0, wordsRemainingBook: 0 };
    const said = spokenLocLabel(TODAY, {
      ...month,
      wordsRemainingChapter: 0,
      today: { sec: 380 * 60, goalMin: 1200, period: 'month' },
    });
    expect(said).toBe('6 h 20 of 20 h read this month');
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
    // The week form only while it is the one shown.
    expect(widestLocLabels(['today'], { ...book, todayPeriod: 'week' })).toContain('⏱ 99 h 59 of 99 h this week ✓');
    expect(widestLocLabels(['today'], book).some((l) => l.includes('this week'))).toBe(false);
    // The month form likewise, with room for hours in three figures.
    expect(widestLocLabels(['today'], { ...book, todayPeriod: 'month' })).toContain('⏱ 999 h 59 of 99 h this month ✓');
    expect(widestLocLabels(['today'], book).some((l) => l.includes('this month'))).toBe(false);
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
