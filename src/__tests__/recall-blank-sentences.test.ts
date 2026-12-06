import { describe, expect, it } from 'vitest';
import { addedSentences, blankFor, blankFromOf, blankParts, blankSentences } from '../recall/blank-sentences';
import { cardsFor, nextCard } from '../recall/cards';
import type { RecallEntry, RecallReview } from '../recall/recall-entry';
import type { FoundPlace } from '../recall/recall-index';

/** A place in paragraph `p` of the section, as the search would give it. */
const cfiAt = (p: number): string => `epubcfi(/6/4!/4/${p},/1:0,/1:5)`;

const SAVED_AT = 10;

const run = (extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id: 'run',
  text: 'run',
  kind: 'term',
  headword: 'run',
  source: { cfiRange: cfiAt(SAVED_AT), selectedText: 'ran', sentence: 'She ran to the gate before dawn.' },
  senses: [{ dictionary: 'wordnet', text: 'move fast on foot' }],
  createdAt: 1,
  ...extra,
});

const place = (p: number, sentence: string, words: string | undefined): FoundPlace => ({
  cfi: cfiAt(p),
  sentence,
  ...(words === undefined ? {} : { words }),
});

const blank = (at: number): RecallReview => ({ entryId: 'run', at, card: 'blank', result: 'good' });

describe('blankParts', () => {
  it('cuts the sentence where the words are, every place they are', () => {
    expect(blankParts('He ran, and ran again.', 'ran')).toEqual([
      { text: 'He ', gap: false },
      { text: 'ran', gap: true },
      { text: ', and ', gap: false },
      { text: 'ran', gap: true },
      { text: ' again.', gap: false },
    ]);
  });

  it('asks nothing when the words are most of the sentence, or not in it', () => {
    expect(blankParts('They ran off.', 'ran off')).toBeNull();
    expect(blankParts('Nobody moved at all.', 'ran')).toBeNull();
  });
});

describe('blankSentences', () => {
  const places = [
    place(2, 'Earlier, the dog runs past the mill.', 'runs'),
    place(SAVED_AT, 'She ran to the gate before dawn.', 'ran'),
    place(20, 'Later, they run down to the river at noon.', 'run'),
  ];

  const added = { cfi: cfiAt(30), sentence: 'At the end, he runs home to his mother.', words: 'runs' };

  it('takes the saved sentence, then the places before it, and none past it', () => {
    expect(blankSentences(run(), places, 'furthest').map((s) => s.words)).toEqual(['ran', 'runs']);
  });

  it('puts the sentences the reader added after the saved one, and takes the places up to the furthest of them', () => {
    const entry = run({ sentences: [added] });
    expect(blankSentences(entry, places, 'furthest').map((s) => s.sentence)).toEqual([
      'She ran to the gate before dawn.',
      added.sentence,
      'Earlier, the dog runs past the mill.',
      'Later, they run down to the river at noon.',
    ]);
  });

  it('takes no places past the furthest sentence added', () => {
    const near = { cfi: cfiAt(15), sentence: 'Soon after, the boys run along the wall.', words: 'run' };
    expect(blankSentences(run({ sentences: [near] }), places, 'furthest').map((s) => s.words)).toEqual([
      'ran',
      'run',
      'runs',
    ]);
  });

  it('takes only the saved and added sentences with only sentences chosen', () => {
    const entry = run({ sentences: [added] });
    expect(blankSentences(entry, places, 'chosen').map((s) => s.words)).toEqual(['ran', 'runs']);
    expect(blankSentences(entry, places, 'chosen').map((s) => s.cfi)).toEqual([cfiAt(SAVED_AT), cfiAt(30)]);
  });

  it("follows the entry's own choice over the setting, both ways, and the setting for a value it cannot read", () => {
    expect(blankFromOf(run(), 'furthest')).toBe('furthest');
    expect(blankFromOf(run({ blankFrom: 'chosen' }), 'furthest')).toBe('chosen');
    expect(blankFromOf(run({ blankFrom: 'furthest' }), 'chosen')).toBe('furthest');
    expect(blankFromOf(run({ blankFrom: 'everywhere' as never }), 'chosen')).toBe('chosen');
    expect(blankSentences(run({ blankFrom: 'chosen' }), places, 'furthest').map((s) => s.words)).toEqual(['ran']);
    expect(blankSentences(run({ blankFrom: 'furthest' }), places, 'chosen').map((s) => s.words)).toEqual([
      'ran',
      'runs',
    ]);
  });

  it('has only the saved and added sentences until the book has been searched', () => {
    expect(blankSentences(run(), null, 'furthest').map((s) => s.words)).toEqual(['ran']);
  });

  it('leaves out a place without its words, a sentence read before, and one the words are most of', () => {
    const more = [
      place(2, 'An old file says runs here without its words.', undefined),
      place(3, 'She ran to the gate before dawn.', 'ran'),
      place(4, 'Run!', 'Run'),
    ];
    expect(blankSentences(run(), more, 'furthest').map((s) => s.cfi)).toEqual([cfiAt(SAVED_AT)]);
  });

  it('starts from the other sentences when the saved one makes no card', () => {
    const entry = run({ source: { ...run().source, sentence: 'Ran!' } });
    expect(blankSentences(entry, places, 'furthest').map((s) => s.words)).toEqual(['runs']);
  });
});

describe('blankFor', () => {
  const sentences = blankSentences(run(), [place(2, 'Earlier, the dog runs past the mill.', 'runs')], 'furthest');

  it('takes the sentences in turn, one more for each Fill in the blank answered', () => {
    expect(blankFor(run(), [], sentences)?.words).toBe('ran');
    expect(blankFor(run(), [blank(1)], sentences)?.words).toBe('runs');
    expect(blankFor(run(), [blank(1), blank(2)], sentences)?.words).toBe('ran');
  });

  it('is moved on only by Fill in the blank answers', () => {
    const meaning: RecallReview = { entryId: 'run', at: 1, card: 'meaning', result: 'good' };
    expect(blankFor(run(), [meaning], sentences)?.words).toBe('ran');
  });

  it('has nothing with no sentences', () => {
    expect(blankFor(run(), [], [])).toBeNull();
  });
});

describe('addedSentences', () => {
  it('leaves out anything of the wrong shape', () => {
    const good = { cfi: cfiAt(30), sentence: 'He runs home.', words: 'runs' };
    const entry = run({ sentences: [good, { cfi: 3 } as never, null as never] });
    expect(addedSentences(entry)).toEqual([good]);
  });
});

describe('cards with the book’s sentences', () => {
  it('offers Fill in the blank from another sentence when the saved one makes none', () => {
    const entry = run({ source: { ...run().source, sentence: 'Ran!' } });
    const rules = {
      allowed: () => true,
      sentences: (e: RecallEntry) =>
        blankSentences(e, [place(2, 'Earlier, the dog runs past the mill.', 'runs')], 'furthest'),
    };
    expect(cardsFor(entry)).toEqual(['meaning', 'reverse']);
    expect(cardsFor(entry, rules)).toEqual(['meaning', 'blank', 'reverse']);
    expect(nextCard(entry, [{ entryId: 'run', at: 1, card: 'meaning', result: 'good' }], rules)).toBe('blank');
  });
});
