// Play or pause auto-scroll as a command, which works with the bar closed and from the command palette, and the speed's
// steps. What the commands say is in palette-commands.test.ts. With Obsidian's own palette:
// e2e/tests/palette-commands.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dialogOver, paletteOver } from '../reader/over-the-book';
import type { ReaderContext } from '../reader/ReaderContext';
import type { MayGoOn } from '../reader/text-mover';
import { augmentDom } from './dom-augment';

let mayGoOn: () => MayGoOn = () => 'no';
vi.mock('../reader/text-mover', () => ({
  atSectionEnd: () => false,
  TextMover: class {
    stop = () => undefined;
    constructor(_renderer: unknown, _doc: unknown, calls: { mayGoOn: () => MayGoOn }) {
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
const closePanel = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  document.body.replaceChildren();
  bar.open = false;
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
    covered: () => dialogOver(document),
    inFront: () => true,
    stillReading: () => undefined,
    focusReader: () => undefined,
    putAway: () => undefined,
  });
  auto.buildBar(document.body);
});

/** Obsidian's own elements, as far as they are looked at. */
const put = (html: 'palette' | 'dialog'): HTMLElement => {
  const container = document.body.appendChild(document.createElement('div'));
  container.className = 'modal-container';
  container.appendChild(document.createElement('div')).className = html === 'palette' ? 'prompt' : 'modal';
  return container;
};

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

  it('pauses from the command palette, since the text only waited for it', () => {
    auto.playOrPauseAnywhere();
    const palette = put('palette');
    expect(mayGoOn()).toBe('wait');
    palette.remove();
    auto.playOrPauseAnywhere();
    expect(auto.isPlaying()).toBe(false);
  });

  it('plays from the palette while that is still on the page, as on a phone', () => {
    const palette = put('palette');
    auto.playOrPauseAnywhere();
    expect([auto.isPlaying(), mayGoOn()]).toEqual([true, 'wait']);
    palette.remove();
    expect(mayGoOn()).toBe('yes');
  });

  it('does not go on under a dialog, also one that the palette opened', () => {
    auto.playOrPauseAnywhere();
    const palette = put('palette');
    put('dialog');
    expect([paletteOver(document), dialogOver(document), mayGoOn()]).toEqual([true, true, 'no']);
    palette.remove();
    expect([paletteOver(document), dialogOver(document), mayGoOn()]).toEqual([false, true, 'no']);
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
