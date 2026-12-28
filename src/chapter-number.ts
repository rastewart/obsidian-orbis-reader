// The number in a chapter's name, however the book writes it: 12, XII, twelve, twelfth or twenty-one. English only.

import { romanToArabic } from './reader/tts/spoken-numerals';

const ONES = 'one two three four five six seven eight nine'.split(' ');
const TEENS = 'ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const ORDINALS = (
  'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth thirteenth fourteenth fifteenth ' +
  'sixteenth seventeenth eighteenth nineteenth twentieth'
).split(' ');

const WORDS = new Map<string, number>();
[...ONES, ...TEENS].forEach((word, i) => WORDS.set(word, i + 1));
ORDINALS.forEach((word, i) => WORDS.set(word, i + 1));
TENS.forEach((ten, t) => {
  const value = (t + 2) * 10;
  WORDS.set(ten, value);
  ONES.forEach((one, i) => WORDS.set(`${ten}-${one}`, value + i + 1));
});

// Longest first, or "six" would be taken out of "sixteen".
const WORD = [...WORDS.keys()]
  .sort((a, b) => b.length - a.length)
  .map((word) => word.replace('-', '\\s*[-–\u2011 ]\\s*'))
  .join('|');

/** The source of a pattern for a number, for use inside another one with the `i` and `u` flags. */
export const CHAPTER_NUMBER = `(?:\\d{1,3}|${WORD}|[ivxlc]+)(?![\\p{L}\\p{N}])`;

/** What a number in a chapter's name is worth, or null for text that isn't one. */
export function chapterNumber(text: string): number | null {
  const s = text.trim().toLowerCase();
  if (/^\d{1,3}$/.test(s)) return Number(s) || null;
  return WORDS.get(s.replace(/[\s–\u2011-]+/g, '-')) ?? romanToArabic(s);
}
