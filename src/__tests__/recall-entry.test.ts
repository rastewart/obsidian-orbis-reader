import { describe, expect, it } from 'vitest';
import {
  findSame,
  kindOf,
  plainWords,
  type RecallCandidate,
  type RecallEntry,
  rangesOverlap,
  rangeWithin,
} from '../recall/recall-entry';

const entry = (id: string, extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id,
  text: id,
  kind: 'term',
  source: { cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)', selectedText: id, sentence: `${id}.` },
  senses: [],
  createdAt: 1,
  ...extra,
});
const term = (selectedText: string, headword?: string): RecallCandidate => ({
  kind: 'term',
  selectedText,
  headword,
  cfiRange: 'epubcfi(/6/8!/4/2,/1:0,/1:5)',
});
const passageAt = (cfiRange: string): RecallCandidate => ({ kind: 'passage', selectedText: 'x', cfiRange });

describe('kindOf', () => {
  it('is a term up to five words, and a passage past them', () => {
    expect(kindOf('obdurate')).toBe('term');
    expect(kindOf('to run out of')).toBe('term');
    expect(kindOf('  empire   state of the west  ')).toBe('term');
    expect(kindOf('The Peace of Westphalia ended the war')).toBe('passage');
  });

  it('is a passage when it ends as a sentence does, however short', () => {
    expect(kindOf('He left.')).toBe('passage');
    expect(kindOf('Did he leave?')).toBe('passage');
    expect(kindOf('“Leave it,” said Una.')).toBe('passage');
    expect(kindOf('“Go now!”')).toBe('passage');
    expect(kindOf('It was dark…')).toBe('passage');
  });

  it('is a term for one word, with or without a full stop', () => {
    expect(kindOf('Rookhaven.')).toBe('term');
    expect(kindOf('Mr.')).toBe('term');
  });

  it('is a term for a phrase with a comma or a colon after it', () => {
    expect(kindOf('Miss Havisham,')).toBe('term');
    expect(kindOf('the Thirty Years’ War:')).toBe('term');
  });
});

describe('plainWords', () => {
  it('ignores capitals, extra spaces and quotation marks around the words', () => {
    expect(plainWords('“Miss   Havisham”')).toBe('miss havisham');
    expect(plainWords('"Pip,"')).toBe('pip');
  });

  it('drops a final possessive, with either apostrophe', () => {
    expect(plainWords("Miss Havisham's")).toBe('miss havisham');
    expect(plainWords('Miss Havisham’s.')).toBe('miss havisham');
  });

  it('keeps an s that is not a possessive', () => {
    expect(plainWords('Dickens')).toBe('dickens');
  });
});

describe('findSame', () => {
  it('matches a word by its dictionary form', () => {
    const run = entry('run', { headword: 'run' });
    expect(findSame([run], term('running', 'run'))).toBe(run);
    expect(findSame([run], term('ran'))).toBeNull();
  });

  it('matches an entry no dictionary knows by its words, a possessive included', () => {
    const miss = entry('Miss Havisham');
    expect(findSame([miss], term('miss havisham'))).toBe(miss);
    expect(findSame([miss], term("Miss Havisham's"))).toBe(miss);
  });

  it('finds a word saved with a dictionary from a device without one', () => {
    const word = entry('Obdurate', { headword: 'obdurate' });
    expect(findSame([word], term('obdurate'))).toBe(word);
  });

  it('matches by the entry as the reader changed it', () => {
    const changed = entry('a', { text: 'Havisham' });
    expect(findSame([changed], term("Havisham's"))).toBe(changed);
  });

  it('never matches a term with a passage', () => {
    const p = entry('p', { kind: 'passage', text: 'run' });
    expect(findSame([p], term('run'))).toBeNull();
  });

  it('matches a passage at an overlapping place, and not one elsewhere', () => {
    const p = entry('p', {
      kind: 'passage',
      source: { ...entry('p').source, cfiRange: 'epubcfi(/6/4!/4/2,/1:10,/1:80)' },
    });
    expect(findSame([p], passageAt('epubcfi(/6/4!/4/2,/1:20,/1:90)'))).toBe(p);
    expect(findSame([p], passageAt('epubcfi(/6/4!/4/2,/1:0,/1:12)'))).toBe(p);
    expect(findSame([p], passageAt('epubcfi(/6/4!/4/2,/1:81,/1:120)'))).toBeNull();
    expect(findSame([p], passageAt('epubcfi(/6/6!/4/2,/1:10,/1:80)'))).toBeNull();
  });
});

describe('rangesOverlap', () => {
  it('counts ranges that touch at one point', () => {
    expect(rangesOverlap('epubcfi(/6/4!/4/2,/1:0,/1:10)', 'epubcfi(/6/4!/4/2,/1:10,/1:20)')).toBe(true);
  });

  it('is false for a CFI it cannot read', () => {
    expect(rangesOverlap('nonsense', 'epubcfi(/6/4!/4/2,/1:10,/1:20)')).toBe(false);
  });
});

describe('rangeWithin', () => {
  const passage = 'epubcfi(/6/4!/4/10,/1:0,/1:160)';
  it('is true for a word inside a passage, and for the same range', () => {
    expect(rangeWithin('epubcfi(/6/4!/4/10,/1:3,/1:13)', passage)).toBe(true);
    expect(rangeWithin(passage, passage)).toBe(true);
  });

  it('is false for a range that runs past either end, or is in another paragraph', () => {
    expect(rangeWithin('epubcfi(/6/4!/4/10,/1:155,/1:170)', passage)).toBe(false);
    expect(rangeWithin(passage, 'epubcfi(/6/4!/4/10,/1:3,/1:13)')).toBe(false);
    expect(rangeWithin('epubcfi(/6/4!/4/12,/1:3,/1:13)', passage)).toBe(false);
  });

  it('is false for a CFI it cannot read', () => {
    expect(rangeWithin('nonsense', passage)).toBe(false);
  });
});
