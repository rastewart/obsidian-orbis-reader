// A trial of auto-scroll, on its own branch: two ways for Scrolled mode to move by itself, to compare on each device.
//
// **Smooth** moves the text a little on every frame. **A line at a time** moves it one line and rests, which also lets
// the reader report its place: Foliate does that a quarter of a second after the text stops, so during smooth scrolling
// the place, the progress and the pages read stand still until it ends.
//
// Developer commands only, with no settings and no bar. This file goes when auto-scroll itself is built.

import { Notice, Platform } from 'obsidian';
import { deviceSetting } from './device-settings';
import { readDeviceValue, writeDeviceValue } from './device-store';
import type OrbisReaderPlugin from './main';
import type { OrbisReaderView } from './OrbisReaderView';
import type { ScrolledRenderer } from './reader/scrolled-end';

type Way = 'smooth' | 'lines';
/** Foliate's paginator, with where it has scrolled to in pixels. */
type Renderer = HTMLElement & ScrolledRenderer & { containerPosition: number };

/** Not the reader's measured speed, which paging quickly through a book raises: one started at 566. */
const WPM = { start: 250, step: 50, min: 50, max: 800 };
/** The speed last set, on this device. */
const WPM_KEY = 'orbis-auto-scroll-trial-wpm';
const speedSet = (): number => Number(readDeviceValue(WPM_KEY)) || WPM.start;
/** How long a line takes to move. The rest after it has to be longer than Foliate's 250 ms. */
const LINE_MS = 250;
/** A frame after a pause, such as a window put behind another, moves the text no further than this much time would. */
const LONGEST_FRAME_MS = 100;
/** Longer than this between two frames shows as a jerk. Frames come every 17 ms on most screens. */
const LATE_MS = 25;
/** The touch that ran the command isn't one that stops it. */
const SETTLE_MS = 400;
const STOPS = ['pointerdown', 'touchstart', 'wheel', 'keydown'] as const;

const wordsIn = (doc: Document): number => (doc.body.textContent ?? '').split(/\s+/).filter(Boolean).length;

/** One run, from the command that starts it until something stops it. */
class Run {
  private readonly renderer: Renderer;
  private readonly win: Window;
  private readonly words: number;
  /** Read once: finding it goes through the paragraphs, too slow to do for every line of a long section. */
  private readonly lineHeight: number;
  private readonly started: number;
  /** Where the text should be, which can be between two pixels. */
  private at: number;
  private last = 0;
  private frame = 0;
  private frames = 0;
  private longest = 0;
  private late = 0;
  /** The line being moved: where from, how far and since when. Null while it rests. */
  private line: { from: number; by: number; since: number } | null = null;
  private restUntil = 0;
  /** This device scrolls by whole pixels only, though its screen shows finer steps. An iPhone may. */
  private readonly coarse: boolean;
  private awake: WakeLockSentinel | null = null;
  over = false;

  constructor(
    private readonly view: OrbisReaderView,
    private readonly doc: Document,
    readonly way: Way,
    public wpm: number
  ) {
    this.renderer = view.foliateView?.renderer as Renderer;
    this.win = this.renderer.win;
    this.words = Math.max(1, wordsIn(doc));
    this.at = this.renderer.containerPosition;
    this.coarse = this.scrollsByWholePixels();
    this.lineHeight = this.readLineHeight();
    this.started = this.win.performance.now();
    for (const name of STOPS)
      for (const target of [doc, view.contentEl]) target.addEventListener(name, this.onInput, { capture: true });
    void this.keepAwake();
    const px = (n: number): string => `${Math.round(n * 10) / 10} px`;
    this.log(
      `started, ${this.name()}, ${wpm} words a minute. ${Platform.isMobile ? 'Mobile' : 'Desktop'}` +
        `${Platform.isIosApp ? ' iOS' : ''}${Platform.isAndroidApp ? ' Android' : ''}, ` +
        `${this.win.innerWidth}×${this.win.innerHeight} at ${this.win.devicePixelRatio}, ` +
        `${this.coarse ? 'whole-pixel' : 'fine'} scrolling. Section ${view.currentSectionIndex}: ${this.words} words, ` +
        `${px(this.renderer.viewSize ?? 0)} high, now at ${px(this.at)}. ` +
        `${px(this.speed() * 1000)} a second, lines ${px(this.lineHeight)}`
    );
    this.frame = this.win.requestAnimationFrame(this.step);
  }

  private readonly onInput = () => {
    if (this.win.performance.now() - this.started > SETTLE_MS) this.stop('by you');
  };

  /** In the category for reading speed, which has few other lines. */
  private log(message: string): void {
    this.view.debug(`auto-scroll trial: ${message}`, 'pace');
  }

  private name(): string {
    return this.way === 'smooth' ? 'smooth' : 'one line at a time';
  }

  private scrollsByWholePixels(): boolean {
    const { renderer, at } = this;
    if (this.win.devicePixelRatio <= 1 || (renderer.viewSize ?? 0) <= (renderer.size ?? 0) + 2) return false;
    renderer.containerPosition = Math.max(0, Math.floor(at) - 1) + 0.5;
    const coarse = Number.isInteger(renderer.containerPosition);
    renderer.containerPosition = at;
    return coarse;
  }

  private async keepAwake(): Promise<void> {
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (this.over) void lock.release();
      else this.awake = lock;
    } catch (e) {
      this.log(`the screen could not be kept on: ${String(e)}`);
    }
  }

  /** Pixels a millisecond, by how much of the section's height its words take up. */
  private speed(): number {
    return (((this.renderer.viewSize ?? 0) / this.words) * this.wpm) / 60_000;
  }

  /** The height of a line of the paragraph at the top of the screen. */
  private readLineHeight(): number {
    const shown = [...this.doc.querySelectorAll('p')].find((p) => p.getBoundingClientRect().bottom > this.at);
    const style = this.win.getComputedStyle(shown ?? this.doc.body);
    return Number.parseFloat(style.lineHeight) || Number.parseFloat(style.fontSize) * 1.5;
  }

  private readonly step = (now: number): void => {
    if (this.over) return;
    const { renderer } = this;
    if (!renderer.isConnected || !renderer.scrolled || !renderer.size || this.view.currentSectionDoc() !== this.doc) {
      this.stop('because the page changed');
      return;
    }
    const passed = this.last ? now - this.last : 0;
    this.last = now;
    if (passed) this.frames++;
    if (passed > LATE_MS) this.late++;
    this.longest = Math.max(this.longest, passed);
    const moved = this.way === 'smooth' ? this.smooth(passed) : this.byLine(now);
    if (moved && !this.place()) {
      this.stop('at the end of the section');
      return;
    }
    this.frame = this.win.requestAnimationFrame(this.step);
  };

  private smooth(passed: number): boolean {
    this.at += this.speed() * Math.min(passed, LONGEST_FRAME_MS);
    return passed > 0;
  }

  private byLine(now: number): boolean {
    if (!this.line) {
      this.restUntil ||= now + this.lineHeight / this.speed();
      if (now < this.restUntil) return false;
      const by = this.lineHeight;
      this.line = { from: this.at, by, since: now };
      this.restUntil = now + by / this.speed();
      // The next place reported is no measure of how fast the reader reads.
      this.view.stats.forgetPlace();
    }
    const { from, by, since } = this.line;
    const part = Math.min(1, (now - since) / LINE_MS);
    this.at = from + by * (1 - (1 - part) ** 2);
    if (part === 1) this.line = null;
    return true;
  }

  /** Put the text where it should be. False when the section has no more to scroll. */
  private place(): boolean {
    const { renderer, at } = this;
    renderer.containerPosition = at;
    const left = at - renderer.containerPosition;
    if (left > 2) return false;
    // What the scrolling rounds away is made up by moving the whole page by that part of a pixel.
    if (this.coarse) renderer.style.transform = `translateY(${-left}px)`;
    return true;
  }

  stop(why: string): void {
    if (this.over) return;
    this.over = true;
    this.win.cancelAnimationFrame(this.frame);
    for (const name of STOPS)
      for (const target of [this.doc, this.view.contentEl])
        target.removeEventListener(name, this.onInput, { capture: true });
    this.renderer.style.removeProperty('transform');
    this.view.stats.forgetPlace();
    void this.awake?.release();
    const seconds = (this.last - this.started) / 1000;
    const rate = seconds > 0 ? Math.round(this.frames / seconds) : 0;
    const report = `${rate} frames a second, ${this.late} of ${this.frames} late, longest gap ${Math.round(this.longest)} ms`;
    this.log(
      `stopped ${why} after ${Math.round(seconds)} s, ${this.name()}, ${this.wpm} words a minute. ${report}. ` +
        `Now at ${Math.round(this.at)} px`
    );
    // i18n-audit-disable-next-line -- dev-only trial notice
    new Notice(`Auto-scroll stopped ${why}. ${this.wpm} words a minute, ${report}.`, 10_000);
  }
}

let run: Run | null = null;
let lastWay: Way = 'smooth';

function start(view: OrbisReaderView, way: Way): void {
  const doc = view.currentSectionDoc();
  if (!doc || !(view.foliateView?.renderer as ScrolledRenderer | undefined)?.scrolled) {
    // i18n-audit-disable-next-line -- dev-only trial notice
    new Notice('The auto-scroll trial works in Scrolled mode. Run Toggle scrolled mode first.');
    return;
  }
  const was = run && !run.over ? run : null;
  was?.stop('by you');
  if (was?.way === way) return;
  lastWay = way;
  run = new Run(view, doc, way, speedSet());
}

/** A new speed, for the run going on or, when the command itself stopped it, for one like it. */
function change(view: OrbisReaderView, by: number): void {
  const wpm = Math.min(WPM.max, Math.max(WPM.min, speedSet() + by));
  writeDeviceValue(WPM_KEY, String(wpm));
  // i18n-audit-disable-next-line -- dev-only trial notice
  new Notice(`Auto-scroll: ${wpm} words a minute`);
  if (run && !run.over) run.wpm = wpm;
  else start(view, lastWay);
}

export function addAutoScrollTrial(plugin: OrbisReaderPlugin): void {
  const command = (id: string, name: string, act: (view: OrbisReaderView) => void): void => {
    plugin.addCommand({
      id: `orbis-auto-scroll-trial-${id}`,
      name,
      checkCallback: (checking) => {
        const view = deviceSetting('showDevOptions') ? plugin.getActiveView() : null;
        if (!view?.currentFile) return false;
        if (!checking) act(view);
        return true;
      },
    });
  };
  // i18n-audit-disable-next-line -- dev-only trial command
  command('smooth', 'Auto-scroll trial: smooth (dev)', (view) => start(view, 'smooth'));
  // i18n-audit-disable-next-line -- dev-only trial command
  command('lines', 'Auto-scroll trial: one line at a time (dev)', (view) => start(view, 'lines'));
  // i18n-audit-disable-next-line -- dev-only trial command
  command('faster', 'Auto-scroll trial: faster (dev)', (view) => change(view, WPM.step));
  // i18n-audit-disable-next-line -- dev-only trial command
  command('slower', 'Auto-scroll trial: slower (dev)', (view) => change(view, -WPM.step));
}
