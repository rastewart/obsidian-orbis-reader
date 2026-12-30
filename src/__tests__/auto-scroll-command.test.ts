// Play or pause auto-scroll as a command, which works with the bar closed and from the command palette, and the speed's
// steps. What the commands say is in palette-commands.test.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReaderContext } from '../reader/ReaderContext';
import { augmentDom } from './dom-augment';

let mayGoOn: () => boolean = () => false;
vi.mock('../reader/text-mover', () => ({
  atSectionEnd: () => false,
  TextMover: class {
    stop = () => undefined;
    constructor(_renderer: unknown, _doc: unknown, calls: { mayGoOn: () => boolean }) {
      mayGoOn = calls.mayGoOn;
    }
  },
}));
const bar = { open: false };
vi.mock('../reader/SecondaryBar', () => ({
  SecondaryBar: class {
    build = (container: HTMLElement) => container.appendChild(document.createElement('div'));
    isOpen = () => bar.open;
    open = () => {
      bar.open = true;
    };
  },
}));
const device: Record<string, unknown> = {};
vi.mock('../device-settings', () => ({
  deviceSetting: (key: string) => device[key],
  setDeviceSetting: (key: string, value: unknown) => {
    device[key] = value;
  },
}));

augmentDom();
const { AutoScroll } = await import('../reader/AutoScroll');

let auto: InstanceType<typeof AutoScroll>;
let ctx: { flow: string };
let covered: boolean;
const closePanel = vi.fn();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance'] });
  vi.clearAllMocks();
  document.body.replaceChildren();
  bar.open = covered = false;
  device.autoScrollWpm = 200;
  ctx = { flow: 'scrolled' };
  const reader = Object.assign(ctx, {
    foliateView: { renderer: { start: 0, scrolled: true } },
    contentEl: document.createElement('div'),
    clearSelection: () => false,
    closePanel,
    currentSectionIndex: 1,
    debug: () => undefined,
  }) as unknown as ReaderContext;
  auto = new AutoScroll(reader, {} as never, {
    ruler: { pace: () => 1, unread: () => undefined, refresh: () => undefined },
    nextSection: { goesOn: () => true, furthest: () => undefined, isAt: () => false },
    currentSectionDoc: () => document,
    covered: () => covered,
    inFront: () => true,
    stillReading: () => undefined,
    focusReader: () => undefined,
    putAway: () => undefined,
  });
  auto.buildBar(document.body);
  return () => {
    vi.useRealTimers();
  };
});

describe('Play or pause auto-scroll', () => {
  it('opens the bar and plays, then pauses and leaves the bar open', () => {
    auto.playOrPauseAnywhere();
    expect([auto.isOpen(), auto.isPlaying()]).toEqual([true, true]);
    auto.playOrPauseAnywhere();
    expect([auto.isOpen(), auto.isPlaying()]).toEqual([true, false]);
  });

  it('closes a panel over the book, whether the bar was open or not', () => {
    auto.playOrPauseAnywhere();
    expect(closePanel).toHaveBeenCalledTimes(1);
    auto.playOrPauseAnywhere();
    expect(closePanel).toHaveBeenCalledTimes(2);
  });

  it('does not play in Paged mode', () => {
    ctx.flow = 'paginated';
    auto.playOrPauseAnywhere();
    expect([auto.isOpen(), auto.isPlaying()]).toEqual([false, false]);
  });

  it('goes on while the palette it was run from slides away, and not for what is over the book after that', () => {
    covered = true;
    auto.playOrPauseAnywhere();
    vi.advanceTimersByTime(500);
    expect(mayGoOn()).toBe(true);
    vi.advanceTimersByTime(600);
    expect(mayGoOn()).toBe(false);
    covered = false;
    expect(mayGoOn()).toBe(true);
  });

  it('gives the bar’s own button no such time', () => {
    bar.open = covered = true;
    auto.playKey({ key: ' ', repeat: false });
    expect(auto.isPlaying()).toBe(true);
    expect(mayGoOn()).toBe(false);
  });
});

it('steps the speed, shows it on the bar and stops at the slowest and the fastest', () => {
  expect(auto.stepSpeed(1)).toBe(225);
  expect(document.querySelector('.orbis-auto-scroll-speed')?.textContent).toBe('225 wpm');
  device.autoScrollWpm = 800;
  expect(auto.stepSpeed(1)).toBe(800);
  device.autoScrollWpm = 50;
  expect(auto.stepSpeed(-1)).toBe(50);
});
