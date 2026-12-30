// The Scrolled mode button and *Toggle scrolled mode*: what they save, what the button shows, and a book without the
// mode.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReaderContext } from '../reader/ReaderContext';
import { augmentDom } from './dom-augment';

const notices: string[] = [];
vi.mock('obsidian', async (original) => ({
  ...(await original<object>()),
  Notice: class {
    constructor(message: string) {
      notices.push(message);
    }
  },
}));

augmentDom();
const { ScrolledModeButton } = await import('../reader/ScrolledModeButton');

describe('the Scrolled mode button', () => {
  let ctx: { flow: string; foliateView: { renderer: { scrolled?: boolean } } | null };
  let mode: InstanceType<typeof ScrolledModeButton>;
  const save = vi.fn((flow: string) => {
    ctx.flow = flow;
    mode.refresh();
  });
  const isOn = () => mode.toolbarButton!.classList.contains('is-active');

  beforeEach(() => {
    notices.length = 0;
    save.mockClear();
    ctx = { flow: 'paginated', foliateView: null };
    mode = new ScrolledModeButton(ctx as unknown as ReaderContext, save);
    mode.buildToolbarButton(document.body);
    ctx.foliateView = { renderer: { scrolled: false } };
  });

  it('goes to Scrolled mode and back, and is highlighted in it', () => {
    expect(mode.toolbarButton!.getAttribute('aria-label')).toBe('Scrolled mode');
    expect(isOn()).toBe(false);
    mode.toolbarButton!.click();
    expect(save).toHaveBeenLastCalledWith('scrolled');
    expect(isOn()).toBe(true);
    mode.toggle();
    expect(save).toHaveBeenLastCalledWith('paginated');
    expect(isOn()).toBe(false);
    expect(notices).toEqual([]);
  });

  it('changes nothing in a book that has pages only, and says so', () => {
    ctx.flow = 'scrolled';
    ctx.foliateView = { renderer: {} };
    mode.refresh();
    expect(isOn()).toBe(false);
    mode.toggle();
    expect(save).not.toHaveBeenCalled();
    expect(notices).toEqual(["Scrolled mode isn't available for this book."]);
  });
});
