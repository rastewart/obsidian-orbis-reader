import { describe, expect, it } from 'vitest';
import type { FoliateViewEl } from '../reader/foliate-view';
import { PageKeys, scrolledPage } from '../reader/page-keys';

/** An open book that records each turn, and whether it was to slide. `finish` ends the slide under way. */
const book = (scrolled: boolean, lessMotion = false) => {
  const turns: { by: number | undefined; slid: boolean }[] = [];
  const slides: (() => void)[] = [];
  const renderer = Object.assign(document.createElement('div'), {
    scrolled,
    size: 800,
    start: 0,
    viewSize: 9000,
    containerPosition: 0,
  });
  Object.defineProperty(renderer, 'win', { value: { matchMedia: () => ({ matches: lessMotion }) } });
  const go = (sign: number) => (distance?: number) => {
    turns.push({ by: distance === undefined ? undefined : sign * distance, slid: renderer.hasAttribute('animated') });
    return new Promise<void>((resolve) => slides.push(resolve));
  };
  const view = Object.assign(document.createElement('div'), { renderer, next: go(1), prev: go(-1) });
  document.body.append(view);
  const text = document.implementation.createHTMLDocument();
  Object.defineProperty(text, 'defaultView', {
    configurable: true,
    value: { getComputedStyle: () => ({ lineHeight: '30px' }) },
  });
  const keys = new PageKeys();
  const finish = async () => {
    slides.shift()?.();
    await new Promise((r) => setTimeout(r));
  };
  const turn = (direction: 1 | -1, key?: { key: string; repeat: boolean }) =>
    void keys.turn(view as unknown as FoliateViewEl, () => text, direction, key);
  return { turn, turns, finish, renderer, view, text };
};

const pressed = (key: string) => ({ key, repeat: false });
const held = (key: string) => ({ key, repeat: true });

describe('the page keys in Scrolled mode', () => {
  it('keep two lines, and no more than a quarter of the screen', () => {
    expect(scrolledPage(800, 30)).toBe(740);
    expect(scrolledPage(300, 60)).toBe(225);
  });

  it('go most of a screen each way, sliding, and leave no attribute behind', async () => {
    const { turn, turns, finish, renderer } = book(true);
    turn(1, pressed(' '));
    await finish();
    turn(-1, pressed('PageUp'));
    await finish();
    expect(turns).toEqual([
      { by: 740, slid: true },
      { by: -740, slid: true },
    ]);
    expect(renderer.hasAttribute('animated')).toBe(false);
  });

  it('go less far by the height of a bar that covers the text', async () => {
    const { turn, turns, view, renderer } = book(true);
    const host = document.createElement('div');
    host.className = 'orbis-host';
    const bars = document.createElement('div');
    bars.className = 'orbis-overlay-container';
    host.append(bars, view);
    view.attachShadow({ mode: 'closed' }).append(renderer);
    document.body.append(host);
    bars.getBoundingClientRect = () => new DOMRect(0, 100, 300, 40);
    renderer.getBoundingClientRect = () => new DOMRect(0, 100, 300, 800);
    turn(1);
    expect(turns[0].by).toBe(700);
  });

  it('go back from the top in one press, also where the section opened a little way down', async () => {
    const { turn, turns, finish, renderer, text } = book(true);
    const top = (y: number) => {
      const frame = { getBoundingClientRect: () => new DOMRect(0, y, 300, 9000) };
      Object.defineProperty(text, 'defaultView', {
        value: { getComputedStyle: () => ({ lineHeight: '30px' }), frameElement: frame },
      });
    };
    renderer.getBoundingClientRect = () => new DOMRect(0, 100, 300, 800);
    // 24px down, with the section's own top still 24px below the top of the page.
    renderer.containerPosition = 24;
    top(124);
    turn(-1, pressed('PageUp'));
    expect(renderer.containerPosition).toBe(0);
    await finish();
    // Further down, or forward, the text moves by foliate's turn alone.
    renderer.containerPosition = 60;
    top(88);
    turn(-1, pressed('PageUp'));
    expect(renderer.containerPosition).toBe(60);
    await finish();
    renderer.containerPosition = 24;
    top(124);
    turn(1, pressed('PageDown'));
    expect(renderer.containerPosition).toBe(24);
    expect(turns).toHaveLength(3);
  });

  it('jump where the device asks for less motion', async () => {
    const { turn, turns, finish } = book(true, true);
    turn(1);
    await finish();
    expect(turns).toEqual([{ by: 740, slid: false }]);
  });

  it('go once for a press made while the text slides, after it', async () => {
    const { turn, turns, finish } = book(true);
    turn(1, pressed(' '));
    turn(1, pressed(' '));
    turn(1, pressed(' '));
    expect(turns).toHaveLength(1);
    await finish();
    expect(turns).toHaveLength(2);
    await finish();
    expect(turns).toHaveLength(2);
  });

  it('go once for Space however long it is held, and on for another key only between slides', async () => {
    const { turn, turns, finish } = book(true);
    turn(1, pressed(' '));
    turn(1, held(' '));
    await finish();
    turn(1, held(' '));
    expect(turns).toHaveLength(1);
    turn(1, pressed('PageDown'));
    turn(1, held('PageDown'));
    await finish();
    expect(turns).toHaveLength(2);
    turn(1, held('PageDown'));
    expect(turns).toHaveLength(3);
  });

  it('go no further in a book closed while the text slides', async () => {
    const { turn, turns, finish, view } = book(true);
    turn(1);
    turn(1);
    view.remove();
    await finish();
    expect(turns).toHaveLength(1);
  });

  it('leave the attribute to the Page turn setting when the mode changes while the text slides', async () => {
    const { turn, finish, renderer } = book(true);
    turn(1);
    renderer.scrolled = false;
    await finish();
    expect(renderer.hasAttribute('animated')).toBe(true);
  });
});

describe('the page keys in Paged mode', () => {
  it("are foliate's own turn, a held Space included", () => {
    const { turn, turns } = book(false);
    turn(1, pressed(' '));
    turn(1, held(' '));
    turn(-1);
    expect(turns.map((t) => t.by)).toEqual([undefined, undefined, undefined]);
    expect(turns.every((t) => !t.slid)).toBe(true);
  });
});
