// How auto-scroll moves the text: at the speed asked for, giving way to whatever else scrolls it, and ending where it
// should. The page is a stand-in for foliate's; the real one is in e2e/tests/auto-scroll.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type MayGoOn, type ScrollingRenderer, TextMover } from '../reader/text-mover';

const SCREEN = 600;
/** 1,000 words in 3,000 px is 3 px a word, so 200 words a minute is 10 px a second. */
const HEIGHT = 3000;
const WORDS = 1000;

interface Page {
  renderer: ScrollingRenderer;
  scrolled: boolean;
  at: number;
  height: number;
  /** The furthest it scrolls, if that isn't the end of the section. */
  end: number | null;
  turns: number;
}

function page(opts: { wholePixels?: boolean; vertical?: boolean } = {}): Page {
  const el = document.createElement('div');
  document.body.append(el);
  const state = { scrolled: true, at: 0, height: HEIGHT, end: null as number | null, turns: 0 };
  Object.defineProperties(el, {
    win: { value: window },
    scrolled: { get: () => state.scrolled },
    scrollProp: { value: opts.vertical ? 'scrollLeft' : 'scrollTop' },
    size: { value: SCREEN },
    viewSize: { get: () => state.height },
    start: { get: () => Math.abs(state.at) },
    containerPosition: {
      get: () => state.at,
      set: (to: number) => {
        const end = state.end ?? state.height - SCREEN;
        const inside = opts.vertical ? Math.max(-end, Math.min(0, to)) : Math.max(0, Math.min(end, to));
        state.at = opts.wholePixels ? Math.trunc(inside) : inside;
      },
    },
    next: {
      value: async () => {
        state.turns++;
      },
    },
  });
  return Object.assign(state, { renderer: el as unknown as ScrollingRenderer });
}

describe('moving the text', () => {
  let ended: string[];
  let screenMs: number;
  let furthest: number | undefined;
  let reports: number;
  let wpm: number;
  let pace: number;
  let unread: number | undefined;
  let mayGoOn: MayGoOn;
  let mover: TextMover;
  const play = (p: Page): void => {
    const calls = {
      wpm: () => wpm,
      pace: () => pace,
      unread: () => unread,
      mayGoOn: () => mayGoOn,
      reported: () => reports++,
      furthest: () => furthest,
      ended: (why: string, ms: number) => {
        ended.push(why);
        screenMs = ms;
      },
    };
    mover = new TextMover(p.renderer, document, calls);
  };
  const seconds = (n: number) => vi.advanceTimersByTime(n * 1000);

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'],
    });
    ended = [];
    furthest = undefined;
    reports = 0;
    wpm = 200;
    pace = 1;
    unread = undefined;
    mayGoOn = 'yes';
    document.body.replaceChildren();
    const p = document.createElement('p');
    p.textContent = 'word '.repeat(WORDS);
    p.style.lineHeight = '24px';
    document.body.append(p);
  });
  afterEach(() => {
    mover.stop();
    document.getSelection()?.removeAllRanges();
    vi.useRealTimers();
  });

  it('goes at the speed asked for, and at a new one from the next frame', () => {
    const p = page();
    play(p);
    seconds(10);
    expect(p.at).toBeCloseTo(100, -1);
    wpm = 400;
    const from = p.at;
    seconds(10);
    expect(p.at - from).toBeCloseTo(200, -1);
  });

  it('goes slower by the share that the reading ruler takes, and leaves only its lines to read at the end', () => {
    pace = 0.5;
    unread = 100;
    const p = page();
    play(p);
    seconds(10);
    expect(p.at).toBeCloseTo(50, -1);
    pace = 1;
    seconds(600);
    expect(ended).toEqual(['end']);
    expect(screenMs).toBeCloseTo(10_000, -2);
  });

  it('goes the other way in a book set in vertical lines', () => {
    const p = page({ vertical: true });
    play(p);
    seconds(10);
    expect(p.at).toBeCloseTo(-100, -1);
  });

  it('waits for a finger, then goes on from where the text was dragged to', () => {
    const p = page();
    play(p);
    seconds(1);
    mover.hold(true);
    p.at = 500;
    seconds(5);
    expect(p.at).toBe(500);
    mover.hold(false);
    seconds(2);
    expect(p.at).toBeGreaterThan(510);
    expect(p.at).toBeLessThan(521);
  });

  it('leaves the text alone between two swipes', () => {
    const p = page();
    play(p);
    for (let i = 1; i <= 5; i++) {
      mover.hold(true);
      p.at = i * 100;
      seconds(0.15);
      mover.hold(false);
      seconds(0.45);
      expect(p.at).toBe(i * 100);
    }
  });

  it('leaves the text to anything else that scrolls it until it is still', () => {
    const p = page();
    play(p);
    seconds(1);
    for (let i = 1; i <= 10; i++) {
      p.at = 1000 - i * 20;
      seconds(0.1);
      expect(p.at).toBe(1000 - i * 20);
    }
    seconds(2);
    expect(p.at).toBeGreaterThan(810);
    expect(p.at).toBeLessThan(821);
  });

  it('ends once the end of the section is in view, and says how long that screen takes to read', () => {
    const p = page();
    p.at = HEIGHT - SCREEN - 10;
    play(p);
    seconds(0.9);
    expect(ended).toEqual([]);
    seconds(1);
    expect(p.at).toBe(HEIGHT - SCREEN);
    expect(ended).toEqual(['end']);
    // A screen of 600 px, at 10 px a second.
    expect(screenMs).toBeCloseTo(60_000, -2);
  });

  it('goes on past the section to the end of the button after it', () => {
    const p = page();
    p.end = furthest = HEIGHT - SCREEN + 60;
    p.at = HEIGHT - SCREEN;
    play(p);
    seconds(5);
    expect(ended).toEqual([]);
    seconds(2);
    expect(p.at).toBe(furthest);
    expect(ended).toEqual(['end']);
  });

  it('goes on when a section that has just opened gets taller, as its pictures load', () => {
    const p = page();
    p.height = SCREEN;
    play(p);
    seconds(0.2);
    p.height = HEIGHT;
    seconds(5);
    expect(ended).toEqual([]);
    expect(p.at).toBeGreaterThan(40);
  });

  it('does not take a screen that scrolls by parts of a pixel for an iPhone, at the end of a section', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    try {
      const p = page();
      p.at = HEIGHT - SCREEN;
      play(p);
      seconds(0.2);
      expect(p.renderer.style.transform).toBe('');
      expect(p.at).toBe(HEIGHT - SCREEN);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('reports the place every few seconds, by a turn of the page only while there is text to come', () => {
    const p = page();
    play(p);
    seconds(10);
    expect(p.turns).toBe(3);
    expect(reports).toBe(3);
    // 50 px of button to come, but the section's end is in view.
    p.end = furthest = HEIGHT - SCREEN + 100;
    p.at = HEIGHT - SCREEN + 50;
    seconds(4);
    expect(p.turns).toBe(3);
    expect(reports).toBe(5);
  });

  it('ends when words are selected, when the book is covered and when the section is gone', () => {
    const selected = page();
    play(selected);
    seconds(1);
    document.getSelection()?.selectAllChildren(document.body);
    seconds(0.1);
    expect(ended).toEqual(['selection']);
    document.getSelection()?.removeAllRanges();

    play(page());
    mayGoOn = 'no';
    seconds(0.5);
    expect(ended).toEqual(['selection', 'stopped']);
    mayGoOn = 'yes';

    const gone = page();
    play(gone);
    gone.renderer.remove();
    seconds(0.1);
    expect(ended).toEqual(['selection', 'stopped', 'left']);
  });

  it('ends when the book has closed, which has no height to ask for', () => {
    const closed = page();
    play(closed);
    seconds(1);
    closed.renderer.remove();
    Object.defineProperty(closed, 'height', {
      get: () => {
        throw new TypeError('the view is gone');
      },
    });
    seconds(0.1);
    expect(ended).toEqual(['left']);
  });

  it('waits while the command palette is open and goes on from the same place', () => {
    const p = page();
    play(p);
    seconds(10);
    mayGoOn = 'wait';
    seconds(0.5);
    const { at } = p;
    seconds(30);
    expect(p.at).toBe(at);
    expect(ended).toEqual([]);
    mayGoOn = 'yes';
    seconds(10);
    expect(p.at - at).toBeGreaterThan(90);
    expect(p.at - at).toBeLessThan(101);
  });

  it('does not move before the palette that started it has gone', () => {
    mayGoOn = 'wait';
    const p = page();
    play(p);
    const { at } = p;
    seconds(0.2);
    expect(p.at).toBe(at);
    seconds(0.2);
    expect(p.at).toBe(at);
    mayGoOn = 'yes';
    seconds(10);
    expect(p.at - at).toBeGreaterThan(90);
    expect(ended).toEqual([]);
  });

  it('stops when it has waited for a minute, counted from the last time it went on', () => {
    const p = page();
    play(p);
    for (let i = 0; i < 2; i++) {
      mayGoOn = 'wait';
      seconds(40);
      mayGoOn = 'yes';
      seconds(1);
    }
    expect(ended).toEqual([]);
    mayGoOn = 'wait';
    seconds(61);
    expect(ended).toEqual(['stopped']);
  });

  it('waits out the frame in which a change of font is taken up', () => {
    const p = page();
    play(p);
    seconds(1);
    p.scrolled = false;
    const from = p.at;
    seconds(1);
    expect(p.at).toBe(from);
    p.scrolled = true;
    seconds(1);
    expect(p.at).toBeGreaterThan(from);
    expect(ended).toEqual([]);
  });

  it('moves the page by the part of a pixel the device would not scroll', () => {
    vi.stubGlobal('devicePixelRatio', 3);
    try {
      const p = page({ wholePixels: true });
      play(p);
      let shifted = 0;
      for (let i = 0; i < 60; i++) {
        vi.advanceTimersByTime(16);
        const by = Number(/translateY\(-([\d.]+)px\)/.exec(p.renderer.style.transform)?.[1] ?? 0);
        expect(by).toBeLessThan(1);
        if (by > 0) shifted++;
      }
      expect(p.at).toBeGreaterThan(5);
      expect(shifted).toBeGreaterThan(40);
      // An iPhone drops a drag when the shift is taken off under the finger, so nothing about the page may change.
      const { transform } = p.renderer.style;
      expect(transform).not.toBe('');
      mover.hold(true);
      for (let i = 1; i <= 10; i++) {
        p.at += 20;
        vi.advanceTimersByTime(16);
        expect(p.renderer.style.transform).toBe(transform);
      }
      mover.hold(false);
      vi.advanceTimersByTime(500);
      expect(p.renderer.style.transform).toBe(transform);
      const from = p.at;
      vi.advanceTimersByTime(500);
      expect(p.at).toBeGreaterThan(from);
      mover.stop();
      expect(p.renderer.style.transform).toBe('');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
