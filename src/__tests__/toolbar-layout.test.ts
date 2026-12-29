// Where the toolbar's buttons go: how many fit, their sides, and which leave for the ⋯ menu. See
// src/reader/toolbar-layout.ts.

import { describe, expect, it } from 'vitest';
import {
  buttonsThatFit,
  fitToolbar,
  indicatorWidth,
  rowAfterMiddle,
  toolbarSides,
  withoutRoom,
} from '../reader/toolbar-layout';

describe('buttonsThatFit', () => {
  it('is the same number on each side with the indicator in the center, and all the room there is elsewhere', () => {
    expect(buttonsThatFit(410, 150, 33, 'center')).toBe(6); // 260px has room for 7, and 3 a side
    expect(buttonsThatFit(410, 150, 33, 'left')).toBe(7);
    expect(buttonsThatFit(410, 150, 33, 'right')).toBe(7);
    expect(buttonsThatFit(410, 0, 33, 'off')).toBe(12);
  });

  it('is none when the indicator alone fills the toolbar, and all when there is nothing to measure', () => {
    expect(buttonsThatFit(200, 260, 33, 'center')).toBe(0);
    expect(buttonsThatFit(410, 150, 0, 'center')).toBe(Number.POSITIVE_INFINITY);
    expect(buttonsThatFit(0, 150, 33, 'left')).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('fitToolbar', () => {
  // A 384px phone's toolbar: `📖 loc. 531 of 531` is 134px of text and 20px of padding, and a button is 33px.
  const phone = { width: 340, label: 134, padding: 20, button: 33 };

  it('trims the chip padding when that keeps more buttons, as on a phone', () => {
    expect(fitToolbar(phone, 'center')).toEqual({ room: 6, tight: true });
    expect(fitToolbar(phone, 'left')).toEqual({ room: 6, tight: true });
  });

  it('leaves the padding when trimming it would not keep another button', () => {
    expect(fitToolbar({ ...phone, width: 900 }, 'center')).toEqual({ room: 22, tight: false }); // room to spare
    expect(fitToolbar({ ...phone, width: 330 }, 'center')).toEqual({ room: 4, tight: false }); // 2 a side either way
  });

  it('keeps no room for an indicator that is off', () => {
    expect(fitToolbar(phone, 'off')).toEqual({ room: 10, tight: false }); // every button there is
  });
});

describe('indicatorWidth', () => {
  const phone = { width: 368, label: 90, padding: 20, button: 33 };

  it('is wide enough for a finger, and as wide as its widest label when that is wider', () => {
    expect(indicatorWidth(phone, 'center', 6)).toBe(120);
    expect(indicatorWidth({ ...phone, label: 134 }, 'left', 6)).toBe(154);
  });

  it('never takes room from a button', () => {
    expect(indicatorWidth(phone, 'center', 8)).toBe(104);
    expect(indicatorWidth(phone, 'center', 7)).toBe(104); // the shorter side is as wide as the longer one
    expect(indicatorWidth(phone, 'left', 7)).toBe(120);
    expect(indicatorWidth({ ...phone, width: 100 }, 'left', 4)).toBe(0);
  });

  it('is nothing for an indicator that is off', () => {
    expect(indicatorWidth(phone, 'off', 0)).toBe(0);
  });
});

describe('toolbarSides', () => {
  const nine = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  it('puts the first half on the left, with the odd one, when the indicator is in the center or off', () => {
    for (const place of ['center', 'off'] as const) {
      expect(toolbarSides(nine, place)).toEqual({ left: [1, 2, 3, 4, 5], right: [6, 7, 8, 9] });
      expect(toolbarSides([], place)).toEqual({ left: [], right: [] });
    }
  });

  it('puts all of them at the other edge from the indicator', () => {
    expect(toolbarSides(nine, 'left')).toEqual({ left: [], right: nine });
    expect(toolbarSides(nine, 'right')).toEqual({ left: nine, right: [] });
  });
});

describe('withoutRoom', () => {
  const nine = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  it('is the middle of the list, so both ends stay', () => {
    expect(withoutRoom(nine, 6)).toEqual([4, 5, 6]);
    expect(withoutRoom(nine, 7)).toEqual([5, 6]);
    expect(withoutRoom(nine, 0)).toEqual(nine);
  });

  it('is nothing when they all fit', () => {
    expect(withoutRoom(nine, 9)).toEqual([]);
    expect(withoutRoom(nine, Number.POSITIVE_INFINITY)).toEqual([]);
  });

  it('leaves as many on each side as there is room for, however many there are', () => {
    for (let n = 0; n <= 10; n++) {
      const all = Array.from({ length: n }, (_, i) => i);
      for (let perSide = 0; perSide <= 6; perSide++) {
        const moved = withoutRoom(all, 2 * perSide);
        const { left, right } = toolbarSides(all, 'center');
        for (const side of [left, right])
          expect(side.filter((b) => !moved.includes(b)).length).toBeLessThanOrEqual(perSide);
        expect(moved.length).toBe(Math.max(0, n - 2 * perSide));
      }
    }
  });
});

describe('rowAfterMiddle', () => {
  const list = (rows: string) => [...rows].map((row) => row === '1');

  it('has as many buttons that are on over the line as under it, or one more', () => {
    expect(rowAfterMiddle(list('11111111'))).toBe(4);
    expect(rowAfterMiddle(list('111111111'))).toBe(5);
    expect(rowAfterMiddle(list('1111110000'))).toBe(3); // the ones that are off don't count
    expect(rowAfterMiddle(list('0000111111'))).toBe(7);
  });

  it('is as near to halfway as it can be among buttons that are off', () => {
    expect(rowAfterMiddle(list('1111001111'))).toBe(5);
    expect(rowAfterMiddle(list('1100000011'))).toBe(5);
    expect(rowAfterMiddle(list('1100100000'))).toBe(4); // halfway is under the last that is on
    expect(rowAfterMiddle(list('0000001001'))).toBe(7); // and here it is over the first
  });

  it('is nowhere when there are no two buttons for it to be between', () => {
    expect(rowAfterMiddle([])).toBeNull();
    expect(rowAfterMiddle(list('0000'))).toBeNull();
    expect(rowAfterMiddle(list('0100'))).toBeNull();
  });

  it('touches the buttons that have no room, for every number of them, wherever the indicator is', () => {
    for (let n = 2; n <= 10; n++) {
      const all = Array.from({ length: n }, (_, i) => i);
      const middle = rowAfterMiddle(all.map(() => true)) as number;
      for (let room = 0; room < n; room++) {
        const moved = withoutRoom(all, room);
        expect(moved.includes(middle) || moved.includes(middle - 1)).toBe(true);
      }
    }
  });
});
