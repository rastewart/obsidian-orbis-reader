// How auto-scroll moves the text: at the speed asked for, giving way to whatever else scrolls it, and ending where it
// should. The page is a stand-in for foliate's; the real one is in e2e/tests/auto-scroll.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type ScrollingRenderer, TextMover } from '../reader/text-mover';

const SCREEN = 600;
/** 1,000 words in 3,000 px is 3 px a word, so 200 words a minute is 10 px a second. */
const HEIGHT = 3000;
const WORDS = 1000;

interface Page {
  renderer: ScrollingRenderer;
  scrolled: boolean;
  at: number;
  height: number;
  turns: number;
}

function page(opts: { wholePixels?: boolean; vertical?: boolean } = {}): Page {
  const el = document.createElement('div');
  document.body.append(el);
  const state = { scrolled: true, at: 0, height: HEIGHT, turns: 0 };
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
        const end = state.height - SCREEN;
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
  let reports: number;
  let wpm: number;
  let mayGoOn: boolean;
  let mover: TextMover;
  const play = (p: Page, past?: number): void => {
    const calls = {
      wpm: () => wpm,
      mayGoOn: () => mayGoOn,
      reported: () => reports++,
      ended: (why: string) => ended.push(why),
    };
    mover = new TextMover(p.renderer, document, calls, past);
  };
  const seconds = (n: number) => vi.advanceTimersByTime(n * 1000);

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'setTimeout', 'clearTimeout', 'Date'],
    });
    ended = [];
    reports = 0;
    wpm = 200;
    mayGoOn = true;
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

  it('gives the last screen time to be read before it ends', () => {
    const p = page();
    p.at = HEIGHT - SCREEN - 10;
    play(p);
    seconds(5);
    expect(p.at).toBe(HEIGHT - SCREEN);
    expect(ended).toEqual([]);
    // A screen of 600 px, at 10 px a second.
    seconds(54);
    expect(ended).toEqual([]);
    seconds(5);
    expect(ended).toEqual(['end']);
  });

  it('goes on with what was left of the last screen after a pause', () => {
    const p = page();
    p.at = HEIGHT - SCREEN;
    play(p);
    seconds(40);
    mover.stop();
    expect(mover.pastEnd).toBeGreaterThan(390);
    expect(mover.pastEnd).toBeLessThan(401);
    play(p, mover.pastEnd);
    seconds(19);
    expect(ended).toEqual([]);
    expect(p.at).toBe(HEIGHT - SCREEN);
    seconds(3);
    expect(ended).toEqual(['end']);
  });

  it('does not take a screen that scrolls by parts of a pixel for an iPhone, on the last screen after a pause', () => {
    vi.stubGlobal('devicePixelRatio', 2);
    try {
      const p = page();
      p.at = HEIGHT - SCREEN;
      play(p, 200);
      seconds(1);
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
    p.at = HEIGHT - SCREEN;
    seconds(7);
    expect(p.turns).toBe(3);
    expect(reports).toBeGreaterThan(4);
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
    mayGoOn = false;
    seconds(0.5);
    expect(ended).toEqual(['selection', 'stopped']);
    mayGoOn = true;

    const gone = page();
    play(gone);
    gone.renderer.remove();
    seconds(0.1);
    expect(ended).toEqual(['selection', 'stopped', 'left']);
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
