// How words a minute become a distance: the words in a section, the pixels that go to each, and the speeds offered.

import { describe, expect, it } from 'vitest';
import { AUTO_SCROLL_WPM, pixelsAWord, settleWpm, wordsIn } from '../reader/auto-scroll-speed';

describe('the speed kept on the device', () => {
  it('is on a step and in range', () => {
    expect(settleWpm(225)).toBe(225);
    expect(settleWpm(230)).toBe(225);
    expect(settleWpm(5)).toBe(AUTO_SCROLL_WPM.min);
    expect(settleWpm(9000)).toBe(AUTO_SCROLL_WPM.max);
  });

  it('is the first one when nothing usable is stored', () => {
    for (const stored of [undefined, null, 'fast', Number.NaN, 0, -50]) expect(settleWpm(stored)).toBe(200);
  });
});

describe('the words in a section', () => {
  it('counts words by the spaces between them', () => {
    expect(wordsIn('  The lamp\n was   lit. ')).toBe(4);
    expect(wordsIn('')).toBe(0);
  });

  it('counts two characters as a word where words have no spaces between them', () => {
    expect(wordsIn('灯台の明かり')).toBe(3);
    expect(wordsIn('The 灯台 was lit')).toBe(4);
  });
});

describe('the pixels to a word', () => {
  it('shares the height out between the words', () => {
    expect(pixelsAWord(24_000, 12_000, 24)).toBe(2);
  });

  it('is at most half a line, for a title page and for pictures without words', () => {
    expect(pixelsAWord(800, 5, 24)).toBe(12);
    expect(pixelsAWord(800, 0, 24)).toBe(12);
  });
});
