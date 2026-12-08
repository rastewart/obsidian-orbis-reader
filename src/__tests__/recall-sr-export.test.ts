import { describe, expect, it } from 'vitest';
import type { CardRules } from '../recall/cards';
import type { RecallCard, RecallEntry } from '../recall/recall-entry';
import { asDeckTag, bookDeck, safeLines, srCards, withCards } from '../recall/sr-export';

const ZW = '​';

const word = (text: string, sentence: string, extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id: text,
  text,
  kind: 'term',
  source: { cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)', selectedText: text, sentence },
  senses: [{ dictionary: 'wordnet', pos: 'adj', text: `the meaning of ${text}` }],
  createdAt: 1,
  ...extra,
});

const passage = (extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id: 'p',
  text: 'He remained calm despite every plea.',
  kind: 'passage',
  source: {
    cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)',
    selectedText: 'He remained calm despite every plea.',
    sentence: 'He remained calm despite every plea.',
  },
  senses: [],
  createdAt: 1,
  ...extra,
});

/** Only the kinds of card named, as the settings would allow them. */
const only = (...cards: RecallCard[]): CardRules => ({ allowed: (c) => cards.includes(c) });

const ctx = (rules: CardRules = { allowed: () => true }) => ({
  rules,
  dictionaryLabel: (id: string) => (id === 'wordnet' ? 'WordNet 2025' : "Webster's 1913"),
});

describe('srCards', () => {
  it('writes Definition as the word, a ?, then each dictionary’s senses with its name after them', () => {
    const entry = word('stoic', 'He remained stoic despite every plea.', {
      senses: [
        { dictionary: 'webster', text: '1. Not affected by passion.' },
        { dictionary: 'wordnet', pos: 'adj', text: 'seeming unaffected by pleasure or pain' },
      ],
    });
    expect(srCards(entry, ctx(only('meaning')))).toEqual([
      "stoic\n?\n1. Not affected by passion.\n— *Webster's 1913*\n*adj* seeming unaffected by pleasure or pain\n— *WordNet 2025*",
    ]);
  });

  it('writes Word from definition the other way, with the word taken out of its definitions', () => {
    const entry = word('stoic', 'He remained stoic.', {
      senses: [{ dictionary: 'webster', text: 'A stoic person.' }],
    });
    expect(srCards(entry, ctx(only('reverse')))).toEqual(["A ___ person.\n— *Webster's 1913*\n?\nstoic"]);
  });

  it('writes both directions as two cards, not one two-way card', () => {
    const cards = srCards(word('stoic', 'He remained stoic.'), ctx(only('meaning', 'reverse')));
    expect(cards).toHaveLength(2);
    expect(cards.some((c) => c.includes('??'))).toBe(false);
  });

  it('adds the reader’s own definition last, with no name, without blank lines', () => {
    const entry = word('stoic', 'He remained stoic.', { notes: 'calm\n\nunmoved' });
    expect(srCards(entry, ctx(only('meaning')))[0]).toBe(
      'stoic\n?\n*adj* the meaning of stoic\n— *WordNet 2025*\ncalm\nunmoved'
    );
  });

  it('writes Fill in the blank as a cloze for the saved sentence and each one added', () => {
    const entry = word('stoic', 'He remained stoic despite every plea.', {
      sentences: [{ cfi: 'epubcfi(/6/8!/4/2,/1:0,/1:5)', sentence: 'She was stoic at the news.', words: 'stoic' }],
    });
    expect(srCards(entry, ctx(only('blank')))).toEqual([
      'He remained ==stoic== despite every plea.',
      'She was ==stoic== at the news.',
    ]);
  });

  it('writes a sentence with the words in it twice as a one-way card, as each gap would show the other', () => {
    const entry = word('stoic', 'The stoic man stayed stoic through it all.');
    expect(srCards(entry, ctx(only('blank')))).toEqual(['The ___ man stayed ___ through it all.\n?\nstoic']);
  });

  it('writes Passage recall as the question, a ?, then the passage', () => {
    expect(srCards(passage({ question: 'How did he take it?' }), ctx())).toEqual([
      'How did he take it?\n?\nHe remained calm despite every plea.',
    ]);
  });

  it('writes Hidden words as the passage with each hidden run in ==', () => {
    expect(srCards(passage({ hidden: [1, 2, 5] }), ctx())).toEqual(['He ==remained calm== despite every ==plea==.']);
  });

  it('writes a question and answer as the question, a ?, then the answer', () => {
    const entry: RecallEntry = { ...passage(), id: 'c', kind: 'card', text: 'Who rang?', notes: 'The ferryman' };
    expect(srCards(entry, ctx())).toEqual(['Who rang?\n?\nThe ferryman']);
  });

  it('writes Multiple choice as the word and four numbered meanings, a ?, then the right one', () => {
    const define = (text: string, sense: string): RecallEntry => ({
      ...word(text, `${text}.`),
      senses: [{ dictionary: 'wordnet', pos: 'adj', text: sense }],
    });
    const stoic = define('stoic', 'unmoved by pain');
    const entries = [stoic, define('calm', 'at peace'), define('brisk', 'quick'), define('dour', 'stern')];
    const [card] = srCards(stoic, ctx({ ...only('choice'), entries }));
    const [front, back] = card.split('\n?\n');
    expect(front.split('\n')[0]).toBe('stoic');
    expect(
      front
        .split('\n')
        .slice(1)
        .map((l) => l.replace(/^\d\. /, ''))
        .sort()
    ).toEqual(['at peace', 'quick', 'stern', 'unmoved by pain']);
    expect(
      front
        .split('\n')
        .slice(1)
        .map((l) => l.slice(0, 3))
    ).toEqual(['1. ', '2. ', '3. ', '4. ']);
    expect(back).toBe('unmoved by pain');
  });

  it('writes nothing for Multiple choice when the book has too few other words to choose from', () => {
    expect(srCards(word('stoic', 'He remained stoic.'), ctx(only('choice')))).toEqual([]);
  });

  it('writes nothing for a passage with neither a question nor words hidden', () => {
    expect(srCards(passage(), ctx())).toEqual([]);
  });
});

describe('safeLines', () => {
  it('breaks up what would start a card, a gap, a heading or a split, and drops blank lines', () => {
    expect(safeLines('a::b ==c==\n\n?\n# heading\n  ??  ')).toEqual([
      `a:${ZW}:b =${ZW}=c=${ZW}=`,
      '\\?',
      '\\# heading',
      '\\??',
    ]);
  });
});

describe('deck tags', () => {
  it('takes the reader’s tag with or without its #, and the default when empty', () => {
    expect(asDeckTag('decks/orbis')).toBe('#decks/orbis');
    expect(asDeckTag('##flash cards')).toBe('#flashcards');
    expect(asDeckTag('  ')).toBe('#flashcards');
    expect(asDeckTag(undefined)).toBe('#flashcards');
  });

  it('puts the book under the tag as a subdeck that Obsidian takes as a tag', () => {
    expect(bookDeck('#flashcards', 'The Lantern-Keeper’s Daughter: A Tale')).toBe(
      '#flashcards/the-lantern-keeper-s-daughter-a-tale'
    );
    expect(bookDeck('flashcards', '1984')).toBe('#flashcards/book-1984');
    expect(bookDeck('#flashcards', '!!!')).toBe('#flashcards');
  });
});

describe('withCards', () => {
  it('starts a new note with the head, then the cards, a blank line between each', () => {
    expect(withCards(null, ['#flashcards/book', 'From the book.'], ['a\n?\nb', 'c ==d=='])).toBe(
      '#flashcards/book\n\nFrom the book.\n\na\n?\nb\n\nc ==d==\n'
    );
  });

  it('adds cards after what the note holds, keeping it as it was', () => {
    const existing = '#flashcards/book\n\na\n?\nb\n<!--SR:!2026-12-14,12,250-->\n\n';
    expect(withCards(existing, ['#ignored'], ['c\n?\nd'])).toBe(
      '#flashcards/book\n\na\n?\nb\n<!--SR:!2026-12-14,12,250-->\n\nc\n?\nd\n'
    );
  });
});
