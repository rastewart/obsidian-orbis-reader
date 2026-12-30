// Where the reading ruler's band goes as the text scrolls, and which lines it stops on.

import { describe, expect, it } from 'vitest';
import {
  bandPlace,
  closeGap,
  type Extent,
  linesFrom,
  linesWithRoom,
  onPage,
  type RulerLayout,
  rateWithGap,
  restsAt,
  settleRulerDimming,
  settleRulerHandle,
  settleRulerLines,
  settleRulerPlace,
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
  restsAt: 1 / 3,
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

describe('where the reader puts it', () => {
  it('stays that far down the page, whatever its height is', () => {
    const at = restsAt(layout(), 300);
    expect(at).toBeCloseTo(336 / 600);
    expect(bandPlace(layout({ restsAt: at }), 1200)?.top).toBeCloseTo(300);
    expect(bandPlace(layout({ restsAt: at }), 1200)?.rate).toBe(0);
    expect(bandPlace(layout({ restsAt: at, band: 24 }), 1200)?.top).toBeCloseTo(324);
    // Still from the first line, and to the last.
    expect(bandPlace(layout({ restsAt: at }), 0)?.top).toBe(50);
    expect(bandPlace(layout({ restsAt: at }), 2400)?.top).toBe(478);
  });

  it('is on the page, all of it, under a bar too', () => {
    expect([-90, 20, 590].map((at) => onPage(layout(), at))).toEqual([0, 20, 528]);
    expect(onPage(layout({ top: 40 }), 0)).toBe(40);
    expect(bandPlace(layout({ restsAt: 0 }), 1200)?.top).toBe(0);
    expect(bandPlace(layout({ restsAt: 1 }), 1200)?.top).toBe(528);
  });

  it('waits there for its own place to come to it, and otherwise goes to that by a pixel more than the text', () => {
    // 100px lower than its own place, which goes down by 20px as the text goes up by 40.
    expect(closeGap(100, 40, 20)).toBe(80);
    expect(closeGap(100, -40, -20)).toBe(60);
    // 100px higher, as at the end of a section, where the last line would never come to it.
    expect(closeGap(-100, 40, 20)).toBe(-60);
    expect(closeGap(-100, -40, -20)).toBe(-80);
    expect(closeGap(30, 100, 0)).toBe(0);
    expect(closeGap(0, 100, 50)).toBe(0);
    expect([100, -100, 0].map((gap) => rateWithGap(0.5, gap))).toEqual([0, 1.5, 0.5]);
  });
});

const line = (top: number, height = 18): Extent => ({ top, bottom: top + height });

describe('the lines there is room for', () => {
  it('are those that are set, or as many as two thirds of the page has', () => {
    expect(([1, 3, 9] as const).map((set) => linesWithRoom(set, 600, 24))).toEqual([1, 3, 9]);
    // A phone on its side, then with large text.
    expect(([1, 3, 5, 7, 9] as const).map((set) => linesWithRoom(set, 187, 24))).toEqual([1, 3, 5, 5, 5]);
    expect(([1, 3, 9] as const).map((set) => linesWithRoom(set, 187, 41))).toEqual([1, 3, 3]);
    expect(linesWithRoom(9, 20, 24)).toBe(1);
  });
});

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
    expect([1, '5', 9, 4, undefined, 'x'].map(settleRulerLines)).toEqual([1, 5, 9, 3, 3, 3]);
    expect(['light', 'strong', 'dark', undefined, 'toString'].map(settleRulerDimming)).toEqual([
      'light',
      'strong',
      'medium',
      'medium',
      'medium',
    ]);
    expect(['off', 'left', 'center', undefined].map(settleRulerHandle)).toEqual(['off', 'left', 'right', 'right']);
    expect([0, 0.8, 1.2, -1, Number.NaN, '0.5', undefined].map(settleRulerPlace)).toEqual([
      0,
      0.8,
      ...Array.from({ length: 5 }, () => 1 / 3),
    ]);
  });
});
