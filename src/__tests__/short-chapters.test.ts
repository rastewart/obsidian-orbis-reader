import { describe, expect, it } from 'vitest';
import { chapterSpans } from '../chapters-read';
import { ShortChapters } from '../short-chapters';

/** One location of 250 words and 1,500 characters holds a heading, two short chapters and the start of a long one. */
const text = { sectionCharCounts: [15_000], sectionWordCounts: [2500], totalLocs: 10 };
const starts: Record<string, number> = { part: 0, one: 30, two: 630, long: 1350 };
const toc = Object.keys(starts).map((href) => ({ href }));
const spans = chapterSpans(toc, { ...text, startChar: (href) => starts[href] ?? null }, 0);

describe('a chapter too short to have a location of its own', () => {
  it('reaches its end once its last words were shown and 80% of its text was read, in either order', () => {
    const short = new ShortChapters();
    short.textRead({ from: 0, to: 400 });
    // The heading was read, but its end wasn't shown.
    expect(short.takeReached(spans, text)).toEqual([]);
    short.endShown('part');
    short.endShown('one');
    expect(short.takeReached(spans, text)).toEqual(['part']);
    short.textRead({ from: 380, to: 520 });
    expect(short.takeReached(spans, text)).toEqual(['one']);
    // Told once.
    expect(short.takeReached(spans, text)).toEqual([]);
  });

  it('needs reading again once its end was reached, and its neighbor does not', () => {
    const short = new ShortChapters();
    short.textRead({ from: 0, to: 1350 });
    short.endShown('one');
    expect(short.takeReached(spans, text)).toEqual(['one']);
    for (const href of ['part', 'one', 'two']) short.endShown(href);
    expect(short.takeReached(spans, text)).toEqual(['part', 'two']);
    short.textRead({ from: 30, to: 630 });
    expect(short.takeReached(spans, text)).toEqual(['one']);
  });

  it('is not read by reading its neighbor in the same location, or by passing its end quickly', () => {
    const short = new ShortChapters();
    short.textRead({ from: 0, to: 630 });
    short.endShown('two');
    expect(short.takeReached(spans, text)).toEqual([]);
    // The same page read twice adds nothing.
    short.textRead({ from: 630, to: 900 });
    short.textRead({ from: 630, to: 900 });
    expect(short.takeReached(spans, text)).toEqual([]);
    short.textRead(null);
    short.textRead({ from: 900, to: 1350 });
    expect(short.takeReached(spans, text)).toEqual(['two']);
  });
});
