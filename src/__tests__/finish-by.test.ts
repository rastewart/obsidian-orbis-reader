import { describe, expect, it } from 'vitest';
import {
  daysBetween,
  finishGoalPatch,
  finishRows,
  finishState,
  historyOrbisOf,
  onTrack,
  recentMinPerDay,
  sameHistoryOrbis,
} from '../finish-by';
import {
  formatLocLabel,
  LOC_MODE_MAP,
  type LocLabelState,
  spokenLocLabel,
  widestLocLabels,
} from '../reader/stats-math';
import {
  booksAcross,
  emptyHistoryFile,
  emptyRollup,
  type HistorySession,
  parseRollup,
  sessionKey,
  withBook,
  withSessions,
} from '../reading-history';

describe('finish-by fields in the .orbis file', () => {
  it('reads the goal and the removed sessions, and leaves out what is the wrong shape', () => {
    const goal = historyOrbisOf({
      finishBy: '2027-01-31',
      finishAt: { href: 'Text/ch10.xhtml', label: 'Chapter 10' },
      finishReached: 'soon',
      historyRemoved: ['dev1@100', 'dev1@100', 42, 'nonsense'],
    });
    expect(goal).toEqual({
      finishBy: '2027-01-31',
      finishAt: { href: 'Text/ch10.xhtml', label: 'Chapter 10' },
      historyRemoved: ['dev1@100'],
    });
    expect(historyOrbisOf({ finishBy: '31/01/2027', finishAt: { label: 'no href' } })).toEqual({});
  });

  it('starts a goal again when it is set, and takes every field out when cleared', () => {
    expect(finishGoalPatch('2027-01-31', null)).toEqual({
      finishBy: '2027-01-31',
      finishAt: undefined,
      finishReached: undefined,
    });
    const at = { href: 'a.xhtml', label: 'A' };
    expect(finishGoalPatch('2027-01-31', at).finishAt).toEqual(at);
    expect(finishGoalPatch(null, at)).toEqual({ finishBy: undefined, finishAt: undefined, finishReached: undefined });
  });

  it('compares the removed sessions in any order', () => {
    expect(sameHistoryOrbis({ historyRemoved: ['a@1', 'b@2'] }, { historyRemoved: ['b@2', 'a@1'] })).toBe(true);
    expect(sameHistoryOrbis({ finishBy: '2027-01-31' }, {})).toBe(false);
  });
});

describe('finish-by minutes a day', () => {
  const goal = { finishBy: '2026-12-20' };

  it('counts today and the finish-by day', () => {
    expect(daysBetween('2026-12-16', '2026-12-20')).toBe(4);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    // 10,000 words at 200 a minute is 50 minutes, over 5 days.
    expect(finishState({ goal, today: '2026-12-16', wordsLeft: 10_000, wpm: 200 })).toMatchObject({
      kind: 'pace',
      minPerDay: 10,
      daysLeft: 5,
    });
  });

  it('rounds up, so following it finishes on time', () => {
    expect(finishState({ goal, today: '2026-12-20', wordsLeft: 2_010, wpm: 200 })).toMatchObject({ minPerDay: 11 });
    expect(finishState({ goal, today: '2026-12-20', wordsLeft: 50, wpm: 200 })).toMatchObject({ minPerDay: 1 });
  });

  it('shows nothing to read a day before the pace is known', () => {
    expect(finishState({ goal, today: '2026-12-16', wordsLeft: 10_000, wpm: 0 })).toEqual({
      kind: 'gathering',
      finishBy: '2026-12-20',
      wordsLeft: 10_000,
    });
  });

  it('says when the date has passed, and when the end point was reached', () => {
    expect(finishState({ goal, today: '2026-12-21', wordsLeft: 3_000, wpm: 200 })?.kind).toBe('past');
    const reached = { ...goal, finishReached: '2026-12-18' };
    expect(finishState({ goal: reached, today: '2026-12-21', wordsLeft: 0, wpm: 0 })).toEqual({
      kind: 'reached',
      finishBy: '2026-12-20',
      on: '2026-12-18',
    });
    expect(finishState({ goal: {}, today: '2026-12-16', wordsLeft: 0, wpm: 0 })).toBeNull();
  });

  it('is on track when the last 7 days average at least what it needs', () => {
    const secs: Record<string, number> = { '2026-12-16': 20 * 60, '2026-12-14': 50 * 60 };
    // 70 minutes over 7 days, days without reading included.
    expect(recentMinPerDay((d) => secs[d] ?? 0, '2026-12-16')).toBe(10);
    const state = (recentMin: number) =>
      finishState({ goal, today: '2026-12-16', wordsLeft: 10_000, wpm: 200, recentMin });
    expect(onTrack(state(10))).toBe(true);
    expect(onTrack(state(9.9))).toBe(false);
    expect(onTrack(finishState({ goal, today: '2026-12-16', wordsLeft: 10_000, wpm: 0, recentMin: 30 }))).toBeNull();
  });
});

describe('the Finish by mode', () => {
  const FINISH = LOC_MODE_MAP.indexOf('finish');
  const base: LocLabelState = {
    fraction: null,
    location: null,
    chapterProgress: null,
    wpm: 0,
    wordsRemainingBook: 0,
    wordsRemainingChapter: 0,
  };
  const pace = { kind: 'pace', finishBy: '', wordsLeft: 1, minPerDay: 18, daysLeft: 3, recentMin: null } as const;

  it('shows the minutes a day to the date, and each other state', () => {
    const label = (state: NonNullable<LocLabelState['finish']>['state']) =>
      formatLocLabel(FINISH, { ...base, finish: { state, date: 'Jan 31' } });
    expect(label(pace)).toBe('🏁 18 min a day to Jan 31');
    expect(label({ kind: 'gathering', finishBy: '', wordsLeft: 1 })).toBe('🏁 Jan 31 · Gathering data…');
    expect(label({ kind: 'reached', finishBy: '', on: '' })).toBe('🏁 Jan 31 ✓');
    expect(label({ kind: 'past', finishBy: '', wordsLeft: 1 })).toBe('🏁 Jan 31 passed');
    expect(formatLocLabel(FINISH, base)).toBe('—');
  });

  it('spells it out for a screen reader', () => {
    expect(spokenLocLabel(FINISH, { ...base, finish: { state: pace, date: 'Jan 31' } })).toBe(
      '18 minutes a day to finish by Jan 31'
    );
  });

  it('keeps room on the toolbar for its longer forms, only while the book has a date', () => {
    const book = { locTotal: 100, pageTotal: null, longestPageLabel: null, pageDisplay: 'locations' as const };
    const labels = widestLocLabels(['book-percent', 'finish'], { ...book, finishDate: 'Jan 31' });
    expect(labels).toContain('🏁 999 min a day to Jan 31');
    expect(labels).toContain('🏁 Jan 31 · Gathering data…');
    expect(widestLocLabels(['book-percent', 'finish'], book).some((l) => l.startsWith('🏁'))).toBe(false);
  });
});

describe('the rollup copy of a book’s goal', () => {
  const session = (start: number, readSec: number): HistorySession => ({
    start,
    end: start + readSec * 1000,
    lastInput: start,
    cutoffSec: 120,
    readSec,
    listenSec: 0,
    words: 0,
    locs: [],
    chapters: [],
  });
  const file = withSessions(emptyHistoryFile('dev1', 'Phone'), [
    { date: '2026-12-15', session: session(1, 600) },
    { date: '2026-12-16', session: session(2, 300) },
  ]);

  it('keeps the goal, leaves out the removed sessions and survives a read back', () => {
    const orbis = { mtime: 5, finishBy: '2027-01-31', removed: [sessionKey('dev1', 2)] };
    const r = withBook(emptyRollup('dev1', 'Phone'), 'a.epub', 'A', file, orbis);
    expect(r.books['a.epub']?.readSec).toBe(600);
    expect(r.days['2026-12-16']).toBeUndefined();
    expect(parseRollup(JSON.parse(JSON.stringify(r)))?.books['a.epub']?.orbis).toEqual(orbis);
  });

  it('gives each book the goal from the newest copy across devices', () => {
    const older = withBook(emptyRollup('dev1', 'Phone'), 'a.epub', 'A', file, { mtime: 5, finishBy: '2027-01-31' });
    const newer = withBook(emptyRollup('dev2', 'Mac'), 'a.epub', 'A', file, {
      mtime: 9,
      finishBy: '2027-02-28',
      finishReached: '2027-02-01',
    });
    const [book] = booksAcross([newer, older]);
    expect(book).toMatchObject({ finishBy: '2027-02-28', finishReached: '2027-02-01', readSec: 1800 });
  });
});

describe('where a goal stands, in the reading data', () => {
  const samples = { n: 3, min: 8 };
  const rows = (state: Parameters<typeof finishRows>[0], left: number | null = 12_000) =>
    finishRows(state, left, samples, (d) => `on ${d}`).map((r) => [r.label, r.value, r.note ?? '']);

  it('says gathering data with the samples so far, and the words left', () => {
    expect(rows({ kind: 'gathering', finishBy: '', wordsLeft: 12_000 })).toEqual([
      ['Where it stands', 'Gathering data…', '3 / 8'],
      ['Words left', '12k', ''],
    ]);
  });

  it('says on track or behind against the last 7 days', () => {
    const pace = { kind: 'pace', finishBy: '', wordsLeft: 1, minPerDay: 18, daysLeft: 3 } as const;
    expect(rows({ ...pace, recentMin: 22.4 }, null)).toEqual([
      ['Where it stands', '18 min a day', ''],
      ['On track', '22 min a day over the last 7 days', ''],
    ]);
    expect(rows({ ...pace, recentMin: 5 }, null)[1]?.[0]).toBe('Behind');
  });

  it('says when it was reached, with no words left', () => {
    expect(rows({ kind: 'reached', finishBy: '', on: '2026-12-18' })).toEqual([
      ['Where it stands', 'Reached on on 2026-12-18', ''],
    ]);
  });
});
