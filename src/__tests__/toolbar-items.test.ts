// The toolbar's order: settling a saved one, which side each button is on, and moving a row.

import { describe, expect, it } from 'vitest';
import { movedOrder, TOOLBAR_ITEMS, toolbarOrder, toolbarSides } from '../reader/toolbar-items';

const ids = (saved: unknown) => toolbarOrder(saved).map((item) => item.id);
const DEFAULT = TOOLBAR_ITEMS.map((item) => item.id);

describe('toolbarOrder', () => {
  it("is Orbis's own order until the reader has one, and for a value that isn't an order", () => {
    for (const saved of [[], undefined, null, 'focus', { 0: 'focus' }, ['no-such-button', 7]])
      expect(ids(saved)).toEqual(DEFAULT);
  });

  it('keeps the saved order, without repeats and without a button this version does not have', () => {
    const saved = [...DEFAULT].reverse();
    expect(ids(saved)).toEqual(saved);
    expect(ids(['focus', 'later-button', ...saved])).toEqual(saved);
  });

  it('puts a button added since the order was saved after the one it follows by default', () => {
    const saved: string[] = [...DEFAULT].reverse().filter((id) => id !== 'go-to' && id !== 'navigator');
    const order = ids(saved);
    expect(order[0]).toBe('navigator'); // the first by default
    expect(order.indexOf('go-to')).toBe(order.indexOf('auto-scroll') + 1);
    expect([...order].sort()).toEqual([...DEFAULT].sort());
    expect(order.filter((id) => saved.includes(id))).toEqual(saved);
  });
});

describe('toolbarSides', () => {
  it('splits the buttons at the progress indicator, which is on neither side', () => {
    const sides = (saved: string[]) => {
      const { left, right } = toolbarSides(toolbarOrder(saved));
      return [left.map((item) => item.id), right.map((item) => item.id)];
    };
    expect(sides([])).toEqual([DEFAULT.slice(0, 6), DEFAULT.slice(7)]);
    const buttons = DEFAULT.filter((id) => id !== 'progress');
    expect(sides(['progress', ...buttons])).toEqual([[], buttons]);
    expect(sides([...buttons, 'progress'])).toEqual([buttons, []]);
  });
});

describe('movedOrder', () => {
  it('moves one item, either way, and leaves the order it was given alone', () => {
    const order = toolbarOrder(['focus', 'search', 'progress', ...DEFAULT]);
    const before = order.map((item) => item.id);
    expect(movedOrder(order, 0, 2).slice(0, 3)).toEqual(['search', 'progress', 'focus']);
    expect(movedOrder(order, 2, 0).slice(0, 3)).toEqual(['progress', 'focus', 'search']);
    expect(order.map((item) => item.id)).toEqual(before);
  });
});
