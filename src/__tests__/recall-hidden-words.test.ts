import { describe, expect, it } from 'vitest';
import { cardsFor, choosableCards, nextCard } from '../recall/cards';
import { hiddenIndexes, hiddenParts, passageWords } from '../recall/hidden-words';
import type { RecallEntry } from '../recall/recall-entry';
import { cardsAllowed } from '../recall/recall-settings';

const TEXT = 'The “cold, grey” sea took the boat, and Esker watched.';

const passage = (extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id: 'p',
  text: TEXT,
  kind: 'passage',
  source: { cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)', selectedText: TEXT, sentence: TEXT },
  senses: [],
  createdAt: 1,
  ...extra,
});

/** The parts as one line, each gap in brackets. */
const shown = (entry: RecallEntry): string | null =>
  hiddenParts(entry)
    ?.map((p) => (p.gap ? `[${p.text}]` : p.text))
    .join('') ?? null;

describe('hidden words', () => {
  it('splits a passage into words at spaces', () => {
    expect(passageWords('  a  b\nc ')).toEqual(['a', 'b', 'c']);
  });

  it('hides the words chosen, leaving their punctuation showing', () => {
    expect(shown(passage({ hidden: [5] }))).toBe('The “cold, grey” sea took [the] boat, and Esker watched.');
    expect(shown(passage({ hidden: [1] }))).toBe('The “[cold], grey” sea took the boat, and Esker watched.');
    expect(shown(passage({ hidden: [6] }))).toBe('The “cold, grey” sea took the [boat], and Esker watched.');
  });

  it('joins hidden words side by side into one gap, but not across punctuation', () => {
    expect(shown(passage({ hidden: [8, 9] }))).toBe('The “cold, grey” sea took the boat, and [Esker watched].');
    expect(shown(passage({ hidden: [6, 7] }))).toBe('The “cold, grey” sea took the [boat], [and] Esker watched.');
  });

  it('has nothing when no word is hidden', () => {
    expect(shown(passage())).toBeNull();
    expect(shown(passage({ hidden: [] }))).toBeNull();
  });

  it('leaves out places that are not words of the passage', () => {
    expect(hiddenIndexes(passage({ hidden: [3, 99, -1, 1.5, 3, 0] }))).toEqual([0, 3]);
  });
});

describe("a passage's cards", () => {
  it('takes turns with Passage recall and Hidden words, as it can make them', () => {
    expect(cardsFor(passage({ question: 'What took the boat?', hidden: [3] }))).toEqual(['question', 'hidden']);
    expect(cardsFor(passage({ hidden: [3] }))).toEqual(['hidden']);
    expect(cardsFor(passage({ question: 'What took the boat?' }))).toEqual(['question']);
    expect(cardsFor(passage())).toEqual([]);
    const both = passage({ question: 'What took the boat?', hidden: [3] });
    expect(nextCard(both, [{ entryId: 'p', at: 1, card: 'question', result: 'good' }])).toBe('hidden');
  });

  it("keeps to the settings and the entry's own choice", () => {
    const both = passage({ question: 'What took the boat?', hidden: [3] });
    const noHidden = { allowed: cardsAllowed([{ id: 'hidden', visible: false }]) };
    expect(cardsFor(both, noHidden)).toEqual(['question']);
    expect(cardsFor({ ...both, cards: ['hidden'] })).toEqual(['hidden']);
    expect(choosableCards(both)).toEqual(['question', 'hidden']);
  });

  it("keeps each group's last card on, whatever the other group says", () => {
    const allowed = cardsAllowed([
      { id: 'question', visible: false },
      { id: 'hidden', visible: false },
      { id: 'meaning', visible: false },
    ]);
    expect(['question', 'hidden'].every((c) => allowed(c as 'question'))).toBe(true);
    expect(allowed('meaning')).toBe(false);
    expect(allowed('blank')).toBe(true);
  });
});
