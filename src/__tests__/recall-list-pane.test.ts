import { describe, expect, it } from 'vitest';
import { listOrder, rowDetail } from '../reader/recall/RecallListPane';
import type { RecallEntry } from '../recall/recall-entry';

const entry = (id: string, cfiRange: string, extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id,
  text: id,
  kind: 'term',
  source: { cfiRange, selectedText: id, sentence: `${id}.` },
  senses: [],
  createdAt: 0,
  ...extra,
});

describe('listOrder', () => {
  it('lists the entries in the order the book has them', () => {
    const late = entry('late', 'epubcfi(/6/8!/4/2,/1:0,/1:4)');
    const early = entry('early', 'epubcfi(/6/4!/4/2,/1:0,/1:5)');
    const first = entry('first', 'epubcfi(/6/2!/4/2,/1:0,/1:3)');
    expect(listOrder([late, first, early]).map((e) => e.id)).toEqual(['first', 'early', 'late']);
  });
});

describe('rowDetail', () => {
  const at = 'epubcfi(/6/4!/4/2,/1:0,/1:5)';

  it('is a word’s first definition, with its part of speech', () => {
    const word = entry('run', at, {
      senses: [
        { dictionary: 'wordnet', pos: 'verb', text: 'move fast' },
        { dictionary: 'wordnet', text: 'a score' },
      ],
    });
    expect(rowDetail(word)).toEqual({ text: 'verb · move fast', missing: false });
  });

  it('is the reader’s own definition when no dictionary one is kept', () => {
    expect(rowDetail(entry('Marrowgate', at, { notes: 'Town by the weir' }))).toEqual({
      text: 'Town by the weir',
      missing: false,
    });
  });

  it('says a word without a definition needs one', () => {
    expect(rowDetail(entry('Marrowgate', at)).missing).toBe(true);
  });

  it('is a passage’s question, or says it needs one', () => {
    const passage = entry('He left at dawn.', at, { kind: 'passage' });
    expect(rowDetail(passage).missing).toBe(true);
    expect(rowDetail({ ...passage, question: 'When did he leave?' })).toEqual({
      text: 'When did he leave?',
      missing: false,
    });
  });
});
