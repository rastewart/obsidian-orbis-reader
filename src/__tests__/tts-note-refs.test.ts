import { afterEach, describe, expect, it, vi } from 'vitest';
import { silenceNoteRefs, spoken } from '../reader/tts/note-refs';
import { partUnitRange } from '../reader/tts/recording';
import { getReadingUnits, getWordUnits } from '../reader/tts/tts-blocks';

const parse = (body: string): Document =>
  new DOMParser().parseFromString(`<!DOCTYPE html><html lang="en"><body>${body}</body></html>`, 'text/html');
const spokenIn = (body: string): string[] => getReadingUnits(parse(body)).map((u) => u.text);

describe('footnote numbers are left out of listening', () => {
  it('ends the sentence where the book does', () => {
    expect(spokenIn('<p>The town was founded early.<sup><a href="#n12">12</a></sup> It grew fast.</p>')).toEqual([
      'The town was founded early.',
      'It grew fast.',
    ]);
  });

  it.each([
    ['superscript inside the link', 'He said so<a href="notes.xhtml#n3"><sup>3</sup></a> and left.'],
    ['brackets in the link', 'He said so<a href="#n3">[3]</a> and left.'],
    ['brackets in the link, after a space', 'He said so <a href="#n3">[3]</a> and left.'],
    ['brackets around the link', 'He said so[<a href="#n3">3</a>] and left.'],
    ['brackets in the superscript', 'He said so<sup>[<a href="#n3">3</a>]</sup> and left.'],
    ['a mark', 'He said so<a href="#n3">*</a> and left.'],
    ['a plain number with no space', 'He said so<a href="#n3">3</a> and left.'],
    ['a superscript letter', 'He said so<sup><a href="#n3">b</a></sup> and left.'],
    ['a typed reference', 'He said so <a epub:type="noteref" href="#n3">3</a> and left.'],
    ['a reference by its role', 'He said so <a role="doc-noteref" href="#n3">3</a> and left.'],
    ['two in a row', 'He said so<sup><a href="#n3">3</a>, <a href="#n4">4</a></sup> and left.'],
    ['two plain in a row', 'He said so<a href="#n3">*</a>,<a href="#n4">†</a> and left.'],
    [
      'two in brackets',
      'He said so[<a role="doc-noteref" href="#n3">3</a>, <a role="doc-noteref" href="#n4">4</a>] and left.',
    ],
  ])('%s', (_name, html) => {
    expect(spokenIn(`<p>${html}</p>`)).toEqual(['He said so and left.']);
  });

  it('keeps the punctuation after a number', () => {
    expect(spokenIn('<p>It was late<sup><a href="#a">1</a></sup>. She slept.</p>')).toEqual([
      'It was late.',
      'She slept.',
    ]);
  });

  it.each([
    ['a formula', 'Water is H<sub>2</sub>O and area is x<sup>2</sup> here.', 'Water is H2O and area is x2 here.'],
    ['a superscript that is not a link', 'He said so<sup>3</sup> and left.', 'He said so3 and left.'],
    ['a page reference', 'For more, see page <a href="#p52">52</a> below.', 'For more, see page 52 below.'],
    ['index entries', 'Nets, <a href="#p5">5</a>, <a href="#p58">58</a>, <a href="#p60">60</a>', 'Nets, 5, 58, 60'],
    ['a page after p.', 'Photo by Writer, p.<a href="#p5">5</a> here', 'Photo by Writer, p.5 here'],
    ['a page with a note number', 'Nets, 216n<a href="#n7">7</a> here', 'Nets, 216n7 here'],
    ['a link out of the book', 'He said so<a href="https://example.com/#n3">3</a> and left.', 'He said so3 and left.'],
    ['a linked word', 'He said <a href="#so">so</a> and left.', 'He said so and left.'],
    ['a letter in a row of letters', 'A<a href="#b">B</a>C', 'ABC'],
  ])('still reads %s', (_name, html, text) => {
    expect(spokenIn(`<p>${html}</p>`)).toEqual([text]);
  });

  it('still reads the number that opens a note', () => {
    expect(spokenIn('<p><sup><a href="#r3">3</a></sup> See the harbor records.</p>')).toEqual([
      '3 See the harbor records.',
    ]);
  });

  it('draws a sentence without the number after it, and keeps one in the middle', () => {
    const doc = parse(
      '<p>He said so<sup><a href="#a">1</a></sup> early.<sup><a href="#b">2</a></sup> It grew fast.</p>'
    );
    expect(getReadingUnits(doc).map((u) => u.range.toString())).toEqual(['He said so1 early.', 'It grew fast.']);
  });

  it('passes over the number in the word highlight, and lands on the right words after it', () => {
    const doc = parse('<p>He said so<sup><a href="#a">12</a></sup> and left.</p>');
    const words = getWordUnits(getReadingUnits(doc)[0].range);
    expect(words.map((w) => w.range.toString())).toEqual(['He', 'said', 'so', 'and', 'left']);
  });

  it('has nothing to say for a paragraph that is only a reference', () => {
    expect(spokenIn('<p><a epub:type="noteref" href="#a">1</a></p><p>After.</p>')).toEqual(['After.']);
  });
});

describe('without a sentence splitter', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('leaves the number out of the paragraph', () => {
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    expect(spokenIn('<p>So early.<sup><a href="#a">1</a></sup> It grew.</p>')).toEqual(['So early. It grew.']);
  });
});

it('costs time in proportion to the number of references', () => {
  const once = (n: number): number => {
    const doc = parse('<p>It was late.<sup><a href="#a">1</a></sup> She slept.</p>'.repeat(n));
    const from = performance.now();
    expect(getReadingUnits(doc).length).toBe(n * 2);
    return performance.now() - from;
  };
  // The quickest of three, since another program can slow any one of them.
  const ms = (n: number): number => Math.min(once(n), once(n), once(n));
  ms(50);
  // Eight times as many: about 8 in proportion, 64 if each one looked at all the others. Wide apart, for a busy
  // computer.
  expect(ms(2400) / Math.max(ms(300), 1)).toBeLessThan(30);
});

// A crafted book could freeze Obsidian with these. 28 numbers took four seconds, and each one more doubled the time.
it('reads a long row of references after a bracket that never closes at once', () => {
  const node = document.createTextNode('');
  const silence = (row: string): string =>
    silenceNoteRefs(
      [
        { node: document.createTextNode(''), text: 'So (' },
        { node, text: row },
        { node: document.createTextNode(''), text: ' and on' },
      ],
      new Set([node])
    );
  // 28 first: enough to fail on a pattern that tries every way to divide the row, without a hang.
  for (const n of [28, 40_000]) {
    const from = performance.now();
    expect(spoken(silence('1'.repeat(n)))).toBe('So ( and on');
    expect(performance.now() - from, `${n} numbers`).toBeLessThan(1000);
  }
});

describe('a long chapter divided into tracks', () => {
  const plain = '<p>It was late. She slept.</p>';
  /** The sentence each of `count` tracks starts on. */
  const trackStarts = (body: string, count: number): string[] => {
    const doc = parse(body);
    const units = getReadingUnits(doc);
    return Array.from({ length: count }, (_, index) => {
      const [from] = partUnitRange(units, doc, { slice: { index, count } });
      return units[from].range.startContainer.parentElement?.closest('p')?.id || units[from].text;
    });
  };

  it('is divided evenly when there are no note numbers', () => {
    const body = Array.from({ length: 30 }, (_, i) => plain.replace('<p>', `<p id="p${i}">`)).join('');
    expect(trackStarts(body, 3)).toEqual(['p0', 'p10', 'p20']);
  });

  it('starts each track where it did when the numbers were read', () => {
    // Read aloud, each of the first ten paragraphs was one sentence: 10 + 20 × 2 = 50, so the second of two began
    // at the 26th, which is in paragraph 17. By today's count of 60 it would begin in paragraph 15.
    const noted = '<p>It was late.<sup><a href="#a">1</a></sup> She slept.</p>';
    const body = Array.from({ length: 30 }, (_, i) => (i < 10 ? noted : plain).replace('<p>', `<p id="p${i}">`)).join(
      ''
    );
    expect(trackStarts(body, 2)).toEqual(['p0', 'p17']);
  });

  it('counts a number that was a sentence of its own', () => {
    // “Why?”4 was two sentences, so the 20 quoted paragraphs hold 40 and the second track of 60 begins at the 31st.
    const quoted = '<p>“Why?”<sup><a href="#a">4</a></sup></p>';
    const body = Array.from({ length: 30 }, (_, i) => (i < 20 ? quoted : plain).replace('<p>', `<p id="p${i}">`)).join(
      ''
    );
    expect(trackStarts(body, 2)).toEqual(['p0', 'p15']);
  });
});
