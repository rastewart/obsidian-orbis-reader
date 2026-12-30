// Where the reading ruler's band goes as the text scrolls, and which lines it stops on.

import { describe, expect, it } from 'vitest';
import {
  bandPlace,
  type Extent,
  linesFrom,
  type RulerLayout,
  settleRulerDimming,
  settleRulerLines,
  wholeLines,
} from '../reader/ruler-place';

/** A 600px page over a 3000px section with 50px of blank at both ends, and a band of three 24px lines. */
const layout = (over: Partial<RulerLayout> = {}): RulerLayout => ({
  top: 0,
  bottom: 600,
  first: 50,
  last: 2950,
  furthest: 2400,
  band: 72,
  ...over,
});
/** A third of the way down 600px, with 36px of the band above that. */
const RESTS = 164;

describe('where the band is', () => {
  it('starts on the first line, stays a third of the way down, and ends on the last line', () => {
    expect(bandPlace(layout(), 0)?.top).toBe(50);
    expect(bandPlace(layout(), 1000)).toEqual({ top: RESTS, rate: 0 });
    // The last line ends 550px down the page.
    expect(bandPlace(layout(), 2400)?.top).toBe(550 - 72);
  });

  it('goes half as far as the text on the way, and never jumps', () => {
    let before = bandPlace(layout(), 0)!.top;
    for (let at = 1; at <= 2400; at++) {
      const { top } = bandPlace(layout(), at)!;
      expect(top - before).toBeGreaterThanOrEqual(0);
      expect(top - before).toBeLessThanOrEqual(0.5 + 1e-9);
      before = top;
    }
    expect(bandPlace(layout(), 100)).toEqual({ top: 100, rate: 0.5 });
  });

  it('goes evenly from the first line to the last where the section is too short for that', () => {
    const short = layout({ last: 850, furthest: 300 });
    expect(bandPlace(short, 0)?.top).toBe(50);
    expect(bandPlace(short, 150)?.top).toBeCloseTo((50 + 478) / 2);
    expect(bandPlace(short, 300)?.top).toBe(478);
    expect(bandPlace(short, 150)?.rate).toBeCloseTo(428 / 300);
  });

  it('is nowhere in a section that fits on the screen, or nearly does', () => {
    expect(bandPlace(layout({ last: 400, furthest: 0 }), 0)).toBeNull();
    expect(bandPlace(layout({ last: 650, furthest: 100 }), 0)).toBeNull();
    expect(bandPlace(layout({ last: 700, furthest: 150 }), 0)).not.toBeNull();
  });

  it('is below a bar over the top of the page, and lets a first line far down come to it', () => {
    expect(bandPlace(layout({ top: 60 }), 0)?.top).toBe(60);
    expect(bandPlace(layout({ first: 400 }), 0)).toEqual({ top: RESTS, rate: 0 });
  });

  it('stays at the ends where the text is pulled past them', () => {
    expect(bandPlace(layout(), -80)?.top).toBe(50);
    expect(bandPlace(layout(), 2480)?.top).toBe(478);
  });
});

const line = (top: number, height = 18): Extent => ({ top, bottom: top + height });

describe('the lines on the page', () => {
  it('puts the pieces of one line together, a raised number too', () => {
    expect(linesFrom([line(100), line(98, 12), line(100), line(124)])).toEqual([
      { top: 98, bottom: 118 },
      { top: 124, bottom: 142 },
    ]);
  });

  it('does not take a drop cap for a line, or make the line beside it taller', () => {
    const lines = [line(100), line(124), line(148)];
    expect(linesFrom([line(100, 66), ...lines])).toEqual(lines);
    expect(linesFrom([line(100, 42), line(100), line(124)])).toEqual([line(100), line(124)]);
  });
});

describe('whole lines in the band', () => {
  const page = Array.from({ length: 10 }, (_, i) => line(100 + 24 * i));

  it('takes the ones nearest to it, with half of the blank on each side', () => {
    // The third to the fifth line are from 148 to 214, and 3px of blank belongs to them above and below.
    expect(wholeLines(page, 3, 185, 24)).toEqual({ top: 145, bottom: 217 });
    expect(wholeLines(page, 1, 185, 24)).toEqual({ top: 169, bottom: 193 });
    expect(wholeLines(page, 5, 160, 24)).toEqual({ top: 97, bottom: 217 });
  });

  it('is taller across the blank between two paragraphs', () => {
    const paragraphs = [line(100), line(124), line(164), line(188)];
    expect(wholeLines(paragraphs, 3, 156, 24)).toEqual({ top: 121, bottom: 209 });
  });

  it('leaves the band where it is with a picture between the lines, or none near', () => {
    expect(wholeLines([line(100), line(500)], 2, 300, 24)).toBeNull();
    expect(wholeLines(page, 3, 700, 24)).toBeNull();
    expect(wholeLines([], 3, 100, 24)).toBeNull();
  });

  it('takes all the lines there are when there are fewer', () => {
    expect(wholeLines([line(100), line(124)], 5, 120, 24)).toEqual({ top: 97, bottom: 145 });
  });
});

describe('the stored settings', () => {
  it('are a choice the settings page has', () => {
    expect([1, '5', 4, undefined, 'x'].map(settleRulerLines)).toEqual([1, 5, 3, 3, 3]);
    expect(['light', 'strong', 'dark', undefined, 'toString'].map(settleRulerDimming)).toEqual([
      'light',
      'strong',
      'medium',
      'medium',
      'medium',
    ]);
  });
});
