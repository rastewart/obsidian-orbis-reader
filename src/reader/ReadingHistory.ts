// The open book's reading history: the clock, the input it listens for, the pages it counts, and its writes.
//
// The counting is `HistoryRecorder`, which has no clock or DOM of its own; this feeds it from the view and writes what
// it hands back through `history-store.ts`. Chapters read are counted here, by `chapters-read.ts`'s rule, from every
// device's history of the book. Nothing runs while the switch is off. See docs/design/reading-streaks-and-goals.md.

import { collapse } from 'foliate-js/epubcfi.js';
import { Platform, type TFile } from 'obsidian';
import {
  addLocs,
  type ChapterLog,
  type ChapterSpan,
  type ChapterTocItem,
  chapterDone,
  chapterLog,
  chapterLogSince,
  chapterSpans,
} from '../chapters-read';
import { HistoryRecorder } from '../history-recorder';
import { readBookHistories, readOwnHistory, saveHistorySessions } from '../history-store';
import { localDate, locsOn, type PageLoc, type Rollup, TICK_MS } from '../reading-history';
import type { ReaderContext } from './ReaderContext';

/** What the view tells the history about itself. */
interface ReadingHistoryHost {
  /** The switch for the whole capability. */
  enabled(): boolean;
  /** The idle cut-off on this device, in seconds. */
  cutoffSec(): number;
  /** Whether read-aloud is speaking now. */
  isPlaying(): boolean;
  /** Whether this view is the workspace's active one. */
  isActivePane(): boolean;
  /** The book's title, for the rollup. */
  title(): string;
  /** The sync folder setting, where the rollup goes when there is none yet. */
  syncFolder(): string;
  /** The view's own element: input on it counts, and its window and document are the ones watched. */
  rootEl(): HTMLElement;
  /** The book's documents already loaded, for counting that starts with a book open. */
  loadedDocs(): Iterable<Document>;
  /** The location a position is in, or null until the location index is up. */
  locForCfi(cfi: string): number | null;
  /** A location's words, from the location index. */
  locWords(loc: number): number;
  /** The words between two positions in the book, 0 to 1. */
  wordsBetween(from: number, to: number): number;
  /** The book's contents. */
  tocItems(): readonly ChapterTocItem[];
  /** The location a contents entry starts in, or null until the location index is up. */
  chapterStartLoc(href: string): number | null;
  /** The sessions the reader removed from the book, as `deviceId@start`. */
  removedSessions(): readonly string[];
  /** Time was counted: the totals across books have moved. */
  counted(): void;
  /** A write finished, with this device's rollup as it now stands. */
  written(rollup: Rollup | null): void;
  /** A page was read long enough to count: its locations. */
  read(locs: number[]): void;
  /** The book's time on these dates is written, as it closes or at midnight, for the daily-note line. */
  daysDone(file: TFile, title: string, dates: string[]): void;
}

/** The input that says someone is there. Each only stamps a time, so even a pointer move costs nothing. */
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

export class ReadingHistory {
  private recorder: HistoryRecorder | null = null;
  private file: TFile | null = null;
  private timer: number | null = null;
  private writing: Promise<void> = Promise.resolve();
  /** Seconds taken from the recorder for writes not yet finished, by date, so the totals don't dip while they run. */
  private inFlight = new Map<string, number>();
  /** Every device's locations and chapters counted in the last 7 days, for the chapter rule. */
  private log: ChapterLog = { locs: new Map(), counted: new Map() };
  /** The book's chapters, once worked out. None is worked out again, as the location index may not be up yet. */
  private spans: ChapterSpan[] = [];
  /** The dates this book has counted time on since it opened, for the daily-note line. */
  private dates = new Set<string>();
  /** The top and end of the page on screen, as positions in the book, or null where they are not known. */
  private view: { from: number; to: number } | null = null;
  /** The date at the last tick, so midnight is seen. */
  private tickDate = '';
  /** Undo every listener this book added. */
  private unlisten: (() => void)[] = [];
  private readonly onInput = () => this.recorder?.input(Date.now());
  private readonly onActiveChange = () => this.refreshActive();

  constructor(
    private readonly ctx: ReaderContext,
    private readonly host: ReadingHistoryHost
  ) {}

  /** Start counting a book that has just opened, if the switch is on. */
  async open(file: TFile): Promise<void> {
    if (!this.host.enabled() || this.recorder) return;
    this.file = file;
    const recorder = new HistoryRecorder(this.host.cutoffSec());
    recorder.onRead = (locs) => {
      this.chaptersRead(locs);
      this.host.read(locs);
    };
    this.recorder = recorder;
    this.log = { locs: new Map(), counted: new Map() };
    this.spans = [];
    this.dates = new Set();
    this.view = null;
    this.tickDate = localDate(Date.now());
    const now = Date.now();
    recorder.start(now, this.isActive(), this.host.isPlaying());
    this.listen();
    for (const doc of this.host.loadedDocs()) this.sectionLoaded(doc);
    const win = this.host.rootEl().ownerDocument.defaultView ?? window;
    this.timer = win.setInterval(() => this.tick(), TICK_MS);
    this.ctx.debug(`history: counting ${file.path}, cut-off ${this.host.cutoffSec()} s`, 'history');
    // The locations already counted today, so a reload does not count them again, and every device's last 7 days.
    const [held, all] = await Promise.all([
      readOwnHistory(this.ctx.app, file.path).catch(() => null),
      readBookHistories(this.ctx.app, file.path).catch(() => []),
    ]);
    if (this.recorder !== recorder) return;
    recorder.seedLocs(localDate(now), locsOn(held, localDate(now)));
    this.seedLog(chapterLog(all, this.host.removedSessions(), chapterLogSince(localDate(now))));
  }

  /** The book's chapters, from its contents and the location index. Empty until the index is up. */
  chapters(): ChapterSpan[] {
    if (this.spans.length) return this.spans;
    const total = this.ctx.lastLocation?.total ?? 0;
    const start = (href: string) => this.host.chapterStartLoc(href);
    this.spans = chapterSpans(this.host.tocItems(), start, total, (l) => this.host.locWords(l));
    return this.spans;
  }

  /** What the files held, added to what has counted since the book opened. */
  private seedLog(read: ChapterLog): void {
    for (const [date, locs] of read.locs) addLocs(this.log, date, locs);
    for (const [href, date] of read.counted) {
      if ((this.log.counted.get(href) ?? '') < date) this.log.counted.set(href, date);
    }
  }

  /**
   * A page was read long enough: each chapter whose last location is on it counts, if enough of it was read in the
   * last 7 days and it didn't count in them. One that counts is written now, so its goal can be met at once.
   */
  private chaptersRead(locs: number[]): void {
    const recorder = this.recorder;
    if (!recorder || !locs.length) return;
    const now = Date.now();
    const today = localDate(now);
    addLocs(this.log, today, locs);
    const onPage = new Set(locs);
    let counted = 0;
    for (const span of this.chapters()) {
      if (!onPage.has(span.last) || !chapterDone(span, this.log, today, (l) => this.host.locWords(l))) continue;
      recorder.chapterRead(now, span.href);
      this.log.counted.set(span.href, today);
      counted++;
    }
    if (counted) {
      this.ctx.debug(`history: ${counted} chapter(s) read`, 'history');
      void this.write();
    }
  }

  /** Stop counting and write what is left, as the book closes or the switch goes off. */
  close(): Promise<void> {
    const recorder = this.recorder;
    if (!recorder) return this.writing;
    recorder.stop(Date.now(), this.host.isPlaying());
    const done = this.write();
    this.dayDone(done, [...this.dates]);
    this.stopListening();
    this.recorder = null;
    this.file = null;
    return done;
  }

  /** The switch changed: start counting the open book, or stop. */
  setEnabled(on: boolean): void {
    if (on && !this.recorder && this.ctx.currentFile) void this.open(this.ctx.currentFile);
    else if (!on) void this.close();
  }

  /**
   * Input in one of the book's own documents counts as input in the pane. Listened for whether or not the switch is
   * on, since the listener does nothing without a recorder, and adding it twice adds it once.
   */
  sectionLoaded(doc: Document): void {
    for (const name of INPUT_EVENTS) doc.addEventListener(name, this.onInput, { passive: true, capture: true });
    doc.addEventListener('selectionchange', this.onInput, { passive: true });
  }

  /**
   * A new page is on screen: `cfi` is its range, `top` the location at its top, and `from` and `to` its top and end as
   * positions in the book. The page before counts if it stayed long enough. The page's words are the ones between
   * its two positions, or its whole locations' words where those are not known. The words it shares with the page
   * before are told too: after a short scroll most of the text was in view already.
   */
  relocated(cfi: string, top: number, from: number | undefined, to: number | undefined): void {
    if (!this.recorder) return;
    const locs = this.pageLocs(cfi, top);
    const shown = from != null && to != null ? this.host.wordsBetween(from, to) : 0;
    const before = this.view;
    this.view = shown && from != null && to != null ? { from, to } : null;
    this.recorder.pageShown(
      Date.now(),
      locs,
      shown || locs.reduce((n, l) => n + l.words, 0),
      this.sharedWords(before, this.view)
    );
  }

  /** The words in both of two views, or 0 where they don't overlap or either isn't known. */
  private sharedWords(a: { from: number; to: number } | null, b: { from: number; to: number } | null): number {
    if (!a || !b) return 0;
    const from = Math.max(a.from, b.from);
    const to = Math.min(a.to, b.to);
    return to > from ? this.host.wordsBetween(from, to) : 0;
  }

  /**
   * The page's locations, from the one at its top to the one its end is in, each with its words. A location partly on
   * screen counts with the page it starts on, and the once-a-day rule stops the next page counting it again. Empty
   * until the location index is up.
   */
  private pageLocs(cfi: string, top: number): PageLoc[] {
    if (!cfi || this.host.locForCfi(cfi) === null) return [];
    let bottom = top;
    try {
      bottom = this.host.locForCfi(collapse(cfi, true)) ?? top;
    } catch {
      /* a range that cannot be collapsed: the top location alone */
    }
    const out: PageLoc[] = [];
    for (let loc = top; loc <= Math.max(top, bottom) && out.length < 50; loc++) {
      out.push({ loc, words: this.host.locWords(loc) });
    }
    return out;
  }

  /** The workspace's active view, the window's focus or the document's visibility may have changed. */
  refreshActive(): void {
    const recorder = this.recorder;
    if (!recorder) return;
    const now = Date.now();
    const active = this.isActive();
    recorder.setActive(now, active, this.host.isPlaying());
    // Put away: what has counted goes to the file now, as the device may not come back.
    if (!active && recorder.due()) void this.write();
  }

  dispose(): void {
    void this.close();
  }

  /** Seconds counted on a date that this device's rollup doesn't have yet. */
  pendingSec(date: string): number {
    return (this.recorder?.unwrittenSec(date) ?? 0) + (this.inFlight.get(date) ?? 0);
  }

  /** Visible, and on a desktop the window has focus and the pane is the active one. */
  private isActive(): boolean {
    const doc = this.host.rootEl().ownerDocument;
    if (doc.visibilityState === 'hidden') return false;
    if (Platform.isDesktop && !doc.hasFocus()) return false;
    return this.host.isActivePane();
  }

  private tick(): void {
    const recorder = this.recorder;
    if (!recorder) return;
    const now = Date.now();
    recorder.setCutoff(now, this.host.cutoffSec());
    recorder.setActive(now, this.isActive(), this.host.isPlaying());
    const yesterday = this.tickDate;
    this.tickDate = localDate(now);
    // Midnight: the day before is done, so it is written now and its daily-note line with it.
    if (yesterday !== this.tickDate && this.dates.has(yesterday)) this.dayDone(this.write(), [yesterday]);
    else if (recorder.due()) void this.write();
    this.host.counted();
  }

  /** Once `written` is done, the dates' time is in the rollup, and their daily-note lines can be written. */
  private dayDone(written: Promise<void>, dates: string[]): void {
    const file = this.file;
    if (!file || !dates.length) return;
    const title = this.host.title() || file.basename;
    void written.then(() => this.host.daysDone(file, title, dates));
  }

  /** Write what the recorder has, one write after another. */
  private write(): Promise<void> {
    const recorder = this.recorder;
    const file = this.file;
    if (!recorder || !file) return this.writing;
    const flying = new Map<string, number>();
    const writes = recorder.takeWrites(flying);
    if (!writes.length) return this.writing;
    for (const w of writes) this.dates.add(w.date);
    this.shiftInFlight(flying, 1);
    const title = this.host.title() || file.basename;
    this.writing = this.writing
      .then(() => saveHistorySessions(this.ctx.app, file, title, writes, { syncFolder: this.host.syncFolder() }))
      .then((rollup) => {
        this.shiftInFlight(flying, -1);
        this.host.written(rollup);
        const secs = writes.reduce((n, w) => n + w.session.readSec + w.session.listenSec, 0);
        this.ctx.debug(`history: wrote ${writes.length} session(s), ${secs} s in them`, 'history');
      })
      .catch((e: unknown) => {
        this.shiftInFlight(flying, -1);
        this.ctx.debug(`history: could not write — ${String(e)}`, 'history');
      });
    return this.writing;
  }

  /** Add a write's seconds to those in flight, or take them away again once it has finished. */
  private shiftInFlight(secs: ReadonlyMap<string, number>, sign: 1 | -1): void {
    for (const [date, n] of secs) {
      const next = (this.inFlight.get(date) ?? 0) + sign * n;
      if (next > 0.5) this.inFlight.set(date, next);
      else this.inFlight.delete(date);
    }
  }

  private listen(): void {
    const root = this.host.rootEl();
    const doc = root.ownerDocument;
    const win = doc.defaultView ?? window;
    for (const name of INPUT_EVENTS) root.addEventListener(name, this.onInput, { passive: true, capture: true });
    doc.addEventListener('visibilitychange', this.onActiveChange);
    win.addEventListener('focus', this.onActiveChange);
    win.addEventListener('blur', this.onActiveChange);
    this.unlisten.push(() => {
      for (const name of INPUT_EVENTS) root.removeEventListener(name, this.onInput, { capture: true });
      doc.removeEventListener('visibilitychange', this.onActiveChange);
      win.removeEventListener('focus', this.onActiveChange);
      win.removeEventListener('blur', this.onActiveChange);
      if (this.timer !== null) win.clearInterval(this.timer);
      this.timer = null;
    });
  }

  private stopListening(): void {
    for (const undo of this.unlisten) undo();
    this.unlisten = [];
  }
}
