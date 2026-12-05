// The words of a passage the reader hid, for a **Hidden words** card.
//
// Pure, so the rules in docs/design/look-up-recall-list.md, Cards, are tests before they are device tests.

import type { BlankPart } from './blank-sentences';
import type { RecallEntry } from './recall-entry';

/** A passage's words, as its text split at spaces. A word's place in this list is how a hidden word is kept. */
export function passageWords(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

/**
 * The places of the words the reader hid in the entry, in order. Any that is not a whole number within the passage's
 * words is left out, as a damaged file or a passage changed elsewhere may have them.
 */
export function hiddenIndexes(entry: RecallEntry): number[] {
  const stored: unknown = entry.hidden;
  if (!Array.isArray(stored)) return [];
  const count = passageWords(entry.text).length;
  const kept = stored.filter((i): i is number => Number.isInteger(i) && i >= 0 && i < count);
  return [...new Set(kept)].sort((a, b) => a - b);
}

/** A word cut into what comes before its letters, its letters, and what comes after, such as `“`, `cold`, `,”`. */
function cut(word: string): [string, string, string] {
  const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(word);
  return m ? [m[1], m[2], m[3]] : ['', word, ''];
}

/**
 * The passage cut where the hidden words are, for a **Hidden words** card. The punctuation around a hidden word stays
 * shown, and hidden words side by side are one gap. Null when nothing is hidden.
 */
export function hiddenParts(entry: RecallEntry): BlankPart[] | null {
  const hidden = new Set(hiddenIndexes(entry));
  if (!hidden.size) return null;
  const parts: BlankPart[] = [];
  const add = (text: string, gap: boolean): void => {
    if (!text) return;
    const last = parts[parts.length - 1];
    if (last && last.gap === gap) last.text += text;
    else parts.push({ text, gap });
  };
  const words = passageWords(entry.text);
  words.forEach((word, i) => {
    // A space between two hidden words is part of their one gap.
    const joined = i > 0 && hidden.has(i) && hidden.has(i - 1) && !cut(words[i - 1])[2];
    if (i > 0) add(' ', joined && !cut(word)[0]);
    if (!hidden.has(i)) {
      add(word, false);
      return;
    }
    const [before, letters, after] = cut(word);
    add(before, false);
    add(letters, true);
    add(after, false);
  });
  return parts.some((p) => p.gap) ? parts : null;
}
