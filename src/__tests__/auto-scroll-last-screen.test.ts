// At the end of a section auto-scroll pauses, and its Play button becomes Next section. While that screen is read, the
// device's screen stays on and reading time goes on, though nobody touches it.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReaderContext } from '../reader/ReaderContext';
import { augmentDom } from './dom-augment';

type Made = { doc: Document; end: (why: string, screenMs: number) => void };
const made: Made[] = [];
vi.mock('../reader/text-mover', () => ({
  atSectionEnd: (r: { atEnd: boolean }) => r.atEnd,
  TextMover: class {
    stop = () => undefined;
    constructor(_renderer: unknown, doc: Document, calls: { ended: Made['end'] }) {
      made.push({ doc, end: calls.ended });
    }
  },
}));
const bar = { open: true };
vi.mock('../reader/SecondaryBar', () => ({
  SecondaryBar: class {
    constructor(
      _ctx: unknown,
      _registry: unknown,
      private readonly opts: { onClose: () => void }
    ) {}
    build = (container: HTMLElement) => container.appendChild(document.createElement('div'));
    isOpen = () => bar.open;
    close = () => {
      bar.open = false;
      this.opts.onClose();
    };
    dispose = () => undefined;
  },
}));
const keepOn = vi.fn();
vi.mock('../reader/screen-lock', () => ({
  ScreenLock: class {
    keepOn = keepOn;
  },
}));

augmentDom();
const { AutoScroll } = await import('../reader/AutoScroll');

describe('the end of a section', () => {
  let section: Document;
  let renderer: HTMLElement & { start: number; scrolled: boolean; atEnd: boolean };
  let auto: InstanceType<typeof AutoScroll>;
  let goesOn: boolean;
  let covered: boolean;
  const next = vi.fn();
  const putAway = vi.fn();
  const stillReading = vi.fn();
  const rulerFollows = vi.fn();
  const space = async () => {
    auto.playKey({ key: ' ', repeat: false });
    await vi.advanceTimersByTimeAsync(0);
  };
  const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);
  const button = () => document.querySelector('button')?.getAttribute('aria-label');
  const scrollTo = (atEnd: boolean) => {
    renderer.atEnd = atEnd;
    renderer.dispatchEvent(new Event('scroll'));
  };

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['performance', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    vi.clearAllMocks();
    document.body.replaceChildren();
    made.length = 0;
    bar.open = goesOn = true;
    covered = false;
    section = document.implementation.createHTMLDocument();
    renderer = Object.assign(document.createElement('div'), { start: 900, scrolled: true, atEnd: false });
    next.mockImplementation(async () => {
      section = document.implementation.createHTMLDocument();
      scrollTo(false);
    });
    const ctx = {
      foliateView: { renderer, next },
      contentEl: document.body.appendChild(document.createElement('div')),
      clearSelection: () => false,
      currentSectionIndex: 1,
      debug: () => undefined,
    } as unknown as ReaderContext;
    auto = new AutoScroll(ctx, {} as never, {
      ruler: { pace: () => 1, unread: () => undefined, refresh: rulerFollows },
      nextSection: { goesOn: () => goesOn, furthest: () => undefined, isAt: () => false },
      currentSectionDoc: () => section,
      covered: () => covered,
      inFront: () => true,
      stillReading,
      focusReader: () => undefined,
      putAway,
    });
    auto.buildBar(document.body);
    auto.follow(renderer);
  });

  afterEach(() => {
    auto.dispose();
    vi.useRealTimers();
  });

  /** Plays until the text stops at the end, with a screen that takes 30 seconds to read. */
  const playToEnd = async () => {
    await space();
    renderer.atEnd = true;
    made[0].end('end', 30_000);
  };

  it('is on the Play button while it is in view, however it got there', () => {
    expect(button()).toBe('Play');
    scrollTo(true);
    expect(button()).toBe('Next section');
    scrollTo(false);
    expect(button()).toBe('Play');
    renderer.atEnd = true;
    renderer.dispatchEvent(new Event('relocate')); // a new layout, or a section that fits on the screen
    expect(button()).toBe('Next section');
  });

  it('pauses there, and one press goes on to the next section and moves it', async () => {
    await playToEnd();
    expect(auto.isPlaying()).toBe(false);
    expect(button()).toBe('Next section');
    expect(next).not.toHaveBeenCalled();

    await seconds(1);
    await space();
    expect(next).toHaveBeenCalledTimes(1);
    expect(auto.isPlaying()).toBe(true);
    expect(made.at(-1)?.doc).toBe(section);
    expect(button()).toBe('Pause');
  });

  it('tells the reading ruler when the text starts to move and when it is still', async () => {
    await space();
    expect(rulerFollows).toHaveBeenCalledTimes(1);
    await space();
    expect(rulerFollows).toHaveBeenCalledTimes(2);
  });

  it('does not take a press meant to pause the text for one to go on', async () => {
    await playToEnd();
    await seconds(0.3);
    await space();
    expect(next).not.toHaveBeenCalled();
    expect(auto.isPlaying()).toBe(false);
  });

  it('goes on from the button under the text, also while the text moves, and only with the bar open', async () => {
    await space();
    renderer.atEnd = true;
    expect(auto.goesToNext()).toBe(true);
    await seconds(0);
    expect(next).toHaveBeenCalledTimes(1);
    expect(auto.isPlaying()).toBe(true);

    auto.close();
    expect(auto.goesToNext()).toBe(false);
    await seconds(0);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('keeps the screen on and counts as reading for the time the last screen takes', async () => {
    await playToEnd();
    expect(keepOn).toHaveBeenLastCalledWith(true);
    await seconds(28);
    expect(keepOn).toHaveBeenLastCalledWith(true);
    expect(stillReading).toHaveBeenCalledTimes(9);
    await seconds(5);
    expect(keepOn).toHaveBeenLastCalledWith(false);
    await seconds(60);
    expect(stillReading).toHaveBeenCalledTimes(9);
  });

  it.each([
    ['the bar closes', () => auto.close()],
    ['another section opens', () => renderer.dispatchEvent(new Event('load'))],
    [
      'something covers the book',
      () => {
        covered = true;
      },
    ],
  ])('stops doing that when %s', async (_, happens) => {
    await playToEnd();
    happens();
    await seconds(3);
    expect(keepOn).toHaveBeenLastCalledWith(false);
    expect(stillReading).not.toHaveBeenCalled();
  });

  it('does not do that when something else paused it', async () => {
    await space();
    made[0].end('selection', 30_000);
    await seconds(10);
    expect(keepOn).toHaveBeenLastCalledWith(false);
    expect(stillReading).not.toHaveBeenCalled();
  });

  it('stays on Play at the end of the book, which only says so', async () => {
    goesOn = false;
    scrollTo(true);
    expect(button()).toBe('Play');
    await space();
    expect(next).not.toHaveBeenCalled();
    expect(auto.isPlaying()).toBe(false);
  });

  it('pauses and has the place saved when the app is put away', async () => {
    await space();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(auto.isPlaying()).toBe(false);
    expect(putAway).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(putAway).toHaveBeenCalledTimes(1);
  });
});
