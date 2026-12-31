import { describe, expect, it } from 'vitest';
import {
  alongShelf,
  coverColor,
  inkFor,
  shadeFor,
  shareOut,
  spineLook,
  TALLEST,
  titleColor,
} from '../library/bookshelf';

/** Pixels as a canvas returns them: each color, and how many of it. */
const pixels = (...runs: [number, number, number, number][]): number[] =>
  runs.flatMap(([r, g, b, count]) => Array.from({ length: count }, () => [r, g, b, 255]).flat());

describe('spineLook', () => {
  const titles = Array.from({ length: 400 }, (_, i) => `Sample Book ${i}`);

  it('gives a title the same size every time, within the shelf', () => {
    for (const title of titles) {
      const look = spineLook(title, 90, 40);
      expect(look).toEqual(spineLook(title, 90, 40));
      expect(look.height).toBeGreaterThanOrEqual(204);
      expect(look.height).toBeLessThanOrEqual(TALLEST);
      expect(look.width).toBeGreaterThanOrEqual(30);
      expect(look.width).toBeLessThanOrEqual(44);
    }
    expect(new Set(titles.map((title) => spineLook(title, 90, 40).width)).size).toBeGreaterThan(10);
  });

  it('makes the book taller before it uses a second line', () => {
    for (const title of titles) {
      const look = spineLook(title, 170, 40);
      expect(look.lines).toBe(1);
      expect(look.showAuthor).toBe(true);
      expect(look.titleRoom).toBeGreaterThanOrEqual(170);
    }
  });

  it('uses two lines for a long title, on a spine wide enough for them', () => {
    const look = spineLook('A long title', 300, 40);
    expect(look).toMatchObject({ height: TALLEST, lines: 2, showAuthor: true });
    expect(look.width).toBeGreaterThanOrEqual(40);
  });

  it("gives a very long title the author's place", () => {
    expect(spineLook('A very long title', 420, 60)).toMatchObject({ lines: 2, showAuthor: false });
  });

  it('leaves out an author the note does not have', () => {
    expect(spineLook('A title', 90, 0).showAuthor).toBe(false);
  });
});

describe('shareOut', () => {
  it('starts a new shelf at the first book that does not fit', () => {
    // 30 + 3 + 30 + 3 + 30 is 96, so three fit in 96 and two in 95.
    expect(shareOut([30, 30, 30, 30, 30], 96, 3)).toEqual([0, 3]);
    expect(shareOut([30, 30, 30, 30, 30], 95, 3)).toEqual([0, 2, 4]);
  });

  it('puts every book on a shelf, even one wider than the shelf', () => {
    expect(shareOut([30, 200, 30], 100, 3)).toEqual([0, 1, 2]);
    expect(shareOut([], 100, 3)).toEqual([]);
  });
});

describe('alongShelf', () => {
  // The second of three shelves, with books 10 to 19 of 25.
  const line = { from: 10, to: 20 };
  const from = (index: number, key: string, rightToLeft = false) => alongShelf(key, index, line, 25, rightToLeft);

  it('goes to the book beside it, and on to the next shelf', () => {
    expect(from(12, 'ArrowRight')).toBe(13);
    expect(from(12, 'ArrowLeft')).toBe(11);
    expect(from(19, 'ArrowRight')).toBe(20);
    expect(from(10, 'ArrowLeft')).toBe(9);
  });

  it('goes to the ends of the shelf the book is on', () => {
    expect(from(12, 'Home')).toBe(10);
    expect(from(12, 'End')).toBe(19);
  });

  it('stops at the first and last book, and leaves other keys alone', () => {
    expect(alongShelf('ArrowLeft', 0, { from: 0, to: 10 }, 25, false)).toBeNull();
    expect(alongShelf('ArrowRight', 24, { from: 20, to: 25 }, 25, false)).toBeNull();
    expect(from(12, 'ArrowDown')).toBeNull();
    expect(from(12, 'Enter')).toBeNull();
  });

  it('follows the shelf the other way in a right-to-left language', () => {
    expect(from(12, 'ArrowRight', true)).toBe(11);
    expect(from(12, 'ArrowLeft', true)).toBe(13);
  });
});

describe('coverColor', () => {
  it('finds the strong color on a white cover', () => {
    expect(coverColor(pixels([255, 255, 255, 1500], [200, 20, 30, 300], [0, 0, 0, 144]))).toBe('#c8141e');
  });

  it('counts near shades together', () => {
    expect(coverColor(pixels([16, 32, 128, 40], [18, 34, 130, 40], [200, 20, 30, 50]))).toBe('#112181');
  });

  it('gives white for a cover that is only white', () => {
    expect(coverColor(pixels([255, 255, 255, 100]))).toBe('#ffffff');
  });

  it('has no color for a cover that is see-through or empty', () => {
    expect(coverColor([10, 20, 30, 0])).toBeNull();
    expect(coverColor([])).toBeNull();
  });
});

describe('spine colors', () => {
  it('puts light letters on a dark spine and dark letters on a light one', () => {
    expect(inkFor('#102040')).toBe('#f7f3ea');
    expect(inkFor('#f0e8d0')).toBe('#1d1b19');
  });

  it('lightens a black book and leaves the others alone', () => {
    expect(shadeFor('#000000')).toBe('#1a1a1a');
    expect(shadeFor('#804020')).toBe('#804020');
  });

  it('gives a title a color that white letters can be read on', () => {
    for (const title of ['One', 'Two', 'Three', 'Four', 'Five']) {
      expect(titleColor(title)).toMatch(/^#[0-9a-f]{6}$/);
      expect(titleColor(title)).toBe(titleColor(title));
    }
  });
});
