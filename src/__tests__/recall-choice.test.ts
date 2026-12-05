import { describe, expect, it } from 'vitest';
import { cardsFor, choiceOthers, definitionOf } from '../recall/cards';
import { choiceOptions } from '../recall/choice';
import type { RecallEntry, RecallReview } from '../recall/recall-entry';

const word = (id: string, sense: string, pos = 'noun', extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id,
  text: id,
  kind: 'term',
  source: { cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)', selectedText: id, sentence: `They saw the ${id} there.` },
  senses: [{ dictionary: 'wordnet', pos, text: sense }],
  createdAt: 1,
  ...extra,
});

const weir = word('weir', 'a low dam built across a river');
const others = [
  word('kiln', 'an oven for firing pottery'),
  word('loom', 'a frame for weaving cloth'),
  word('quay', 'a landing place beside water'),
];

describe('a Choice card', () => {
  it('is offered when the book has three other entries with a definition', () => {
    expect(cardsFor(weir, { allowed: () => true, entries: [weir, ...others] })).toContain('choice');
    expect(cardsFor(weir, { allowed: () => true, entries: [weir, ...others.slice(0, 2)] })).not.toContain('choice');
    expect(cardsFor(weir)).not.toContain('choice');
  });

  it('counts only words and phrases with a definition, not the entry itself or a passage', () => {
    const passage: RecallEntry = { ...word('p', 'x'), kind: 'passage' };
    const bare = word('bare', '', 'noun', { senses: [] });
    expect(choiceOthers(weir, [weir, passage, bare, ...others]).map((e) => e.id)).toEqual(['kiln', 'loom', 'quay']);
  });

  it("knows an entry by its first sense, or the first line of the reader's own", () => {
    expect(definitionOf(weir)).toBe('a low dam built across a river');
    expect(definitionOf(word('Esker', '', 'noun', { senses: [], notes: 'A painter\nfrom Marrowgate' }))).toBe(
      'A painter'
    );
  });

  it('shows the right meaning among three wrong ones, the same each time it is drawn', () => {
    const one = choiceOptions(weir, [weir, ...others], []);
    expect(one?.options).toHaveLength(4);
    expect(one?.options[one.right]).toBe('a low dam built across a river');
    expect(new Set(one?.options).size).toBe(4);
    expect(choiceOptions(weir, [weir, ...others], [])).toEqual(one);
  });

  it('prefers wrong meanings of the same part of speech', () => {
    const verbs = [
      word('run', 'move fast on foot', 'verb'),
      word('eat', 'take in food', 'verb'),
      word('see', 'perceive by sight', 'verb'),
    ];
    const choice = choiceOptions(weir, [weir, ...verbs, ...others], []);
    expect(choice?.options.filter((o) => verbs.some((v) => v.senses[0].text === o))).toEqual([]);
  });

  it('takes the words of each entry out of its meaning, and leaves out meanings that read the same', () => {
    const quotes = word('mill', 'a mill grinds grain');
    const twin = word('dam', 'A low dam built across a river');
    const choice = choiceOptions(weir, [weir, quotes, twin, ...others], []);
    expect(choice?.options).toContain('a ___ grinds grain');
    expect(choice?.options.filter((o) => o.toLowerCase() === 'a low dam built across a river')).toHaveLength(1);
  });

  it('has none when too few meanings are left', () => {
    const twins = others.map((o) => ({ ...o, senses: [{ dictionary: 'wordnet', text: 'the same' }] }));
    expect(choiceOptions(weir, [weir, ...twins], [])).toBeNull();
  });

  it('changes its order after each Choice card answered', () => {
    const many = [
      ...others,
      word('adze', 'a tool for shaping wood'),
      word('byre', 'a cowshed'),
      word('croft', 'a small rented farm'),
    ];
    const orders = new Set<string>();
    const reviews: RecallReview[] = [];
    for (let n = 0; n < 6; n++) {
      orders.add(JSON.stringify(choiceOptions(weir, [weir, ...many], reviews)?.options));
      reviews.push({ entryId: 'weir', at: n, card: 'choice', result: 'good' });
    }
    expect(orders.size).toBeGreaterThan(1);
  });
});
