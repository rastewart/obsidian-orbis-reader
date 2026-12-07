import { describe, expect, it } from 'vitest';
import {
  blankOf,
  cardsFor,
  choiceShortBy,
  choosableCards,
  dueEntries,
  entryCards,
  nextCard,
  reviewOrder,
  withoutEntry,
} from '../recall/cards';
import type { RecallCard, RecallEntry, RecallResult, RecallReview } from '../recall/recall-entry';
import { cardsAllowed } from '../recall/recall-settings';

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

describe('dueEntries and reviewOrder', () => {
  const a = word('a', 'An a here, and more words after it.');
  const b = word('b', 'A b here, and more words after it.');
  const c = word('c', 'A c here, and more words after it.');
  const at = (day: number, hour: number) => new Date(2026, 11, day, hour).getTime();
  const now = at(20, 9);

  it('gives every entry never reviewed, in the order they were made', () => {
    expect(dueEntries([a, b, c], [], now).map((e) => e.id)).toEqual(['a', 'b', 'c']);
  });

  it('leaves out entries not due yet, and entries with nothing to ask', () => {
    // Got it last night puts b in the second box, due the day after tomorrow.
    const reviews = [review('b', at(19, 22), 'meaning')];
    expect(dueEntries([a, b, passage()], reviews, now).map((e) => e.id)).toEqual(['a']);
  });

  it('counts calendar days, so an entry answered late yesterday with a one-day gap is due this morning', () => {
    const reviews = [review('b', at(19, 23), 'meaning', 'again')];
    expect(dueEntries([b], reviews, now).map((e) => e.id)).toEqual(['b']);
  });

  it('puts those never reviewed first, then the longest overdue', () => {
    const reviews = [review('a', at(17, 9), 'meaning'), review('b', at(10, 9), 'meaning')];
    expect(dueEntries([a, b, c], reviews, now).map((e) => e.id)).toEqual(['c', 'b', 'a']);
  });

  /** A run of numbers from 0 to 1 that is the same for the same seed, so a shuffle can be tested. */
  const seeded = (seed: number) => {
    let n = seed;
    return () => {
      n = (n * 1103515245 + 12345) % 2147483648;
      return n / 2147483648;
    };
  };
  const any = { allowed: () => true };

  it('takes every entry with a card for a review, due or not, those due first and then the soonest due', () => {
    // a is due in two days, b tomorrow, and c has never been reviewed. The passage has no question, so no card.
    const reviews = [review('a', at(20, 9), 'meaning'), review('b', at(20, 9), 'meaning', 'again')];
    expect(reviewOrder([a, b, c, passage()], reviews, any, false, seeded(1)).map((e) => e.id)).toEqual(['c', 'b', 'a']);
  });

  it('shuffles entries due the same day, a new order for a new shuffle', () => {
    const many = ['d', 'e', 'f', 'g', 'h', 'i'].map((id) => word(id, `A ${id} here, and more words after it.`));
    const orders = new Set(
      [1, 2, 3, 4, 5].map((seed) =>
        reviewOrder(many, [], any, false, seeded(seed))
          .map((e) => e.id)
          .join('')
      )
    );
    expect(orders.size).toBeGreaterThan(1);
    for (const order of orders) expect([...order].sort().join('')).toBe('defghi');
  });

  it('keeps what is most due first under the shuffle, whatever the seed', () => {
    // c never reviewed, b overdue since the 11th, a due the day after tomorrow.
    const reviews = [review('b', at(10, 9), 'meaning', 'again'), review('a', at(20, 9), 'meaning')];
    for (let seed = 1; seed <= 30; seed++) {
      expect(reviewOrder([a, b, c], reviews, any, false, seeded(seed)).map((e) => e.id)).toEqual(['c', 'b', 'a']);
    }
  });

  it('shuffles the whole review with Shuffle all the cards, whatever is due', () => {
    const reviews = [review('b', at(10, 9), 'meaning', 'again'), review('a', at(20, 9), 'meaning')];
    const orders = new Set(
      Array.from({ length: 30 }, (_, i) =>
        reviewOrder([a, b, c, passage()], reviews, any, true, seeded(i + 1))
          .map((e) => e.id)
          .join('')
      )
    );
    expect(orders.size).toBeGreaterThan(1);
    expect([...orders].some((o) => o !== 'cba')).toBe(true);
    for (const order of orders) expect([...order].sort().join('')).toBe('abc');
  });
});

describe('choiceShortBy', () => {
  const words = ['one', 'two', 'three', 'four'].map((w) => word(w, `A ${w} here, and more words after it.`));

  it('counts the other words with a definition a Choice card still needs, down to none', () => {
    const [first] = words;
    expect(choiceShortBy(first, { allowed: () => true, entries: [first] })).toBe(3);
    expect(choiceShortBy(first, { allowed: () => true, entries: words.slice(0, 3) })).toBe(1);
    expect(choiceShortBy(first, { allowed: () => true, entries: words })).toBe(0);
  });

  it('leaves out other words without a definition, and asks nothing of a passage', () => {
    const [first] = words;
    const bare = word('bare', 'A bare word here, and more words after it.', { senses: [] });
    expect(choiceShortBy(first, { allowed: () => true, entries: [first, bare, words[1]] })).toBe(2);
    expect(choiceShortBy(passage('Why?'), { allowed: () => true, entries: words })).toBe(0);
  });
});

describe('choosing the cards', () => {
  const calm = word('calm', 'He remained calm despite every plea.');
  const noBlank = { allowed: cardsAllowed([{ id: 'blank', visible: false }]) };

  it('leaves out the kinds the settings turn off, and takes turns with the rest', () => {
    expect(cardsFor(calm, noBlank)).toEqual(['meaning', 'reverse']);
    expect(nextCard(calm, [{ entryId: 'calm', at: 1, card: 'meaning', result: 'good' }], noBlank)).toBe('reverse');
  });

  it("keeps to the entry's own choice, of the kinds the settings allow", () => {
    const onlyMeaning = { ...calm, cards: ['meaning' as const] };
    expect(cardsFor(onlyMeaning)).toEqual(['meaning']);
    // Its choice turned off in the settings: no card, so it is not reviewed.
    expect(cardsFor(onlyMeaning, { allowed: cardsAllowed([{ id: 'meaning', visible: false }]) })).toEqual([]);
  });

  it("never takes away a passage's question", () => {
    const off = {
      allowed: cardsAllowed([
        { id: 'meaning', visible: false },
        { id: 'blank', visible: false },
      ]),
    };
    expect(cardsFor(passage('Why calm?'), off)).toEqual(['question']);
  });

  it('allows every kind if the settings somehow turn them all off', () => {
    const none = {
      allowed: cardsAllowed([
        { id: 'meaning', visible: false },
        { id: 'blank', visible: false },
        { id: 'reverse', visible: false },
        { id: 'choice', visible: false },
      ]),
    };
    expect(cardsFor(calm, none)).toEqual(['meaning', 'blank', 'reverse']);
  });

  it('offers the editor only the kinds the settings allow, and Fill in the blank only when the sentence makes one', () => {
    expect(choosableCards(calm, noBlank)).toEqual(['meaning', 'reverse']);
    expect(choosableCards(word('calm', 'Calm.'))).toEqual(['meaning', 'reverse']);
    expect(choosableCards(passage('Why?'))).toEqual(['question']);
  });

  it("reads an entry's choice, leaving out what it does not know", () => {
    expect(entryCards(calm)).toBeNull();
    expect(entryCards({ ...calm, cards: ['reverse', 'flashcard' as RecallCard] })).toEqual(['reverse']);
  });
});
