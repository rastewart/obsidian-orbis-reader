import { describe, expect, it } from 'vitest';
import {
  addLocs,
  type ChapterSpan,
  chapterDone,
  chapterLog,
  chapterLogSince,
  chapterSpans,
  countedLately,
  emptyChapterLog,
  mergeLog,
} from '../chapters-read';
import { goalNoticeDue, goalStreak, periodTotal } from '../history-periods';
import { HistoryRecorder } from '../history-recorder';
import {
  daysAcross,
  emptyHistoryFile,
  emptyRollup,
  type HistoryFile,
  type HistorySession,
  settleGoals,
  withBook,
  withGoal,
  withSessions,
} from '../reading-history';

const MONDAY = 1;
/** Every location has 100 words. */
const words = () => 100;

const session = (start: number, over: Partial<HistorySession> = {}): HistorySession => ({
  start,
  end: start + 60_000,
  lastInput: start,
  cutoffSec: 120,
  readSec: 60,
  listenSec: 0,
  words: 0,
  locs: [],
  chapters: [],
  ...over,
});

const fileWith = (deviceId: string, days: Record<string, HistorySession[]>): HistoryFile =>
  withSessions(
    emptyHistoryFile(deviceId, deviceId),
    Object.entries(days).flatMap(([date, list]) => list.map((s) => ({ date, session: s })))
  );

const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);

describe('which contents entries are chapters', () => {
  const starts: Record<string, number> = {
    'front.xhtml': 1,
    'part1.xhtml': 2,
    'ch1.xhtml': 2,
    'ch2.xhtml': 12,
    'ch3.xhtml#mid': 20,
    'same.xhtml': 30,
    'ch4.xhtml': 30,
  };
  const start = (href: string) => starts[href] ?? null;

  it('takes the entries with none under them, of 500 words or more, each to where the next starts', () => {
    const toc = [
      { href: 'front.xhtml' },
      {
        href: 'part1.xhtml',
        subitems: [{ href: 'ch1.xhtml' }, { href: 'ch2.xhtml' }, { href: 'lost.xhtml' }, { href: 'ch3.xhtml#mid' }],
      },
      { href: 'same.xhtml' },
      { href: 'ch4.xhtml' },
      { href: 'ch1.xhtml' },
    ];
    const spans = chapterSpans(toc, start, 40, words);
    expect(spans).toEqual([
      { href: 'ch1.xhtml', first: 2, last: 11, words: 1000, next: 'ch2.xhtml' },
      { href: 'ch2.xhtml', first: 12, last: 19, words: 800, next: 'ch3.xhtml#mid' },
      { href: 'ch3.xhtml#mid', first: 20, last: 29, words: 1000, next: 'same.xhtml' },
      { href: 'ch4.xhtml', first: 30, last: 40, words: 1100, next: null },
    ]);
  });

  it('has none without contents or before the location index is up', () => {
    expect(chapterSpans([], start, 40, words)).toEqual([]);
    expect(chapterSpans([{ href: 'ch1.xhtml' }], start, 0, words)).toEqual([]);
  });
});

describe('when a chapter counts', () => {
  const span: ChapterSpan = { href: 'ch1.xhtml', first: 1, last: 10, words: 1000, next: 'ch2.xhtml' };
  const today = '2026-12-17';

  const ch1 = 'ch1.xhtml';
  /** A log with locations counted on dates, and the chapter's end reached on one. */
  const logOf = (read: Record<string, number[]>, ended?: string) => {
    const log = emptyChapterLog();
    for (const [date, locs] of Object.entries(read)) addLocs(log, date, locs);
    if (ended) log.ended.set(ch1, ended);
    return log;
  };

  it('counts once 80% of its words were counted and its end was reached', () => {
    expect(chapterDone(span, logOf({ [today]: range(3, 10) }, today), today, words)).toBe(true);
    expect(chapterDone(span, logOf({ [today]: range(4, 10) }, today), today, words)).toBe(false);
    expect(chapterDone(span, logOf({ [today]: range(1, 9) }), today, words)).toBe(false);
  });

  it('counts a chapter read over two days, and on two devices, in either order', () => {
    const start = { '2026-12-16': [session(1, { locs: range(1, 6) })] };
    const log = chapterLog([fileWith('phone', start)], [], '2026-11-18');
    mergeLog(log, logOf({ [today]: range(7, 10) }, today));
    expect(chapterDone(span, log, today, words)).toBe(true);
    // The end first, on the phone, and then the rest here.
    const end = { '2026-12-16': [session(1, { locs: range(7, 10), ends: [ch1] })] };
    const other = chapterLog([fileWith('phone', end)], [], '2026-11-18');
    expect(chapterDone(span, other, today, words)).toBe(false);
    addLocs(other, today, range(1, 6));
    expect(chapterDone(span, other, today, words)).toBe(true);
  });

  it('counts nothing for a jump to its last page, and looks back 30 days', () => {
    expect(chapterDone(span, logOf({ [today]: [10] }, today), today, words)).toBe(false);
    expect(chapterDone(span, logOf({ '2026-11-18': range(1, 9), [today]: [10] }, today), today, words)).toBe(true);
    expect(chapterDone(span, logOf({ '2026-11-17': range(1, 9), [today]: [10] }, today), today, words)).toBe(false);
    expect(chapterLogSince(today)).toBe('2026-11-18');
  });

  it('does not count again for 7 days, and then only for reading done after it counted', () => {
    const counted = { '2026-12-11': [session(5, { locs: range(1, 10), chapters: [ch1], ends: [ch1] })] };
    const log = () => chapterLog([fileWith('phone', counted)], [], '2026-11-18');
    const again = log();
    mergeLog(again, logOf({ [today]: range(1, 10) }, today));
    expect(countedLately(again, ch1, today)).toBe(true);
    expect(chapterDone(span, again, today, words)).toBe(false);
    // The 7 days are over. Opening the book isn't reading it again, and nor was reading it within them.
    expect(countedLately(log(), ch1, '2026-12-18')).toBe(false);
    expect(chapterDone(span, log(), '2026-12-18', words)).toBe(false);
    expect(chapterDone(span, again, '2026-12-18', words)).toBe(false);
    mergeLog(again, logOf({ '2026-12-18': [10] }, '2026-12-18'));
    expect(chapterDone(span, again, '2026-12-18', words)).toBe(true);
  });

  it('leaves out removed sessions, and a chapter marked as read counts until its mark is removed', () => {
    const read = { '2026-12-16': [session(5, { locs: range(1, 10), chapters: [ch1], ends: [ch1] })] };
    const removed = chapterLog([fileWith('phone', read)], ['phone@5'], '2026-11-18');
    expect([removed.counted.size, removed.ended.size, removed.locs.size]).toEqual([0, 0, 0]);
    const marked = fileWith('phone', { '2026-12-16': [session(7, { chapters: [ch1], marked: true })] });
    const log = chapterLog([marked], [], '2026-11-18');
    expect(log.marks.get(ch1)).toEqual({ date: '2026-12-16', key: 'phone@7' });
    expect(log.counted.size).toBe(0);
    expect(countedLately(log, ch1, today)).toBe(true);
    expect(countedLately(chapterLog([marked], ['phone@7'], '2026-11-18'), ch1, today)).toBe(false);
    // Marked by hand and then read: it doesn't count twice.
    mergeLog(log, logOf({ [today]: range(1, 10) }, today));
    expect(chapterDone(span, log, today, words)).toBe(false);
  });
});

describe('chapters in the files and the goal', () => {
  it('puts a chapter read in the session, even one with nothing else in it', () => {
    const recorder = new HistoryRecorder(120);
    const t0 = new Date(2026, 11, 17, 9).getTime();
    recorder.start(t0, true, false);
    recorder.chapterRead(t0 + 1000, 'ch1.xhtml');
    const writes = recorder.takeWrites();
    expect(writes).toHaveLength(1);
    expect(writes[0].session.chapters).toEqual(['ch1.xhtml']);
  });

  it('adds chapters up across books and devices, and meets a chapters-a-day goal with its streak', () => {
    const a = fileWith('dev1', {
      '2026-12-16': [session(1, { chapters: ['a1', 'a2'] })],
      '2026-12-17': [session(2, { chapters: ['a3'] })],
    });
    const b = fileWith('dev2', { '2026-12-17': [session(3, { chapters: ['b1'] })] });
    const one = withBook(emptyRollup('dev1', 'Mac'), 'Books/a.epub', 'A', a);
    const two = withBook(emptyRollup('dev2', 'Phone'), 'Books/b.epub', 'B', b);
    const days = daysAcross([one, two]);
    expect(days.get('2026-12-16')?.chapters).toBe(2);
    expect(days.get('2026-12-17')?.chapters).toBe(2);
    const goals = withGoal(settleGoals([]), '2026-12-16', 'chapters.day', 2);
    expect(periodTotal(days, 'chapters.day', '2026-12-17', MONDAY)).toBe(2);
    expect(goalStreak(days, goals, new Set(), 'chapters.day', '2026-12-17', MONDAY)).toEqual({
      current: 2,
      longest: 2,
    });
    expect(goalNoticeDue(days, goals, 'chapters.day', '2026-12-17', MONDAY, null)).toBe(true);
    expect(goalNoticeDue(days, goals, 'chapters.day', '2026-12-17', MONDAY, '2026-12-17')).toBe(false);
  });
});
