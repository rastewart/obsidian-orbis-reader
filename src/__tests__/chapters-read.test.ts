import { describe, expect, it } from 'vitest';
import { addLocs, type ChapterSpan, chapterDone, chapterLog, chapterSpans } from '../chapters-read';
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

  it('counts once 80% of its words were counted in the last 7 days', () => {
    const log = chapterLog([], [], '2026-12-11');
    addLocs(log, today, range(3, 10));
    expect(chapterDone(span, log, today, words)).toBe(true);
    const short = chapterLog([], [], '2026-12-11');
    addLocs(short, today, range(4, 10));
    expect(chapterDone(span, short, today, words)).toBe(false);
  });

  it('counts a chapter read over two days, and on two devices, on the day its end is read', () => {
    const phone = fileWith('phone', { '2026-12-16': [session(1, { locs: range(1, 6) })] });
    const log = chapterLog([phone], [], '2026-12-11');
    addLocs(log, today, range(7, 10));
    expect(chapterDone(span, log, today, words)).toBe(true);
  });

  it('counts nothing for a jump to its last page, or reading from more than 7 days ago', () => {
    const old = fileWith('phone', { '2026-12-10': [session(1, { locs: range(1, 9) })] });
    const log = chapterLog([old], [], '2026-12-11');
    addLocs(log, today, [10]);
    expect(chapterDone(span, log, today, words)).toBe(false);
  });

  it('does not count again for 7 days, and leaves out removed sessions', () => {
    const counted = fileWith('phone', { '2026-12-11': [session(5, { locs: range(1, 10), chapters: ['ch1.xhtml'] })] });
    const log = chapterLog([counted], [], '2026-12-11');
    addLocs(log, today, range(1, 10));
    expect(chapterDone(span, log, today, words)).toBe(false);
    expect(chapterDone(span, log, '2026-12-18', words)).toBe(true);
    const removed = chapterLog([counted], ['phone@5'], '2026-12-11');
    expect(removed.counted.size).toBe(0);
    addLocs(removed, today, range(1, 10));
    expect(chapterDone(span, removed, today, words)).toBe(true);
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
