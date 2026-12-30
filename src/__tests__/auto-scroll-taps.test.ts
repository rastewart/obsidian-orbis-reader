// While auto-scroll plays, a tap pauses it and nothing else hears it, and a drag doesn't pause it. In Scrolled mode the
// section goes with the finger, so a drag ends where it began by the section's own coordinates.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReaderContext } from '../reader/ReaderContext';
import { augmentDom } from './dom-augment';

const mover = { hold: vi.fn(), stop: vi.fn() };
vi.mock('../reader/text-mover', () => ({
  atSectionEnd: () => false,
  TextMover: class {
    hold = mover.hold;
    stop = mover.stop;
  },
}));
vi.mock('../reader/SecondaryBar', () => ({
  SecondaryBar: class {
    build = (container: HTMLElement) => container.appendChild(document.createElement('div'));
    isOpen = () => true;
  },
}));

augmentDom();
const { AutoScroll } = await import('../reader/AutoScroll');

type Point = { screenX: number; screenY: number; clientX: number; clientY: number };

describe('a finger on the page while auto-scroll plays', () => {
  let section: HTMLElement;
  let renderer: { start: number; scrolled: boolean };
  let auto: InstanceType<typeof AutoScroll>;
  const heard = vi.fn();
  const isAt = vi.fn();

  const touch = (type: string, at: Point, down: boolean): Event => {
    const e = new Event(type, { cancelable: true, bubbles: true });
    Object.assign(e, { touches: down ? [at] : [], changedTouches: [at] });
    section.dispatchEvent(e);
    return e;
  };
  const point = (screenY: number, clientY: number): Point => ({ screenX: 100, screenY, clientX: 100, clientY });

  beforeEach(async () => {
    vi.clearAllMocks();
    isAt.mockReturnValue(false);
    document.body.replaceChildren();
    section = document.body.appendChild(document.createElement('div'));
    const inSection = section.appendChild(document.createElement('p'));
    renderer = { start: 500, scrolled: true };
    const ctx = {
      foliateView: { renderer },
      contentEl: document.createElement('div'),
      clearSelection: () => false,
      currentSectionIndex: 1,
      debug: () => undefined,
    } as unknown as ReaderContext;
    auto = new AutoScroll(ctx, {} as never, {
      ruler: { pace: () => 1, unread: () => undefined, refresh: () => undefined },
      nextSection: { goesOn: () => true, furthest: () => undefined, isAt },
      currentSectionDoc: () => document,
      covered: () => false,
      inFront: () => true,
      stillReading: () => undefined,
      focusReader: () => undefined,
      putAway: () => undefined,
    });
    auto.buildBar(document.body);
    auto.listenTo(section);
    inSection.addEventListener('touchend', heard);
    auto.playKey({ key: ' ', repeat: false });
    await Promise.resolve();
    expect(auto.isPlaying()).toBe(true);
    section = inSection;
  });

  it('pauses it with a tap, which nothing else hears', () => {
    touch('touchstart', point(300, 800), true);
    expect(mover.hold).toHaveBeenLastCalledWith(true);
    const up = touch('touchend', point(302, 802), false);
    expect(auto.isPlaying()).toBe(false);
    expect(up.defaultPrevented).toBe(true);
    expect(heard).not.toHaveBeenCalled();
  });

  it('leaves a tap and a click on the Next section button to the button', () => {
    isAt.mockReturnValue(true);
    touch('touchstart', point(300, 800), true);
    expect(touch('touchend', point(300, 800), false).defaultPrevented).toBe(false);
    const clicked = vi.fn();
    section.addEventListener('click', clicked);
    section.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(clicked).toHaveBeenCalledTimes(1);
    expect(auto.isPlaying()).toBe(true);
    expect(mover.hold).toHaveBeenLastCalledWith(false);
  });

  it('does not pause it with a drag that the text followed, though the finger is where it was in the section', () => {
    touch('touchstart', point(300, 800), true);
    renderer.start = 420;
    touch('touchend', point(380, 800), false);
    expect(auto.isPlaying()).toBe(true);
    expect(mover.hold).toHaveBeenLastCalledWith(false);
    expect(heard).toHaveBeenCalled();
  });

  it('does not pause it with a swipe the text did not follow, or with a flick too short to be one', () => {
    touch('touchstart', point(300, 800), true);
    touch('touchend', point(250, 750), false);
    expect(auto.isPlaying()).toBe(true);
    touch('touchstart', point(300, 800), true);
    renderer.start = 505;
    touch('touchend', point(295, 800), false);
    expect(auto.isPlaying()).toBe(true);
  });

  it('goes on when the device takes the touch away', () => {
    touch('touchstart', point(300, 800), true);
    touch('touchcancel', point(300, 800), false);
    expect(auto.isPlaying()).toBe(true);
    expect(mover.hold).toHaveBeenLastCalledWith(false);
  });
});
