import { describe, expect, it } from 'vitest';
import {
  daysBetween,
  finishGoalPatch,
  finishState,
  finishSummary,
  historyOrbisOf,
  onTrack,
  recentDays,
  recentMinPerDay,
  sameHistoryOrbis,
} from '../finish-by';
import { bookDaysFrom, finishFrom } from '../finish-by-book';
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
  keepsEntry,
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
    expect(finishGoalPatch('2027-01-31', null, '2026-12-20')).toEqual({
      finishBy: '2027-01-31',
      finishAt: undefined,
      finishReached: undefined,
      finishSet: '2026-12-20',
    });
    const at = { href: 'a.xhtml', label: 'A' };
    expect(finishGoalPatch('2027-01-31', at, '2026-12-20').finishAt).toEqual(at);
    expect(finishGoalPatch(null, at, '2026-12-20')).toEqual({
      finishBy: undefined,
      finishAt: undefined,
      finishReached: undefined,
      finishSet: undefined,
    });
    expect(historyOrbisOf({ finishBy: '2027-01-31', finishSet: '2026-12-20' }).finishSet).toBe('2026-12-20');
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

  it('averages only the days since the goal was saved, up to 7', () => {
    const secs: Record<string, number> = { '2026-12-16': 8 * 60, '2026-12-14': 50 * 60 };
    const secOn = (d: string) => secs[d] ?? 0;
    // Saved today: today alone, so 8 minutes read today against a goal that needs 4 is on track.
    expect(recentDays('2026-12-16', '2026-12-16')).toBe(1);
    expect(recentMinPerDay(secOn, '2026-12-16', '2026-12-16')).toBe(8);
    // Saved 3 days ago: 58 minutes over 3 days. Saved long ago, or never: the last 7.
    expect(recentMinPerDay(secOn, '2026-12-16', '2026-12-14')).toBeCloseTo(58 / 3);
    expect(recentDays('2026-12-16', '2026-11-01')).toBe(7);
    expect(recentDays('2026-12-16', null)).toBe(7);
  });

  it('names the days the average covers in the reading data', () => {
    const state = (recentDays: number) =>
      finishState({ goal, today: '2026-12-16', wordsLeft: 10_000, wpm: 200, recentMin: 8, recentDays });
    const note = (recentDays: number) => {
      const s = state(recentDays);
      return s ? finishSummary(s, { endLabel: null, wordsLeft: 10_000, samples: { n: 8, min: 8 } }, (d) => d).note : '';
    };
    expect(note(1)).toContain('8 min today');
    expect(note(3)).toContain('8 min a day over the last 3 days');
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
  const pace = {
    kind: 'pace',
    finishBy: '',
    wordsLeft: 1,
    minPerDay: 18,
    daysLeft: 3,
    recentMin: null,
    recentDays: 7,
  } as const;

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

  it('keeps a book with a finish-by date and no time, and drops it once the goal is cleared', () => {
    const set = withBook(emptyRollup('dev1', 'Phone'), 'a.epub', 'A', null, { mtime: 5, finishBy: '2027-01-31' });
    expect(set.books['a.epub']).toMatchObject({ lastRead: '', readSec: 0, orbis: { finishBy: '2027-01-31' } });
    expect(keepsEntry({ mtime: 5 })).toBe(false);
    const cleared = withBook(set, 'a.epub', 'A', null, { mtime: 6 });
    expect(cleared.books).toEqual({});
  });
});

describe('a closed book’s goal', () => {
  const day = (sessions: { start: number; readSec: number; listenSec: number }[]) => ({
    sessions: sessions.map((s) => ({
      ...s,
      end: s.start,
      lastInput: s.start,
      cutoffSec: 120,
      words: 0,
      locs: [],
      chapters: [],
    })),
  });
  const files = [
    { ...emptyHistoryFile('dev1', 'Phone'), days: { '2026-12-15': day([{ start: 1, readSec: 600, listenSec: 60 }]) } },
    { ...emptyHistoryFile('dev2', 'Mac'), days: { '2026-12-15': day([{ start: 2, readSec: 300, listenSec: 0 }]) } },
  ];

  it('adds up every device’s time on a day, less the sessions removed', () => {
    const all = bookDaysFrom(files, new Set());
    expect(all.secOn('2026-12-15')).toBe(960);
    expect(bookDaysFrom(files, new Set([sessionKey('dev2', 2)])).secOn('2026-12-15')).toBe(660);
    expect(all.secOn('2026-12-16')).toBe(0);
    expect(all.firstRead).toBe('2026-12-15');
  });

  it('shows only the date while the words left are not known', () => {
    const src = {
      toc: [],
      wpmSamples: [250, 250, 250, 250, 250],
      locsCache: null,
      latestCfi: null,
      secOn: () => 0,
      firstRead: null,
    };
    const { state, wordsLeft } = finishFrom({ finishBy: '2027-01-31' }, '2026-12-20', src);
    expect(wordsLeft).toBeNull();
    expect(state?.kind).toBe('gathering');
    expect(finishFrom({}, '2026-12-20', src).state).toBeNull();
  });
});

describe('where a goal stands, in the reading data', () => {
  const samples = { n: 3, min: 8 };
  const summary = (
    state: Parameters<typeof finishSummary>[0],
    detail: Partial<Parameters<typeof finishSummary>[1]> = {}
  ) => finishSummary(state, { endLabel: null, wordsLeft: 12_000, samples, ...detail }, (d) => `on ${d}`);

  it('says gathering data with the samples so far, and the words left under it', () => {
    expect(summary({ kind: 'gathering', finishBy: '2027-01-31', wordsLeft: 12_000 })).toEqual({
      value: 'on 2027-01-31 · Gathering data… 3 / 8',
      note: '12k words left',
    });
  });

  it('says the minutes a day with on track or behind, and the last 7 days under it', () => {
    const pace = {
      kind: 'pace',
      finishBy: '2027-01-31',
      wordsLeft: 1,
      minPerDay: 18,
      daysLeft: 3,
      recentDays: 7,
    } as const;
    expect(summary({ ...pace, recentMin: 22.4 }, { wordsLeft: null })).toEqual({
      value: 'on 2027-01-31 · 18 min a day · On track',
      note: '22 min a day over the last 7 days',
    });
    expect(summary({ ...pace, recentMin: 5 }, { wordsLeft: null }).value).toBe('on 2027-01-31 · 18 min a day · Behind');
    expect(summary({ ...pace, recentMin: null }, { wordsLeft: null })).toEqual({
      value: 'on 2027-01-31 · 18 min a day',
      note: '',
    });
  });

  it('names the end point when it is not the end of the book', () => {
    const past = { kind: 'past', finishBy: '2027-01-31', wordsLeft: 500 } as const;
    expect(summary(past, { endLabel: 'Chapter 12', wordsLeft: 500 })).toEqual({
      value: 'on 2027-01-31 · The date has passed',
      note: 'To Chapter 12 · 500 words left',
    });
  });

  it('says when it was reached, with no words left', () => {
    expect(summary({ kind: 'reached', finishBy: '2027-01-31', on: '2026-12-18' })).toEqual({
      value: 'on 2027-01-31 · Reached on on 2026-12-18',
      note: '',
    });
  });
});
