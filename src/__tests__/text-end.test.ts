import { describe, expect, it } from 'vitest';
import { endsSection } from '../reader/scrolled-end';
import { pageChars, shareToEnd } from '../reader/text-end';

const LOC = 1500;

describe('whether a page holds the end of some text', () => {
  const end = { last: 14, char: 21_000 };
  const page = (from: number, to: number, next: [number, number] | null, locs = [14]) => ({
    locs,
    chars: { from, to },
    next: next && { from: next[0], to: next[1] },
  });

  it('waits for the page the last lines are on, though the last location is on the one before', () => {
    expect(shareToEnd(page(20_000, 20_930, [20_930, 21_800]), end, LOC)).toBeNull();
    expect(shareToEnd(page(20_930, 21_800, null, [14, 15]), end, LOC)).toBeCloseTo(70 / 870);
  });

  it('takes the whole page when the text ends with it', () => {
    expect(shareToEnd(page(20_000, 21_000, [21_000, 22_000]), end, LOC)).toBe(1);
    expect(shareToEnd(page(20_000, 20_998, [21_000, 22_000]), end, LOC)).toBe(1);
  });

  it('is not on the page after it', () => {
    expect(shareToEnd(page(21_000, 22_000, null, [15]), end, LOC)).toBeNull();
  });

  it('passes over text the book hides before the next page, but not pages a link skips', () => {
    expect(shareToEnd(page(20_000, 20_500, [21_000, 22_000]), end, LOC)).toBe(1);
    expect(shareToEnd(page(16_000, 17_000, [30_000, 31_000]), end, LOC)).toBeNull();
  });

  it('goes by the location where the characters are not known', () => {
    expect(shareToEnd({ locs: [13, 14], chars: null, next: null }, end, LOC)).toBe(1);
    expect(shareToEnd({ locs: [13], chars: null, next: null }, end, LOC)).toBeNull();
    expect(shareToEnd(page(0, 900, null), { last: 14, char: null }, LOC)).toBe(1);
  });

  it('takes a page with no text at the end of the book', () => {
    const picture = { locs: [40], chars: { from: 60_000, to: 60_000 }, next: null };
    expect(shareToEnd(picture, { last: 40, char: 60_000, ofBook: true }, LOC)).toBe(1);
  });
});

describe('the text on a page', () => {
  const doc = document.implementation.createHTMLDocument('');
  doc.body.innerHTML = '<p>One two.</p>\n  <p>Three four.</p>\n  <h2>Next</h2><aside>Hidden note</aside>';
  const [first, second] = [...doc.querySelectorAll('p')].map((p) => p.firstChild as Text);
  const size = doc.body.textContent?.length ?? 0;
  const index = { sectionCharCounts: [100, size, 3, 50], sectionWordCounts: [20, 9, 0, 10] };
  const range = (from: number, to: number): Range => {
    const r = doc.createRange();
    r.setStart(first, from);
    r.setEnd(second, to);
    return r;
  };

  it('counts from the start of the book, and takes in the blank text up to the heading after it', () => {
    const heading = doc.body.textContent?.indexOf('Next') ?? 0;
    expect(pageChars(range(4, 11), 1, false, index)).toEqual({ from: 104, to: 100 + heading });
  });

  it('stops where the page does, part way through a paragraph', () => {
    const at = doc.body.textContent?.indexOf('four') ?? 0;
    expect(pageChars(range(0, 5), 1, false, index)?.to).toBe(100 + at);
  });

  it('takes in what the section hides after its last page, and a section with no words', () => {
    expect(pageChars(range(0, 11), 1, true, index)).toEqual({ from: 100, to: 100 + size + 3 });
  });

  it('takes in the blank text before the first word of a section', () => {
    const padded = document.implementation.createHTMLDocument('');
    padded.body.innerHTML = '\n   <h1>Part</h1>';
    const heading = padded.querySelector('h1')?.firstChild as Text;
    const r = padded.createRange();
    r.selectNodeContents(heading);
    expect(pageChars(r, 0, true, { sectionCharCounts: [8], sectionWordCounts: [1] })).toEqual({ from: 0, to: 8 });
  });

  it('is not known without a range or the index', () => {
    expect(pageChars(null, 1, false, index)).toBeNull();
    expect(pageChars(range(0, 5), 1, false, { sectionCharCounts: [], sectionWordCounts: [] })).toBeNull();
  });
});

describe('endsSection', () => {
  it('is at the end of the section, or a scroll short of it', () => {
    const ends = [0, 0.5, 1];
    expect(endsSection(ends, 0, 0.5)).toBe(true);
    expect(endsSection(ends, 0, 0.4998)).toBe(true);
    expect(endsSection(ends, 0, 0.49)).toBe(false);
    expect(endsSection(ends, 0, undefined)).toBe(false);
  });
});
