import { describe, expect, it } from 'vitest';
import { blankOf, cardsFor, dueEntries, nextCard, withoutEntry } from '../recall/cards';
import type { RecallCard, RecallEntry, RecallResult, RecallReview } from '../recall/recall-entry';

const DAY = 24 * 60 * 60 * 1000;

const word = (text: string, sentence: string, extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id: text,
  text,
  kind: 'term',
  source: { cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)', selectedText: text, sentence },
  senses: [{ dictionary: 'wordnet', text: `the meaning of ${text}` }],
  createdAt: 1,
  ...extra,
});

const passage = (question?: string): RecallEntry => ({
  id: 'p',
  text: 'He remained calm despite every plea.',
  kind: 'passage',
  ...(question ? { question } : {}),
  source: {
    cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)',
    selectedText: 'He remained calm despite every plea.',
    sentence: 'He remained calm despite every plea.',
  },
  senses: [],
  createdAt: 1,
});

const review = (entryId: string, at: number, card: RecallCard, result: RecallResult = 'good'): RecallReview => ({
  entryId,
  at,
  card,
  result,
});

describe('blankOf', () => {
  it('cuts the words as selected out of the sentence saved with the entry', () => {
    const parts = blankOf(word('stoic', 'He remained stoic despite every plea.'));
    expect(parts).toEqual([
      { text: 'He remained ', gap: false },
      { text: 'stoic', gap: true },
      { text: ' despite every plea.', gap: false },
    ]);
  });

  it('hides the words as they are in the sentence, not the dictionary form', () => {
    const entry = word('run out of', 'They ran out of bread by noon on Sunday.', {
      source: {
        cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)',
        selectedText: 'ran out of',
        sentence: 'They ran out of bread by noon on Sunday.',
      },
    });
    expect(
      blankOf(entry)
        ?.filter((p) => p.gap)
        .map((p) => p.text)
    ).toEqual(['ran out of']);
  });

  it('hides every place the words are in the sentence, ignoring capitals, and only whole words', () => {
    const parts = blankOf(word('lantern', 'Lantern by lantern, the lanterns went out across the town.'));
    expect(parts?.filter((p) => p.gap).map((p) => p.text)).toEqual(['Lantern', 'lantern']);
  });

  it('makes no card when the words are more than about half the sentence', () => {
    expect(blankOf(word('kettle boiled over', 'The kettle boiled over.'))).toBeNull();
    expect(blankOf(word('kettle', 'Kettle!'))).toBeNull();
  });

  it('makes no card when the words are not in the sentence', () => {
    expect(blankOf(word('weir', 'Nothing of the kind is here.'))).toBeNull();
  });
});

describe('withoutEntry', () => {
  it("takes the entry's words out of a definition, as the dictionary form and as selected", () => {
    const entry = word('boathouse', '', { headword: 'boathouse' });
    expect(withoutEntry('A house for boats. Half the latticed Boathouse hides.', entry)).toBe(
      'A house for boats. Half the latticed ___ hides.'
    );
    expect(withoutEntry('Boathouses line the river.', entry)).toBe('Boathouses line the river.');
  });
});

describe('cardsFor', () => {
  it('gives a defined word Meaning, Blank and Reverse, in that order', () => {
    expect(cardsFor(word('stoic', 'He remained stoic despite every plea.'))).toEqual(['meaning', 'blank', 'reverse']);
  });

  it('leaves Blank out when the sentence would ask nothing', () => {
    expect(cardsFor(word('stoic', 'Stoic.'))).toEqual(['meaning', 'reverse']);
  });

  it("counts the reader's own definition as a definition", () => {
    expect(cardsFor(word('Esker', 'Esker.', { senses: [], notes: 'A painter' }))).toEqual(['meaning', 'reverse']);
  });

  it('gives a word with no definition no card', () => {
    expect(cardsFor(word('Esker', 'Esker left.', { senses: [] }))).toEqual([]);
  });

  it('gives a passage the Question card only when it has a question', () => {
    expect(cardsFor(passage('How did he take it?'))).toEqual(['question']);
    expect(cardsFor(passage())).toEqual([]);
    expect(cardsFor(passage('   '))).toEqual([]);
  });

  it('keeps the Question card of a word saved with one', () => {
    expect(cardsFor(word('stoic', 'Stoic.', { question: 'What did he stay?' }))).toEqual([
      'meaning',
      'reverse',
      'question',
    ]);
  });
});

describe('nextCard', () => {
  const stoic = word('stoic', 'He remained stoic despite every plea.');

  it('starts with the first card for an entry never reviewed', () => {
    expect(nextCard(stoic, [])).toBe('meaning');
  });

  it('takes the card after the one the last review showed, in turn', () => {
    expect(nextCard(stoic, [review('stoic', 1, 'meaning')])).toBe('blank');
    expect(nextCard(stoic, [review('stoic', 1, 'meaning'), review('stoic', 2, 'blank')])).toBe('reverse');
    expect(nextCard(stoic, [review('stoic', 3, 'reverse')])).toBe('meaning');
  });

  it("goes by the latest review, whatever order they are given in, and ignores other entries' reviews", () => {
    const reviews = [review('stoic', 5, 'blank'), review('stoic', 1, 'meaning'), review('other', 9, 'meaning')];
    expect(nextCard(stoic, reviews)).toBe('reverse');
  });

  it('starts again at the first card when the last one can no longer be made', () => {
    expect(nextCard(word('stoic', 'Stoic.'), [review('stoic', 1, 'blank')])).toBe('meaning');
  });

  it('gives nothing for an entry with no card', () => {
    expect(nextCard(passage(), [])).toBeNull();
  });
});

describe('dueEntries', () => {
  const a = word('a', 'An a here, and more words after it.');
  const b = word('b', 'A b here, and more words after it.');
  const c = word('c', 'A c here, and more words after it.');
  const now = 100 * DAY;

  it('gives every entry never reviewed, in the order they were made', () => {
    expect(dueEntries([a, b, c], [], now).map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('leaves out entries not due yet, and entries with nothing to ask', () => {
    const reviews = [review('b', now - DAY / 2, 'meaning')];
    expect(dueEntries([a, b, passage()], reviews, now).map((e) => e.id)).toEqual(['a']);
  });

  it('puts the longest overdue first, after those never reviewed', () => {
    const reviews = [review('a', now - 2 * DAY, 'meaning'), review('b', now - 5 * DAY, 'meaning')];
    expect(dueEntries([a, b, c], reviews, now).map((e) => e.id)).toEqual(['c', 'b', 'a']);
  });
});
