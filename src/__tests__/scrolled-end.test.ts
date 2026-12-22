import { describe, expect, it } from 'vitest';
import { endOfView } from '../reader/scrolled-end';

describe('endOfView', () => {
  const ends = [0, 0.2, 0.6, 1];
  const scrolled = { scrolled: true, size: 500, viewSize: 5000 };

  it('adds the share of the section in view, in Scrolled mode', () => {
    expect(endOfView(scrolled, ends, 1, 0.3, 0.3)).toBeCloseTo(0.34);
  });

  it('stops at the end of the section', () => {
    expect(endOfView(scrolled, ends, 1, 0.59, 0.59)).toBe(0.6);
  });

  it('keeps the end reported in Paged mode, in a fixed-layout book, or where the section is not known', () => {
    expect(endOfView({ ...scrolled, scrolled: false }, ends, 1, 0.3, 0.33)).toBe(0.33);
    expect(endOfView(undefined, ends, 1, 0.3, 0.33)).toBe(0.33);
    expect(endOfView(scrolled, ends, 7, 0.3, 0.33)).toBe(0.33);
  });
});
