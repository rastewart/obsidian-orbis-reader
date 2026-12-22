import { describe, expect, it } from 'vitest';
import { HistoryRecorder, type PageSeen } from '../history-recorder';
import {
  countedListeningMs,
  countedReadingMs,
  cutoffChoices,
  emptyHistoryFile,
  emptyRollup,
  goalOn,
  type HistorySession,
  locsOn,
  oneGoalOn,
  pageReadMs,
  parseHistoryFile,
  parseRollup,
  sessionKey,
  settleCutoff,
  settleGoals,
  splitAtMidnight,
  withBook,
  withBookRenamed,
  withGoal,
  withOneGoal,
  withoutBook,
  withSessions,
} from '../reading-history';

/** A local time on 13 December 2026. */
const at = (h: number, m = 0, s = 0, day = 13) => new Date(2026, 11, day, h, m, s).getTime();
const SEC = 1000;
const MIN = 60 * SEC;

const session = (over: Partial<HistorySession> = {}): HistorySession => ({
  start: at(9),
  end: at(9, 10),
  lastInput: at(9, 10),
  cutoffSec: 120,
  readSec: 600,
  listenSec: 0,
  words: 2000,
  locs: [1, 2, 3],
  chapters: [],
  ...over,
});

describe('the idle cut-off', () => {
  it('offers 30 seconds to 3 minutes in 15-second steps', () => {
    const choices = cutoffChoices();
    expect(choices[0]).toBe(30);
    expect(choices.at(-1)).toBe(180);
    expect(choices).toHaveLength(11);
  });

  it('reads a stored value in range and on a step, and anything else as 2 minutes', () => {
    expect(settleCutoff(120)).toBe(120);
    expect(settleCutoff('45')).toBe(45);
    expect(settleCutoff(50)).toBe(45);
    expect(settleCutoff(53)).toBe(60);
    expect(settleCutoff(5)).toBe(30);
    expect(settleCutoff(900)).toBe(180);
    expect(settleCutoff('soon')).toBe(120);
    expect(settleCutoff(undefined)).toBe(120);
  });
});

describe('the clock', () => {
  it('adds the time since the last tick while input is within the cut-off', () => {
    expect(countedReadingMs(at(9, 0, 15), at(9, 0, 10), at(9), 2 * MIN)).toBe(15 * SEC);
  });

  it('adds nothing after the cut-off has passed since the last input', () => {
    expect(countedReadingMs(at(9, 5), at(9, 0), at(9, 3), 2 * MIN)).toBe(0);
    expect(countedReadingMs(at(9, 2, 15), at(9, 0), at(9, 2), 2 * MIN)).toBe(0);
  });

  it('caps a long gap from a suspended phone at the cut-off', () => {
    expect(countedReadingMs(at(10), at(9), at(9), 2 * MIN)).toBe(2 * MIN);
  });

  it('counts listening only while playing at both ends, and at most 5 minutes a gap', () => {
    expect(countedListeningMs(at(9, 0, 15), at(9), true, true)).toBe(15 * SEC);
    expect(countedListeningMs(at(9, 0, 15), at(9), false, true)).toBe(0);
    expect(countedListeningMs(at(9, 0, 15), at(9), true, false)).toBe(0);
    expect(countedListeningMs(at(10), at(9), true, true)).toBe(5 * MIN);
  });

  it('cuts time at midnight', () => {
    const pieces = splitAtMidnight(at(23, 59), at(0, 1, 0, 14));
    expect(pieces.map((p) => [p.date, p.end - p.start])).toEqual([
      ['2026-12-13', MIN],
      ['2026-12-14', MIN],
    ]);
  });
});

describe('when a page counts', () => {
  it('needs at least 2 seconds, and longer for more words, at 2,000 words a minute', () => {
    expect(pageReadMs(0)).toBe(2 * SEC);
    expect(pageReadMs(60)).toBe(2 * SEC);
    expect(pageReadMs(300)).toBe(9 * SEC);
  });
});

describe('the recorder', () => {
  const page = (...locs: number[]) => locs.map((loc) => ({ loc, words: 150 }));

  /** A recorder reading from 9:00, in view, with a 2-minute cut-off. */
  const reading = () => {
    const r = new HistoryRecorder(120);
    r.start(at(9), true, false);
    return r;
  };

  it('counts reading while there is input, and stops 2 minutes after the last', () => {
    const r = reading();
    r.input(at(9, 1));
    r.tick(at(9, 1), false);
    r.tick(at(9, 5), false); // no input since 9:01, so time counts to 9:03
    r.stop(at(9, 5), false);
    const [w] = r.takeWrites();
    expect(w?.session.readSec).toBe(3 * 60);
    expect(w?.session.cutoffSec).toBe(120);
    expect(w?.date).toBe('2026-12-13');
  });

  it('counts nothing while the pane is put away', () => {
    const r = reading();
    r.setActive(at(9, 1), false, false); // a minute read
    r.input(at(9, 3));
    r.tick(at(9, 4), false);
    r.setActive(at(9, 10), true, false);
    r.stop(at(9, 10), false);
    expect(r.takeWrites()[0]?.session.readSec).toBe(60);
  });

  it('counts listening as listening, never as reading too', () => {
    const r = new HistoryRecorder(120);
    r.start(at(9), true, true);
    r.input(at(9));
    r.tick(at(9, 1), true);
    r.stop(at(9, 1), true);
    const s = r.takeWrites()[0]?.session;
    expect(s?.listenSec).toBe(60);
    expect(s?.readSec).toBe(0);
  });

  it('counts a page that stayed long enough, and not one flicked past', () => {
    const r = reading();
    r.pageShown(at(9), page(10, 11), 300);
    r.pageShown(at(9, 0, 30), page(12), 150); // 10 and 11 were read
    r.pageShown(at(9, 0, 31), page(13), 150); // 12 was flicked past
    r.stop(at(9, 1), false); // 13 was on screen 29 seconds
    const s = r.takeWrites()[0]?.session;
    expect(s?.locs).toEqual([10, 11, 13]);
    expect(s?.words).toBe(450);
  });

  it('counts a link jump and the way back as the pages shown, each once a day', () => {
    const r = reading();
    r.pageShown(at(9), page(12), 150);
    r.pageShown(at(9, 1), page(80), 150); // the link: 13 to 79 were never on screen
    r.pageShown(at(9, 2), page(12), 150); // back again
    r.stop(at(9, 3), false);
    expect(r.takeWrites()[0]?.session.locs).toEqual([12, 80]);
  });

  it('does not count again what the file already holds for today', () => {
    const r = reading();
    r.seedLocs('2026-12-13', [12]);
    r.pageShown(at(9), page(12, 13), 300);
    r.stop(at(9, 1), false);
    expect(r.takeWrites()[0]?.session.locs).toEqual([13]);
  });

  it('counts only the time a page was in view toward reading it', () => {
    const r = reading();
    r.pageShown(at(9), page(5), 300); // needs 9 seconds
    r.setActive(at(9, 0, 4), false, false);
    r.setActive(at(9, 10), true, false);
    r.pageShown(at(9, 10, 4), page(6), 300); // only 8 seconds in view
    r.stop(at(9, 10, 6), false);
    expect(r.takeWrites()[0]?.session.locs ?? []).not.toContain(5);
  });

  it('counts a page put away with the pane, once, and is due a write for it', () => {
    const r = reading();
    r.pageShown(at(9), page(5), 300);
    r.setActive(at(9, 0, 10), false, false);
    expect(r.due()).toBe(true);
    expect(r.takeWrites()[0]?.session.locs).toEqual([5]);
    expect(r.due()).toBe(false);
    // Seen again and turned: nothing new.
    r.setActive(at(9, 1), true, false);
    r.pageShown(at(9, 1, 1), page(6), 300);
    r.stop(at(9, 1, 2), false);
    const last = r.takeWrites().at(-1)?.session;
    expect(last?.locs).toEqual([5]);
    expect(last?.words).toBe(150);
  });

  it('does not count a page put away too soon, and keeps its time for when it is seen again', () => {
    const r = reading();
    r.pageShown(at(9), page(5), 300);
    r.setActive(at(9, 0, 5), false, false);
    expect(r.due()).toBe(false);
    r.setActive(at(9, 1), true, false);
    r.pageShown(at(9, 1, 5), page(6), 300);
    expect(r.takeWrites()[0]?.session.locs).toEqual([5]);
  });

  it('counts a page left open overnight again only once it is read again', () => {
    const r = reading();
    r.pageShown(at(21), page(5), 300);
    r.setActive(at(21, 1), false, false);
    r.takeWrites();
    // A glance the next morning, then a proper read.
    r.setActive(at(9, 0, 0, 14), true, false);
    r.setActive(at(9, 0, 1, 14), false, false);
    const next = () => r.takeWrites().filter((w) => w.date === '2026-12-14');
    expect(next()).toHaveLength(0);
    r.setActive(at(9, 1, 0, 14), true, false);
    r.setActive(at(9, 1, 20, 14), false, false);
    expect(next()[0]?.session).toMatchObject({ locs: [5], words: 150 });
  });

  it('counts a page shown before its locations were known, with the time it had already', () => {
    const r = reading();
    r.pageShown(at(9), [], 0);
    r.pageKnown(page(5), 300);
    r.pageShown(at(9, 0, 10), page(6), 300);
    r.stop(at(9, 0, 11), false);
    expect(r.takeWrites()[0]?.session.locs).toEqual([5]);
  });

  it('counts locations heard once a day, with the pane put away, and adds the listening time', () => {
    const r = new HistoryRecorder(120);
    const read: number[][] = [];
    r.onRead = (locs) => read.push(locs);
    r.start(at(9), false, true);
    r.heard(at(9, 0, 20), page(5), true);
    r.heard(at(9, 0, 30), page(5), true);
    r.heard(at(9, 0, 40), [], true);
    r.stop(at(9, 0, 50), true);
    const [write] = r.takeWrites();
    expect(write?.session).toMatchObject({ locs: [5], listenSec: 50, readSec: 0 });
    expect(read).toEqual([[5], [5]]);
  });

  it('tells the time a page itself was on screen apart from the time carried to it', () => {
    const r = reading();
    const left: { seenMs: number; shownMs: number; putAway: boolean }[] = [];
    r.onLeft = ({ seenMs, shownMs, putAway }) => left.push({ seenMs, shownMs, putAway });
    r.pageShown(at(9), page(5), 300);
    r.pageShown(at(9, 0, 10), page(5), 300, 300); // a scroll with every word still in view
    r.setActive(at(9, 0, 11), false, false);
    expect(left).toEqual([
      { seenMs: 10 * SEC, shownMs: 10 * SEC, putAway: false },
      { seenMs: 10 * SEC, shownMs: SEC, putAway: true },
    ]);
  });

  it('tells a page left the next day its whole time apart from the time since it counted', () => {
    const r = reading();
    const left: PageSeen[] = [];
    r.onLeft = (page) => left.push(page);
    r.pageShown(at(21), page(5), 300);
    r.setActive(at(21, 1), false, false);
    r.setActive(at(9, 0, 0, 14), true, false);
    r.pageLeft(at(9, 0, 1, 14));
    expect(left.at(-1)).toMatchObject({ seenMs: SEC, shownMs: SEC, wholeMs: 61 * SEC, putAway: false });
  });

  it('keeps a chapter end in its session, and reads it and a mark back from a file', () => {
    const r = reading();
    r.endReached(at(9), 'ch1.xhtml');
    expect(r.due()).toBe(true);
    const session = r.takeWrites()[0]?.session;
    expect(session?.ends).toEqual(['ch1.xhtml']);
    const file = { version: 1, deviceId: 'a', days: { '2026-12-13': { sessions: [{ ...session, marked: true }] } } };
    const back = parseHistoryFile(file)?.days['2026-12-13']?.sessions[0];
    expect(back?.ends).toEqual(['ch1.xhtml']);
    expect(back?.marked).toBe(true);
  });

  describe('scrolled a little at a time', () => {
    /** Scrolls 1,000 words, in 4 locations of 250, `step` words at a time. Answers the locations read. */
    const scrolled = (inView: number, step: number, wpm: number, pauseSec = 0): number[] => {
      const r = reading();
      const read = new Set<number>();
      r.onRead = (locs) => {
        for (const l of locs) read.add(l);
      };
      let now = at(9);
      for (let top = 0; top <= 1000; top += step) {
        const first = Math.floor(top / 250) + 1;
        const last = Math.floor((top + inView - 1) / 250) + 1;
        const locs = Array.from({ length: last - first + 1 }, (_, i) => ({ loc: first + i, words: 250 }));
        r.pageShown(now, locs, inView, top ? Math.max(0, inView - step) : 0);
        now += (step / wpm) * 60 * SEC + (top ? 0 : pauseSec * SEC);
      }
      return [...read].filter((l) => l <= 4).sort((a, b) => a - b);
    };

    it('counts text read at a reading pace, however short each scroll', () => {
      for (const inView of [150, 400]) {
        for (const step of [5, 15, 50, 150]) expect(scrolled(inView, step, 200)).toEqual([1, 2, 3, 4]);
      }
    });

    it('counts nothing scrolled past faster than reading', () => {
      for (const step of [5, 15, 50, 150]) expect(scrolled(400, step, 3000)).toEqual([]);
    });

    it('does not let a long pause pay for text skimmed after it', () => {
      // The view paused on shows locations 1 and 2. The rest was never read.
      expect(scrolled(400, 15, 3000, 120)).toEqual([1, 2]);
    });
  });

  it('splits reading across midnight into a session for each day', () => {
    const r = new HistoryRecorder(120);
    r.start(at(23, 59), true, false);
    r.input(at(0, 0, 30, 14));
    r.tick(at(0, 1, 0, 14), false);
    r.stop(at(0, 1, 0, 14), false);
    const writes = r.takeWrites();
    expect(writes.map((w) => [w.date, w.session.readSec])).toEqual([
      ['2026-12-13', 60],
      ['2026-12-14', 60],
    ]);
  });

  it('starts a new session after 5 minutes with nothing counted', () => {
    const r = reading();
    r.tick(at(9, 1), false);
    r.tick(at(9, 2), false); // to 9:02, 2 minutes after the open
    r.input(at(9, 20));
    r.tick(at(9, 21), false);
    r.stop(at(9, 21), false);
    expect(r.takeWrites().map((w) => w.session.readSec)).toEqual([120, 60]);
  });

  it('counts nothing for a long gap that ends with a touch before the next tick', () => {
    const r = reading();
    r.tick(at(9, 0, 15), false);
    r.input(at(10)); // a phone woken after an hour, touched before its timer fires
    r.tick(at(10, 0, 15), false);
    r.stop(at(10, 0, 15), false);
    // 2 minutes after the open at 9:00, then 15 seconds after the touch.
    expect(r.takeWrites().map((w) => w.session.readSec)).toEqual([120, 15]);
  });

  it('is due a write after a minute of counted time, and not before', () => {
    const r = reading();
    r.tick(at(9, 0, 45), false);
    expect(r.due()).toBe(false);
    r.tick(at(9, 1), false);
    expect(r.due()).toBe(true);
    r.takeWrites();
    expect(r.due()).toBe(false);
  });

  it('counts a changed cut-off from then on, and records it in the next session', () => {
    const r = reading();
    r.tick(at(9, 1), false);
    r.setCutoff(at(9, 1), 30);
    r.tick(at(9, 10), false); // no input: nothing more
    r.stop(at(9, 10), false);
    expect(r.takeWrites()[0]?.session.readSec).toBe(60);
  });
});

describe('the history file', () => {
  it('keeps one copy of a session written again and again, found by its start', () => {
    let file = emptyHistoryFile('dev1', 'Phone');
    file = withSessions(file, [{ date: '2026-12-13', session: session({ readSec: 60 }) }]);
    file = withSessions(file, [{ date: '2026-12-13', session: session({ readSec: 120 }) }]);
    expect(file.days['2026-12-13']?.sessions.map((s) => s.readSec)).toEqual([120]);
  });

  it('reads what it can from a damaged file', () => {
    const file = parseHistoryFile({
      version: 1,
      deviceId: 'dev1',
      days: { '2026-12-13': { sessions: [session(), { nonsense: true }] }, later: { sessions: [] } },
    });
    expect(file?.days['2026-12-13']?.sessions).toHaveLength(1);
    expect(Object.keys(file?.days ?? {})).toEqual(['2026-12-13']);
    expect(locsOn(file, '2026-12-13')).toEqual(new Set([1, 2, 3]));
    expect(parseHistoryFile({ days: {} })).toBeNull();
  });
});

describe('the rollup', () => {
  const file = withSessions(emptyHistoryFile('dev1', 'Phone'), [
    { date: '2026-12-12', session: session({ start: at(9, 0, 0, 12), readSec: 300 }) },
    { date: '2026-12-13', session: session({ readSec: 600, listenSec: 60 }) },
  ]);

  it("adds a book's days, and its day totals are the sums of its books", () => {
    let r = withBook(emptyRollup('dev1', 'Phone'), 'Books/a.epub', 'A', file);
    r = withBook(r, 'Books/b.epub', 'B', file);
    expect(r.days['2026-12-13']?.readSec).toBe(1200);
    expect(r.days['2026-12-13']?.listenSec).toBe(120);
    expect(r.books['Books/a.epub']).toEqual({
      title: 'A',
      readSec: 900,
      listenSec: 60,
      words: 4000,
      lastRead: '2026-12-13',
    });
  });

  it('counts a chapter marked as read without making its day one the book was read', () => {
    const mark = session({ start: at(9, 0, 0, 14), readSec: 0, words: 0, locs: [], chapters: ['c1'], marked: true });
    const marked = withSessions(file, [{ date: '2026-12-14', session: mark }]);
    const r = withBook(emptyRollup('dev1', 'Phone'), 'Books/a.epub', 'A', marked);
    expect(r.days['2026-12-14']?.chapters).toBe(1);
    expect(r.books['Books/a.epub']?.lastRead).toBe('2026-12-13');
    // A book with only a mark keeps its entry, and was never read.
    const only = withSessions(emptyHistoryFile('dev1', 'Phone'), [{ date: '2026-12-14', session: mark }]);
    const alone = withBook(emptyRollup('dev1', 'Phone'), 'Books/a.epub', 'A', only);
    expect(alone.books['Books/a.epub']).toMatchObject({ title: 'A', lastRead: '' });
  });

  it("puts a book's entry in again from its file, never twice", () => {
    const once = withBook(emptyRollup('dev1', 'Phone'), 'Books/a.epub', 'A', file);
    const twice = withBook(once, 'Books/a.epub', 'A', file);
    expect(twice).toEqual(once);
  });

  it('leaves out the sessions the reader removed', () => {
    const removed = [sessionKey('dev1', at(9))];
    const r = withBook(emptyRollup('dev1', 'Phone'), 'Books/a.epub', 'A', file, { mtime: 1, removed });
    expect(r.days['2026-12-13']).toBeUndefined();
    expect(r.books['Books/a.epub']?.lastRead).toBe('2026-12-12');
  });

  it('follows a renamed book, and drops a deleted one', () => {
    const r = withBook(emptyRollup('dev1', 'Phone'), 'Books/a.epub', 'A', file);
    const renamed = withBookRenamed(r, 'Books/a.epub', 'Shelf/a.epub');
    expect(Object.keys(renamed.books)).toEqual(['Shelf/a.epub']);
    expect(Object.keys(renamed.days['2026-12-13']?.books ?? {})).toEqual(['Shelf/a.epub']);
    const gone = withoutBook(renamed, 'Shelf/a.epub');
    expect(gone.books).toEqual({});
    expect(gone.days).toEqual({});
  });

  it('works out each day again from its books when read', () => {
    const r = parseRollup({
      deviceId: 'dev1',
      days: { '2026-12-13': { readSec: 9999, books: { 'a.epub': { readSec: 60 }, 'b.epub': { readSec: 30 } } } },
      books: {},
    });
    expect(r?.days['2026-12-13']?.readSec).toBe(90);
  });
});

describe('goals', () => {
  it('judges a day by the goal in force on it', () => {
    let goals = withGoal([], '2026-12-10', 'minutes.day', 30);
    goals = withGoal(goals, '2026-12-14', 'minutes.day', 20);
    expect(goalOn(goals, '2026-12-09', 'minutes.day')).toBe(0);
    expect(goalOn(goals, '2026-12-13', 'minutes.day')).toBe(30);
    expect(goalOn(goals, '2026-12-14', 'minutes.day')).toBe(20);
  });

  it('changes today’s entry rather than adding another, and keeps the other goals', () => {
    let goals = withGoal([], '2026-12-14', 'minutes.week', 180);
    goals = withGoal(goals, '2026-12-14', 'minutes.day', 30);
    goals = withGoal(goals, '2026-12-14', 'minutes.day', 45);
    expect(goals).toHaveLength(1);
    expect(goals[0]?.minutes).toEqual({ day: 45, week: 180, month: 0 });
  });

  it('adds no entry that says the same as the one before', () => {
    let goals = withGoal([], '2026-12-10', 'minutes.day', 30);
    goals = withGoal(goals, '2026-12-14', 'minutes.day', 30);
    expect(goals.map((g) => g.from)).toEqual(['2026-12-10']);
  });

  it('reads stored goals in date order, every goal filled in, and drops what is not one', () => {
    const goals = settleGoals([
      { from: '2026-12-14', minutes: { day: 20 }, restDays: ['sunday', 'someday'], weekStreakDays: 9 },
      { from: '2026-12-01', minutes: { day: -5, week: 'lots' } },
      { minutes: { day: 30 } },
      'nonsense',
    ]);
    expect(goals.map((g) => g.from)).toEqual(['2026-12-01', '2026-12-14']);
    expect(goals[0]?.minutes).toEqual({ day: 0, week: 0, month: 0 });
    expect(goals[1]?.minutes.day).toBe(20);
    expect(goals[1]?.restDays).toEqual(['sunday']);
    expect(goals[1]?.weekStreakDays).toBe(5);
    expect(goals[1]?.countListening).toBe(false);
    expect(settleGoals('nonsense')).toEqual([]);
  });

  it('reads an entry from before phase 13 as the defaults, leaving its goals that are gone', () => {
    const [entry] = settleGoals([
      {
        from: '2026-12-14',
        minutes: { day: 30, week: 0, month: 0, year: 6000 },
        listening: { day: 10 },
        days: { week: 5 },
        chapters: { day: 2 },
        missesPerWeek: 1,
      },
    ]);
    expect(entry).toEqual({
      from: '2026-12-14',
      minutes: { day: 30, week: 0, month: 0 },
      chapters: { day: 2, week: 0, month: 0 },
      books: { week: 0, month: 0, year: 0 },
      weekStreakDays: 5,
      restDays: [],
      countListening: false,
    });
  });

  it('keeps one chapters goal and one books goal, the shortest period first for an old entry with two', () => {
    let goals = withOneGoal([], '2026-12-14', 'books', 'year', 12);
    expect(oneGoalOn(goals, '2026-12-14', 'books')).toEqual({ period: 'year', goal: 12 });
    goals = withOneGoal(goals, '2026-12-14', 'books', 'month', 2);
    expect(goals[0]?.books).toEqual({ week: 0, month: 2, year: 0 });
    expect(oneGoalOn([], '2026-12-14', 'chapters')).toEqual({ period: 'day', goal: 0 });
    const two = settleGoals([{ from: '2026-12-01', books: { week: 1, year: 20 } }]);
    expect(oneGoalOn(two, '2026-12-14', 'books')).toEqual({ period: 'week', goal: 1 });
  });
});
