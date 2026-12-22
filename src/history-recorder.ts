// One open book's reading, counted: time from ticks and input, listening from the player, and the locations of each
// page that stayed on screen long enough to read. Hands back sessions to write.
//
// No Obsidian and no clock of its own: every call says what time it is, so tests can run a day in a few lines.
// `reader/ReadingHistory.ts` feeds it from the view. See docs/design/reading-streaks-and-goals.md, What counts as
// reading.

import {
  countedListeningMs,
  countedReadingMs,
  type HistorySession,
  localDate,
  type PageLoc,
  pageReadMs,
  SESSION_GAP_MS,
  splitAtMidnight,
  WRITE_EVERY_MS,
} from './reading-history';

/** A session being counted. Times stay in milliseconds until it is written. */
interface OpenSession {
  date: string;
  start: number;
  end: number;
  lastInput: number;
  cutoffSec: number;
  readMs: number;
  listenMs: number;
  words: number;
  locs: Set<number>;
  chapters: Set<string>;
  ends: Set<string>;
}

/** The page on screen, and how long it has been seen. */
interface Page {
  locs: PageLoc[];
  words: number;
  /** When it was shown, or last seen again after the pane was put away. */
  shownAt: number;
  /** Time seen before the pane was last put away, with what was carried from the view before. See `pageShown`. */
  seenMs: number;
  /** The part of `seenMs` that was carried. */
  carriedMs: number;
  /** When it last counted as it was put away: the date, and its `seenMs` then. */
  counted?: { date: string; seenMs: number };
}

/** How long a page has been seen. See `seenOf`. */
interface SeenFor {
  /** How long its words were seen, with the time carried from the view before. */
  seenMs: number;
  /** How long the page itself was on screen. */
  shownMs: number;
  /** `seenMs` with the time that counted the page on an earlier day. */
  wholeMs: number;
}

/** A page left, or put away with the pane, as `onLeft` is told of it. */
export interface PageSeen extends SeenFor {
  locs: number[];
  words: number;
  /** The pane was put away with the page still on screen, so it may be seen again. */
  putAway: boolean;
}

/** A session ready to write, with the date it belongs to. */
interface SessionWrite {
  date: string;
  session: HistorySession;
}

export class HistoryRecorder {
  private lastTick: number | null = null;
  private lastInput = 0;
  private playing = false;
  private active = false;
  private open: OpenSession | null = null;
  private closed: OpenSession[] = [];
  private page: Page | null = null;
  /** Locations already counted, by date: what the file held when the book opened, and what has counted since. */
  private counted = new Map<string, Set<number>>();
  private sinceWriteMs = 0;
  /** Time counted since the last write, by date: what the files and the rollup do not have yet. */
  private unwritten = new Map<string, number>();
  /** Something counted that shouldn't wait for a minute of time, as the device may not come back. */
  private urgent = false;

  /** Told the locations of each page read long enough, whether or not they counted before today. */
  onRead: ((locs: number[]) => void) | null = null;
  /** Told each page left or put away, after `onRead`, read or not. */
  onLeft: ((page: PageSeen) => void) | null = null;

  constructor(private cutoffSec: number) {}

  get running(): boolean {
    return this.lastTick !== null;
  }

  /** Start counting. Opening a book is input. */
  start(now: number, active: boolean, playing: boolean): void {
    this.lastTick = now;
    this.lastInput = now;
    this.active = active;
    this.playing = playing;
  }

  /** Locations the file already holds for a date, so the once-a-day rule holds across a reload. */
  seedLocs(date: string, locs: Iterable<number>): void {
    const set = this.countedOn(date);
    for (const l of locs) set.add(l);
  }

  /** A change to the idle cut-off counts from now on. */
  setCutoff(now: number, sec: number): void {
    if (sec === this.cutoffSec) return;
    this.tick(now, this.playing);
    this.cutoffSec = sec;
  }

  /**
   * Someone is there. **An input after the cut-off has lapsed closes the stretch before it first**, at a tick: a phone
   * waking after an hour gets a touch before its next tick, and that tick would otherwise read the whole hour as one
   * stretch with input in it.
   */
  input(now: number): void {
    if (this.lastTick !== null && now - this.lastInput > this.cutoffSec * 1000) this.tick(now, this.playing);
    this.lastInput = Math.max(this.lastInput, now);
  }

  /**
   * Add the time since the last tick. Listening while the player was playing at both ends of the gap, whether or not
   * the pane was in view. Otherwise reading, while the pane was in view, up to the cut-off after the last input.
   */
  tick(now: number, playingNow: boolean): void {
    if (this.lastTick === null) return;
    const lastTick = this.lastTick;
    const listenMs = countedListeningMs(now, lastTick, this.playing, playingNow);
    if (listenMs > 0) this.add('listen', now - listenMs, now);
    else if (this.active) {
      const readMs = countedReadingMs(now, this.lastInput, lastTick, this.cutoffSec * 1000);
      if (readMs > 0) this.add('read', lastTick, lastTick + readMs);
    }
    this.lastTick = Math.max(lastTick, now);
    this.playing = playingNow;
  }

  /**
   * The pane came into view or was put away: the time before counts by the old state. **A page put away counts then if
   * it was seen for long enough**, since a phone can close the app without another word. It stays the page on screen.
   * On a later day it needs its time again (`seenOf`).
   */
  setActive(now: number, active: boolean, playingNow: boolean): void {
    this.tick(now, playingNow);
    if (active === this.active) return;
    if (this.page) {
      if (this.active) {
        const seen = this.seenOf(now, this.page);
        this.page.seenMs += Math.max(0, now - this.page.shownAt);
        if (this.evaluate(now, this.page, seen, true)) this.urgent = true;
      } else this.page.shownAt = now;
    }
    this.active = active;
  }

  /**
   * A new page is on screen: the one before counts if it stayed long enough. A page turn is input.
   *
   * **`shared` is how many of the page's words were in view before it**, as after a short scroll in Scrolled mode. The
   * time spent on them comes along, or a book scrolled a few lines at a time would never keep a view long enough to
   * count. No more comes along than the page before needed, so a long pause doesn't pay for text skimmed after it.
   * Scrolling steadily then counts below the same words a minute as turning pages, however short each scroll is.
   */
  pageShown(now: number, locs: PageLoc[], words: number, shared = 0): void {
    this.input(now);
    const before = this.page;
    const seenMs = this.pageLeft(now);
    const part = before && before.words > 0 ? Math.min(1, Math.max(0, shared) / before.words) : 0;
    const carried = before ? Math.min(seenMs, pageReadMs(before.words)) * part : 0;
    this.page = { locs, words, shownAt: now, seenMs: carried, carriedMs: carried };
  }

  /** The page on screen is now known by its locations and words: the location index came up after it was shown. */
  pageKnown(locs: PageLoc[], words: number): void {
    if (this.page) this.page = { ...this.page, locs, words };
  }

  /**
   * The page on screen is left. Its locations count if it was in view for long enough to read its words, each at
   * most once a day. A page that was never in view, or flicked past, counts nothing. Returns how long it was seen.
   */
  pageLeft(now: number): number {
    const page = this.page;
    this.page = null;
    if (!page) return 0;
    const seen = this.seenOf(now, page);
    this.evaluate(now, page, seen, false);
    return seen.seenMs;
  }

  /**
   * How long a page has been seen, and how much of that it was on screen itself. **The time that counted it on an
   * earlier day is left out**, or a glance at a page left open overnight would count its words again. `wholeMs` keeps
   * it, for what is told only as the page is left.
   */
  private seenOf(now: number, page: Page): SeenFor {
    const total = page.seenMs + (this.active ? Math.max(0, now - page.shownAt) : 0);
    if (!page.counted || page.counted.date === localDate(now)) {
      return { seenMs: total, shownMs: total - page.carriedMs, wholeMs: total };
    }
    const since = total - page.counted.seenMs;
    return { seenMs: since, shownMs: since, wholeMs: total };
  }

  /** Count a page if it was seen for long enough, and say it was left. Returns whether any location was new today. */
  private evaluate(now: number, page: Page, seen: SeenFor, putAway: boolean): boolean {
    const locs = page.locs.map((l) => l.loc);
    let fresh = false;
    if (seen.seenMs >= pageReadMs(page.words)) {
      this.onRead?.(locs);
      fresh = this.countLocs(now, page);
      if (putAway) page.counted = { date: localDate(now), seenMs: page.seenMs };
    }
    this.onLeft?.({ locs, words: page.words, ...seen, putAway });
    return fresh;
  }

  /**
   * Listening spoke these locations, on screen or not. The time so far is added first, as the player goes on speaking
   * where the timer that ticks may be held back.
   */
  heard(now: number, locs: PageLoc[], playingNow: boolean): void {
    this.tick(now, playingNow);
    if (!locs.length) return;
    this.onRead?.(locs.map((l) => l.loc));
    this.countLocs(now, { locs });
  }

  /** Count a page's locations that haven't counted today. Returns whether there were any. */
  private countLocs(now: number, page: Pick<Page, 'locs'>): boolean {
    const date = localDate(now);
    const known = this.countedOn(date);
    const fresh = page.locs.filter((l) => !known.has(l.loc));
    if (!fresh.length) return false;
    const session = this.sessionAt(date, now);
    for (const l of fresh) {
      known.add(l.loc);
      session.locs.add(l.loc);
      session.words += l.words;
    }
    return true;
  }

  /** A chapter's end was reached: it goes in the session at `now`, so the rest can be read later. */
  endReached(now: number, href: string): void {
    this.sessionAt(localDate(now), now).ends.add(href);
    this.urgent = true;
  }

  /** A chapter counted as read: it goes in the session at `now`, starting one if there is none. */
  chapterRead(now: number, href: string): void {
    this.sessionAt(localDate(now), now).chapters.add(href);
  }

  /** Stop counting, as the book closes or the switch goes off: the time so far and the page on screen count. */
  stop(now: number, playingNow: boolean): void {
    if (this.lastTick === null) return;
    this.tick(now, playingNow);
    this.pageLeft(now);
    if (this.open) this.closed.push(this.open);
    this.open = null;
    this.lastTick = null;
  }

  /** Whether there is enough to write: a minute of counted time, a session that ended, or something that can't wait. */
  due(): boolean {
    return this.urgent || this.closed.length > 0 || this.sinceWriteMs >= WRITE_EVERY_MS;
  }

  /** Seconds counted on a date that the next write will add, for totals that cannot wait for it. */
  unwrittenSec(date: string): number {
    return (this.unwritten.get(date) ?? 0) / 1000;
  }

  /**
   * The sessions to write: each that ended since the last write, and the one still going. A session still going is
   * written again each time, and the file keeps one copy of it by its start. `unwritten` is filled with the seconds
   * by date that the writes add, as `unwrittenSec` gave them.
   */
  takeWrites(unwritten?: Map<string, number>): SessionWrite[] {
    for (const [date, ms] of this.unwritten) unwritten?.set(date, ms / 1000);
    const out = [...this.closed, ...(this.open ? [this.open] : [])].filter(hasAnything).map(toWrite);
    this.closed = [];
    this.sinceWriteMs = 0;
    this.urgent = false;
    this.unwritten.clear();
    return out;
  }

  private countedOn(date: string): Set<number> {
    let set = this.counted.get(date);
    if (!set) {
      set = new Set();
      this.counted.set(date, set);
    }
    return set;
  }

  /**
   * The session time at `at` on `date` belongs to: the open one, if it is the same day and nothing has gone uncounted
   * for 5 minutes, or a new one, closing the old.
   */
  private sessionAt(date: string, at: number): OpenSession {
    const open = this.open;
    if (open && open.date === date && at - open.end <= SESSION_GAP_MS) return open;
    if (open) this.closed.push(open);
    const next: OpenSession = {
      date,
      start: at,
      end: at,
      lastInput: 0,
      cutoffSec: this.cutoffSec,
      readMs: 0,
      listenMs: 0,
      words: 0,
      locs: new Set(),
      chapters: new Set(),
      ends: new Set(),
    };
    this.open = next;
    return next;
  }

  /** Counted time, cut at each midnight it crosses, into the session each piece belongs to. */
  private add(kind: 'read' | 'listen', start: number, end: number): void {
    for (const piece of splitAtMidnight(start, end)) {
      const session = this.sessionAt(piece.date, piece.start);
      const ms = piece.end - piece.start;
      if (kind === 'read') session.readMs += ms;
      else session.listenMs += ms;
      session.end = Math.max(session.end, piece.end);
      if (this.lastInput >= session.start) session.lastInput = Math.max(session.lastInput, this.lastInput);
      this.sinceWriteMs += ms;
      this.unwritten.set(piece.date, (this.unwritten.get(piece.date) ?? 0) + ms);
    }
  }
}

const hasAnything = (s: OpenSession): boolean =>
  s.readMs + s.listenMs > 0 || s.locs.size > 0 || s.chapters.size > 0 || s.ends.size > 0;

function toWrite(s: OpenSession): SessionWrite {
  return {
    date: s.date,
    session: {
      start: s.start,
      end: s.end,
      lastInput: s.lastInput,
      cutoffSec: s.cutoffSec,
      readSec: Math.round(s.readMs / 1000),
      listenSec: Math.round(s.listenMs / 1000),
      words: Math.round(s.words),
      locs: [...s.locs].sort((a, b) => a - b),
      chapters: [...s.chapters],
      ...(s.ends.size ? { ends: [...s.ends] } : {}),
    },
  };
}
