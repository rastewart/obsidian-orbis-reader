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
  countedLately,
  emptyChapterLog,
  mergeLog,
} from '../chapters-read';
import type { MarkedChapter } from '../history-hub';
import { HistoryRecorder, type PageSeen } from '../history-recorder';
import { readBookHistories, readOwnHistory, saveHistorySessions } from '../history-store';
import { type HeardSentence, ListenedText } from '../listened-text';
import {
  END_MIN_MS,
  type HistorySession,
  localDate,
  locsOn,
  type PageLoc,
  pageReadMs,
  type Rollup,
  TICK_MS,
} from '../reading-history';
import { ShortChapters } from '../short-chapters';
import type { SectionTexts } from './location-math';
import type { ReaderContext } from './ReaderContext';
import { type LeftPage, type PageChars, shareToEnd } from './text-end';

/** What the view tells the history about itself. */
interface ReadingHistoryHost {
  /** The switch for the whole capability. */
  enabled(): boolean;
  /** The idle cut-off on this device, in seconds. */
  cutoffSec(): number;
  /** Whether read-aloud is speaking now. */
  isPlaying(): boolean;
  /** The listening speed, 1 for normal. */
  listeningRate(): number;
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
  /** The fewest words a chapter has, 0 for any. */
  chapterMinWords(): number;
  /** The characters and words in each section, empty until the location index is up. */
  sectionTexts(): SectionTexts;
  /** The sessions the reader removed from the book, as `deviceId@start`. */
  removedSessions(): readonly string[];
  /** Remove a session from the book's history on every device, by its key. */
  removeSession(file: TFile, key: string): Promise<void>;
  /** Mark a contents entry as read on a date. Returns whether it was saved. */
  markChapter(file: TFile, href: string, date: string): Promise<boolean>;
  /** Call `fn` whenever chapters are marked in any book. Returns the way to stop. */
  onChaptersMarked(fn: (bookPath: string, marks: readonly MarkedChapter[]) => void): () => void;
  /** Time was counted: the totals across books have moved. */
  counted(): void;
  /** A write finished, with this device's rollup as it now stands. */
  written(rollup: Rollup | null): void;
  /** The character a contents entry starts at, or null until the location index is up. */
  chapterStartChar(href: string): number | null;
  /** The characters in the book, 0 until the location index is up. */
  bookChars(): number;
  /** The text on screen, by its characters, or null where they are not known. */
  pageChars(): PageChars | null;
  /** Where the finish-by goal ends, or the book without one. Null until the location index is up. */
  finishEnd(): { last: number; next: string | null } | null;
  /** The page that holds that end was read, or its last sentence heard. */
  endRead(): void;
  /** The book's time on these dates is written, as it closes or at midnight, for the daily-note line. */
  daysDone(file: TFile, title: string, dates: string[]): void;
}

/** The input that says someone is there. Each only stamps a time, so even a pointer move costs nothing. */
const INPUT_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

/** What marking a chapter did: marked it, took the mark off, or nothing, as it counted lately by itself. */
type ChapterMark = 'marked' | 'unmarked' | 'counted';

/** The chapter on screen, for the command **Mark chapter as read**. */
export interface ActiveChapter {
  label: string;
  /** Mark it as read, or take the mark off. Null when nothing is being counted. */
  mark(): Promise<ChapterMark | null>;
}

/** The page on screen, as the view told it. */
interface Place {
  cfi: string;
  from: number | undefined;
  to: number | undefined;
}

export class ReadingHistory {
  private recorder: HistoryRecorder | null = null;
  private file: TFile | null = null;
  private timer: number | null = null;
  private writing: Promise<void> = Promise.resolve();
  /** Seconds taken from the recorder for writes not yet finished, by date, so the totals don't dip while they run. */
  private inFlight = new Map<string, number>();
  /** What every device read of the book in the last 30 days, for the chapter rule. */
  private log: ChapterLog = emptyChapterLog();
  /** Settles once the log has what the files held. No chapter counts before it, or one could count twice. */
  private seeding: Promise<void> = Promise.resolve();
  private seeded = false;
  /** How long each chapter's end has been on screen, by `href`, while the pages shown hold it. */
  private endShownMs = new Map<string, number>();
  private place: Place | null = null;
  /** The book's chapters, once worked out. None is worked out again, as the location index may not be up yet. */
  private spans: ChapterSpan[] = [];
  /** The minimum length they were worked out by, so a change to the setting works them out again. */
  private spansMin = 0;
  /** What was read of the chapters too short for locations to tell. */
  private short = new ShortChapters();
  /** The dates this book has counted time on since it opened, for the daily-note line. */
  private dates = new Set<string>();
  /** The top and end of the page on screen, as positions in the book, or null where they are not known. */
  private view: { from: number; to: number } | null = null;
  /** The text on screen, and while a page is being left the text on the one after it. */
  private chars: { shown: PageChars | null; next: PageChars | null } = { shown: null, next: null };
  /** The date at the last tick, so midnight is seen. */
  private tickDate = '';
  /** What listening has spoken of the book today, and the day that is. */
  private listened = new ListenedText();
  private listenedDate = '';
  /** Listening reached the finish-by goal's end, or the book's, with the window hidden, where its notice goes unseen. */
  private endHeard = false;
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
    recorder.onRead = (locs) => addLocs(this.log, localDate(Date.now()), locs);
    recorder.onLeft = (page) => this.pageLeft(page);
    this.recorder = recorder;
    this.log = emptyChapterLog();
    this.seeded = false;
    this.endShownMs.clear();
    this.place = null;
    this.spans = [];
    this.short = new ShortChapters();
    this.dates = new Set();
    this.view = null;
    this.chars = { shown: null, next: null };
    this.tickDate = localDate(Date.now());
    this.listened = new ListenedText();
    this.endHeard = false;
    const now = Date.now();
    recorder.start(now, this.inFront(), this.host.isPlaying());
    this.listen();
    this.unlisten.push(this.host.onChaptersMarked((path, marks) => path === file.path && this.marked(marks)));
    for (const doc of this.host.loadedDocs()) this.sectionLoaded(doc);
    const win = this.host.rootEl().ownerDocument.defaultView ?? window;
    this.timer = win.setInterval(() => this.tick(), TICK_MS);
    this.ctx.debug(`history: counting ${file.path}, cut-off ${this.host.cutoffSec()} s`, 'history');
    this.seeding = this.seed(recorder, file, now);
    await this.seeding;
  }

  /** Read the locations already counted today, so a reload does not count them again, and every device's last 30 days. */
  private async seed(recorder: HistoryRecorder, file: TFile, now: number): Promise<void> {
    const [held, all] = await Promise.all([
      readOwnHistory(this.ctx.app, file.path).catch(() => null),
      readBookHistories(this.ctx.app, file.path).catch(() => []),
    ]);
    if (this.recorder !== recorder) return;
    recorder.seedLocs(localDate(now), locsOn(held, localDate(now)));
    mergeLog(this.log, chapterLog(all, this.host.removedSessions(), chapterLogSince(localDate(now))));
    this.seeded = true;
    this.countChapters();
  }

  /** The book's chapters, from its contents and the location index. Empty until the index is up. */
  chapters(): ChapterSpan[] {
    const min = this.host.chapterMinWords();
    if (this.spans.length && this.spansMin === min) return this.spans;
    // A change applies from now on, so what was read before it counts no chapter that has only now become one.
    if (this.spansMin !== min) this.short = new ShortChapters();
    const text = {
      ...this.host.sectionTexts(),
      startChar: (href: string) => this.host.chapterStartChar(href),
      totalLocs: this.ctx.lastLocation?.total ?? 0,
    };
    this.spans = chapterSpans(this.host.tocItems(), text, min);
    this.spansMin = min;
    return this.spans;
  }

  /**
   * A page was left, or put away with the pane. Each chapter whose text ends on it has had its end reached, once that
   * end was on screen for half a second: the chapter rule's 80% is what says the chapter was read. Then any chapter that
   * now counts does.
   *
   * The finish-by goal's end, or the book's, needs the page read up to there, since nothing else says it was. It waits
   * for the page to be left, as its notice would go unseen with the pane put away. So the page's whole time counts
   * here, or a last page read in the evening and left the next morning would never be told.
   */
  private pageLeft(page: PageSeen): void {
    const recorder = this.recorder;
    if (!recorder || !page.locs.length) return;
    const left = { locs: page.locs, chars: this.chars.shown, next: this.chars.next };
    const shareTo = (end: { last: number; next: string | null }) => this.shareTo(left, end);
    const now = Date.now();
    // Before the text is noted, as a change to the minimum length clears what was noted before it.
    const spans = this.chapters();
    if (page.seenMs >= pageReadMs(page.words)) this.short.textRead(left.chars);
    const shown = new Map<string, number>();
    for (const span of spans) {
      if (shareTo(span) === null) continue;
      const ms = (this.endShownMs.get(span.href) ?? 0) + page.shownMs;
      shown.set(span.href, ms);
      if (ms >= END_MIN_MS) this.endShown(recorder, now, span);
    }
    this.shortEnds(recorder, now);
    this.countChapters();
    if (page.putAway) return;
    this.endShownMs = shown;
    const end = this.host.finishEnd();
    const share = end && shareTo(end);
    if (share !== null && page.wholeMs >= pageReadMs(page.words * share)) this.host.endRead();
  }

  /** The characters in a location, 0 until the location index is up. */
  private locChars(): number {
    return this.host.bookChars() / Math.max(1, this.ctx.lastLocation?.total ?? 1);
  }

  /** How much of some text is before an end that it holds, or null when it doesn't hold it. See `shareToEnd`. */
  private shareTo(left: LeftPage, { last, next }: { last: number; next: string | null }): number | null {
    const char = next === null ? this.host.bookChars() || null : this.host.chapterStartChar(next);
    return shareToEnd(left, { last, char, ofBook: next === null }, this.locChars());
  }

  /** The player is at a new sentence. `chars` finds its text, or null where the characters aren't known. */
  sentenceAt(chars: () => PageChars | null): void {
    if (!this.recorder) return;
    this.newListeningDay();
    this.heard(this.listened.sentenceAt(Date.now(), chars(), this.host.isPlaying(), this.host.listeningRate()));
  }

  /** Playback started or stopped. */
  playingChanged(): void {
    if (!this.recorder) return;
    this.newListeningDay();
    this.heard(this.listened.setPlaying(Date.now(), this.host.isPlaying(), this.host.listeningRate()));
  }

  /** The same text counts again on a new day, so what was heard the day before is forgotten. */
  private newListeningDay(): void {
    const today = localDate(Date.now());
    if (this.listenedDate !== today) this.listened.reset();
    this.listenedDate = today;
  }

  /**
   * A sentence was heard. Its locations count once half of their text was, wherever the page is, and a chapter's end
   * is reached when the sentence that ends it was heard. **On screen or not, a location counts once a day**, so
   * listening with the text in view counts nothing twice.
   */
  private heard(sentence: HeardSentence | null): void {
    const recorder = this.recorder;
    if (!recorder || !sentence) return;
    const { chars, next } = sentence;
    const now = Date.now();
    const spans = this.chapters();
    // Not the short ones, which don't go by locations: a heading heard would count the whole location it's in.
    const cuts = spans.filter((s) => !s.short).flatMap((s) => [s.from, s.to]);
    const locs = this.listened.locsHeard(chars, this.locChars(), cuts);
    recorder.heard(
      now,
      locs.map((loc) => ({ loc, words: this.host.locWords(loc) })),
      this.host.isPlaying()
    );
    const left = { locs: [], chars, next };
    this.short.textRead(chars);
    for (const span of spans) if (this.shareTo(left, span) !== null) this.endShown(recorder, now, span);
    this.shortEnds(recorder, now);
    this.countChapters();
    const end = this.host.finishEnd();
    if (end && this.shareTo(left, end) !== null) this.endHeard = true;
    this.tellEndHeard();
    if (recorder.due()) void this.write();
  }

  /** Say that listening reached the end, once the window can show its notice. */
  private tellEndHeard(closing = false): void {
    const hidden = this.host.rootEl().ownerDocument.visibilityState === 'hidden';
    if (!this.endHeard || (hidden && !closing)) return;
    this.endHeard = false;
    this.host.endRead();
  }

  /** A chapter's last words were on screen or heard. That reaches its end, unless it's too short for locations. */
  private endShown(recorder: HistoryRecorder, now: number, span: ChapterSpan): void {
    if (span.short) this.short.endShown(span.href);
    else this.endReached(recorder, now, span.href);
  }

  /** Reach the end of each short chapter whose text was read too. */
  private shortEnds(recorder: HistoryRecorder, now: number): void {
    const reached = this.short.takeReached(this.chapters(), this.host.sectionTexts());
    for (const href of reached) this.endReached(recorder, now, href);
  }

  /** A chapter's end was reached. Kept once a day, so the rest of the chapter can be read later, on any device. */
  private endReached(recorder: HistoryRecorder, now: number, href: string): void {
    const today = localDate(now);
    if (this.log.ended.get(href) === today) return;
    this.log.ended.set(href, today);
    recorder.endReached(now, href);
    this.ctx.debug(`history: reached the end of ${href}`, 'history');
  }

  /** Count each chapter that `chapterDone` says is read. One that counts is written now, so its goal can be met. */
  private countChapters(): void {
    const recorder = this.recorder;
    if (!recorder || !this.seeded) return;
    this.dropRemovedMarks();
    const now = Date.now();
    const today = localDate(now);
    let counted = 0;
    for (const span of this.chapters()) {
      if (!chapterDone(span, this.log, today, (l) => this.host.locWords(l))) continue;
      recorder.chapterRead(now, span.href);
      this.log.counted.set(span.href, today);
      counted++;
    }
    if (counted) {
      this.ctx.debug(`history: ${counted} chapter(s) read`, 'history');
      void this.write();
    }
  }

  /** Chapters of this book were marked, here or in its reading data, so none of them counts again by itself. */
  private marked(marks: readonly MarkedChapter[]): void {
    for (const { href, date, key } of marks) {
      if ((this.log.marks.get(href)?.date ?? '') <= date) this.log.marks.set(href, { date, key });
    }
  }

  /** Forget the marks the reader has taken off, wherever that was done, so those chapters can count by themselves. */
  private dropRemovedMarks(): void {
    const removed = this.host.removedSessions();
    for (const [href, { key }] of this.log.marks) if (removed.includes(key)) this.log.marks.delete(href);
  }

  /**
   * Mark a contents entry as read today, whatever was read of it, or take the mark off one marked in the last 7 days.
   * One that counted by itself in them is left as it is. **A mark is an entry of its own in the history file**, with
   * no time or words, so taking it off is removing that entry, as **Remove** in the reading data does, on any device.
   */
  async markChapter(href: string): Promise<ChapterMark | null> {
    const recorder = this.recorder;
    const file = this.file;
    if (!recorder || !file || !href) return null;
    await this.seeding;
    if (this.recorder !== recorder) return null;
    this.dropRemovedMarks();
    const today = localDate(Date.now());
    const lately = countedLately(this.log, href, today);
    const mark = this.log.marks.get(href);
    if (lately && !mark) return 'counted';
    if (lately && mark) {
      this.log.marks.delete(href);
      await this.writing;
      await this.host.removeSession(file, mark.key);
      return 'unmarked';
    }
    return (await this.host.markChapter(file, href, today)) ? 'marked' : null;
  }

  /** Stop counting and write what is left, as the book closes or the switch goes off. */
  close(): Promise<void> {
    const recorder = this.recorder;
    if (!recorder) return this.writing;
    this.heard(this.listened.setPlaying(Date.now(), false, this.host.listeningRate()));
    this.tellEndHeard(true);
    recorder.stop(Date.now(), this.host.isPlaying());
    const done = this.write();
    this.dayDone(done, [...this.dates]);
    this.stopListening();
    this.recorder = null;
    this.file = null;
    return done;
  }

  /** Someone is reading with nothing to touch, as while auto-scroll plays. */
  stillReading(): void {
    this.onInput();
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
    this.place = { cfi, from, to };
    const before = this.view;
    const { locs, words } = this.pageAt(top, this.place);
    this.chars.next = this.host.pageChars();
    this.recorder.pageShown(Date.now(), locs, words, this.sharedWords(before, this.view));
    this.chars = { shown: this.chars.next, next: null };
  }

  /**
   * The location index came up. The page on screen was shown without its locations, so it's given them, and keeps the
   * time it has been seen. Chapters are known from now too, so any read already on another device counts.
   */
  indexReady(): void {
    if (!this.recorder) return;
    const top = this.place && this.host.locForCfi(this.place.cfi);
    if (this.place && top !== null) {
      const { locs, words } = this.pageAt(top, this.place);
      this.chars.shown = this.host.pageChars();
      this.recorder.pageKnown(locs, words);
    }
    this.countChapters();
  }

  /** The locations and words of the page at a place, whose view becomes the one on screen. */
  private pageAt(top: number, { cfi, from, to }: Place): { locs: PageLoc[]; words: number } {
    const locs = this.pageLocs(cfi, top);
    const shown = from != null && to != null ? this.host.wordsBetween(from, to) : 0;
    this.view = shown && from != null && to != null ? { from, to } : null;
    return { locs, words: shown || locs.reduce((n, l) => n + l.words, 0) };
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
    const active = this.inFront();
    recorder.setActive(now, active, this.host.isPlaying());
    this.tellEndHeard();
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

  /** Visible, and on a desktop the window has focus and the pane is the active one. Time counts only while it is. */
  inFront(): boolean {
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
    recorder.setActive(now, this.inFront(), this.host.isPlaying());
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
    return this.save(file, writes, flying);
  }

  /** Write sessions to the book's history file. `flying` is the seconds in them that the totals don't have yet. */
  private save(
    file: TFile,
    writes: { date: string; session: HistorySession }[],
    flying: ReadonlyMap<string, number> = new Map()
  ): Promise<void> {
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
