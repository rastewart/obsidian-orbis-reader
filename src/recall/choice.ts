// A **Choice** card's four meanings: the entry's own, and three from the book's other entries.
//
// Pure, so the rules in docs/design/look-up-recall-list.md, Cards, are tests before they are device tests.

import { CHOICE_OTHERS, choiceOthers, definitionOf, withoutEntry } from './cards';
import type { RecallEntry, RecallReview } from './recall-entry';

/** A **Choice** card's meanings, in the order shown, and which of them is right. */
export interface ChoiceOptions {
  options: string[];
  right: number;
}

/** A number from `text`, the same every time, to seed the order. FNV-1a. */
function hash(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** A run of numbers from 0 to 1 that is the same for the same seed. Mulberry32. */
function randomFrom(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The meanings a **Choice** card for the entry shows: its own definition and three wrong ones, the first definitions of
 * other entries in the book. **Of the same part of speech where there are enough**, so a wrong answer cannot be ruled
 * out by its grammar alone. Each has its own entry's words taken out, as a Reverse card's front has, so none names a
 * word. No two read the same.
 *
 * **The same for the same card**: the order is seeded by the entry and how many Choice cards it has answered, so
 * drawing the card again, as turning it does, shows the same order. Null when the book has too few others.
 */
export function choiceOptions(
  entry: RecallEntry,
  entries: readonly RecallEntry[],
  reviews: readonly RecallReview[]
): ChoiceOptions | null {
  const right = withoutEntry(definitionOf(entry), entry);
  if (!right) return null;
  const answered = reviews.filter((r) => r.entryId === entry.id && r.card === 'choice').length;
  const random = randomFrom(hash(`${entry.id}:${answered}`));
  const pos = entry.senses[0]?.pos;
  const others = shuffled(choiceOthers(entry, entries), random);
  // The same part of speech first, then the rest, each in the shuffled order.
  const ranked = pos
    ? [...others.filter((e) => e.senses[0]?.pos === pos), ...others.filter((e) => e.senses[0]?.pos !== pos)]
    : others;
  const seen = new Set([right.toLowerCase()]);
  const wrong: string[] = [];
  for (const other of ranked) {
    const text = withoutEntry(definitionOf(other), other);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    wrong.push(text);
    if (wrong.length === CHOICE_OTHERS) break;
  }
  if (wrong.length < CHOICE_OTHERS) return null;
  const options = shuffled([right, ...wrong], random);
  return { options, right: options.indexOf(right) };
}
