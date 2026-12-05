import { describe, expect, it } from 'vitest';
import { newRecallEntry, ownRecallEntry, type RecallHit, sentenceAround } from '../reader/recall/new-entry';
import { rowDetail } from '../reader/recall/RecallListPane';
import { getReadingUnits } from '../reader/tts/tts-blocks';
import { cardsFor } from '../recall/cards';
import { findSame } from '../recall/recall-entry';
import { searchKey } from '../recall/recall-index';

const source = { cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:7)', sentence: 'He ran on.', chapter: 'One', loc: 12 };
const webster: RecallHit = { dictionary: 'webster', headword: 'run', senses: [{ text: 'To move swiftly.' }] };
const wordnet: RecallHit = {
  dictionary: 'wordnet',
  headword: 'run',
  senses: [
    { pos: 'verb', text: 'move fast by using one’s feet', examples: ['Don’t run, you’ll fall'] },
    { pos: 'noun', text: 'a score in baseball' },
  ],
};
const make = (selectedText: string, hits: RecallHit[]) =>
  newRecallEntry({ id: 'e1', selectedText, source, hits, now: 1000 });

describe('newRecallEntry', () => {
  it('takes the dictionary form for its words, and copies every sense with its dictionary', () => {
    const entry = make('running', [webster, wordnet]);
    expect(entry.text).toBe('run');
    expect(entry.headword).toBe('run');
    expect(entry.kind).toBe('term');
    expect(entry.senses.map((s) => [s.dictionary, s.text])).toEqual([
      ['webster', 'To move swiftly.'],
      ['wordnet', 'move fast by using one’s feet'],
      ['wordnet', 'a score in baseball'],
    ]);
    expect(entry.senses[1].examples).toEqual(['Don’t run, you’ll fall']);
  });

  it('takes the selection when no dictionary answered, with no headword', () => {
    const entry = make('Miss Havisham', []);
    expect(entry.text).toBe('Miss Havisham');
    expect(entry).not.toHaveProperty('headword');
    expect(entry.senses).toEqual([]);
  });

  it('keeps where it was saved, with the words as selected', () => {
    const entry = make('running', [webster]);
    expect(entry.source).toEqual({ ...source, selectedText: 'running' });
    expect(entry.createdAt).toBe(1000);
  });

  it('is a passage past the longest headword, with no senses or headword', () => {
    const entry = make('The Peace of Westphalia ended the war', [webster]);
    expect(entry.kind).toBe('passage');
    expect(entry.senses).toEqual([]);
    expect(entry).not.toHaveProperty('headword');
  });
});

describe('sentenceAround', () => {
  const doc = (html: string): Document => {
    const d = new DOMParser().parseFromString(`<html lang="en"><body>${html}</body></html>`, 'text/html');
    return d;
  };
  /** A range over `words` in the first text node that has them. */
  const rangeOver = (d: Document, words: string): Range => {
    const walker = d.createTreeWalker(d.body, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const at = node.textContent?.indexOf(words) ?? -1;
      if (at < 0) continue;
      const range = d.createRange();
      range.setStart(node, at);
      range.setEnd(node, at + words.length);
      return range;
    }
    throw new Error(`no "${words}"`);
  };

  it('is the sentence that holds the selection', () => {
    const d = doc('<p>It was cold. He remained obdurate despite every plea. Then he left.</p>');
    expect(sentenceAround(getReadingUnits(d), rangeOver(d, 'obdurate'))).toBe(
      'He remained obdurate despite every plea.'
    );
  });

  it('keeps every sentence a selection spans', () => {
    const d = doc('<p>It was cold. He remained obdurate. Then he left.</p>');
    const range = rangeOver(d, 'obdurate. Then');
    expect(sentenceAround(getReadingUnits(d), range)).toBe('He remained obdurate. Then he left.');
  });
});

describe('an entry made from scratch', () => {
  const page = { cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)', chapter: 'One', page: '12' };

  it('is a question and answer, the question its text and the answer its notes, at the page', () => {
    const entry = ownRecallEntry(
      { kind: 'card', text: '  Why did  Esker leave? ', notes: ' To paint. ', senses: [] },
      page,
      'e',
      5
    );
    expect(entry).toEqual({
      id: 'e',
      text: 'Why did Esker leave?',
      kind: 'card',
      own: true,
      source: { ...page, selectedText: '', sentence: '' },
      senses: [],
      notes: 'To paint.',
      createdAt: 5,
    });
    expect(cardsFor(entry)).toEqual(['answer']);
    expect(cardsFor({ ...entry, notes: undefined })).toEqual([]);
    expect(searchKey(entry)).toBeNull();
    expect(rowDetail(entry)).toEqual({ text: 'To paint.', missing: false });
    expect(rowDetail({ ...entry, notes: undefined })).toEqual({ text: 'Add an answer to review this', missing: true });
  });

  it('is a word in its dictionary form when Look up found one, with the senses kept, and no Fill in the blank', () => {
    const entry = ownRecallEntry(
      {
        kind: 'term',
        text: 'Weirs',
        notes: '',
        headword: 'weir',
        senses: [{ dictionary: 'wordnet', text: 'a low dam' }],
      },
      page,
      'w',
      5
    );
    expect(entry.text).toBe('weir');
    expect(entry.headword).toBe('weir');
    expect(entry.notes).toBeUndefined();
    expect(cardsFor(entry)).toEqual(['meaning', 'reverse']);
    expect(searchKey(entry)).toBe('h:weir');
    expect(findSame([entry], { kind: 'term', headword: 'weir', selectedText: 'weirs', cfiRange: page.cfiRange })).toBe(
      entry
    );
  });
});
