// A recall list written as a note for the Spaced Repetition plugin, which reviews cards it finds in notes.
//
// Pure, with no vault and no reader, so the format in docs/design/look-up-recall-list.md, The Spaced Repetition
// format, is tests before it is a vault check. The dialog that writes the note is `RecallExportModal.ts`.

import { blankParts, blankSentences } from './blank-sentences';
import { type CardRules, cardsFor, withoutEntry } from './cards';
import { hiddenParts } from './hidden-words';
import type { RecallEntry } from './recall-entry';

/** What the cards need from outside the entry: the names of the dictionaries, and the kinds of card allowed. */
export interface SrExportContext {
  rules: CardRules;
  /** A dictionary's name, as the entry view shows it above its senses. */
  dictionaryLabel: (id: string) => string;
  /** The heading over the reader's own definition, when the entry also keeps senses. */
  ownLabel: string;
}

/** The deck tag the settings start with, the Spaced Repetition plugin's own default. */
export const DEFAULT_DECK_TAG = '#flashcards';

/**
 * A deck tag as the note writes it: one `#`, no spaces, and the default when nothing is left. The reader types it in
 * the settings, with or without the `#`.
 */
export function asDeckTag(value: unknown): string {
  const bare = typeof value === 'string' ? value.trim().replace(/^#+/, '').replace(/\s+/g, '') : '';
  return bare ? `#${bare}` : DEFAULT_DECK_TAG;
}

/**
 * The book's own deck under the reader's tag, as `#flashcards/the-book`. Obsidian's tags allow letters, numbers, `_`,
 * `-` and `/`, so anything else in the title becomes a `-`. A title of only numbers is not a tag, so it gets `book-`.
 */
export function bookDeck(tag: string, title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) return asDeckTag(tag);
  return `${asDeckTag(tag)}/${/^\d+$/.test(slug) ? `book-${slug}` : slug}`;
}

/**
 * `text` as lines that cannot change how the plugin reads the note: no blank line, which would end the card; no `::`
 * or `==`, which would start a card or a gap; no line of only `?` or `??`, which would split one; and no `#` at the
 * start, which would make a heading or a tag. The breaks are a zero-width space, which shows nothing.
 */
export function safeLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) =>
      line
        .trim()
        .replace(/::/g, ':​:')
        .replace(/==/g, '=​=')
        .replace(/^(\?\??)$/, '\\$1')
        .replace(/^#/, '\\#')
    )
    .filter(Boolean);
}

/** One line of text, as a card's front or a sentence with a gap: the lines of `text` joined with spaces. */
function oneLine(text: string): string {
  return safeLines(text).join(' ');
}

/**
 * A sentence cut into parts, each gap in `==`, on one line. Each part keeps its spaces, which `oneLine` would trim,
 * and is made safe as `safeLines` makes a line.
 */
function withGaps(parts: readonly { text: string; gap: boolean }[]): string {
  const inline = (text: string): string =>
    text.replace(/\s+/g, ' ').replace(/::/g, ':\u200b:').replace(/==/g, '=\u200b=');
  const line = parts.map((p) => (p.gap ? `==${inline(p.text).trim()}==` : inline(p.text))).join('');
  return line.trim().replace(/^#/, '\\#');
}

/** The entry's definitions as lines: each dictionary's name in italics over its senses, then the reader's own. */
function definitionLines(entry: RecallEntry, ctx: SrExportContext, shown: (text: string) => string): string[] {
  const lines: string[] = [];
  const byDictionary = new Map<string, RecallEntry['senses']>();
  for (const sense of entry.senses) {
    const list = byDictionary.get(sense.dictionary);
    if (list) list.push(sense);
    else byDictionary.set(sense.dictionary, [sense]);
  }
  for (const [id, senses] of byDictionary) {
    lines.push(`*${oneLine(ctx.dictionaryLabel(id))}*`);
    for (const sense of senses) {
      const text = oneLine(shown(sense.text));
      if (text) lines.push(sense.pos ? `*${oneLine(sense.pos)}* ${text}` : text);
    }
  }
  const own = safeLines(shown(entry.notes ?? ''));
  if (own.length) {
    if (entry.senses.length) lines.push(`*${oneLine(ctx.ownLabel)}*`);
    lines.push(...own);
  }
  return lines;
}

/** A card the plugin shows one way: the front, a line of `?`, the back. Null when either side is empty. */
function oneWay(front: string[], back: string[]): string | null {
  return front.length && back.length ? [...front, '?', ...back].join('\n') : null;
}

/**
 * A sentence with its gap in `==`, for a cloze card. Null when the words are in it more than once: the plugin makes a
 * card for each gap and shows the others, which would give the answer away.
 */
function cloze(sentence: string, words: string): string | null {
  const parts = blankParts(sentence, words);
  if (!parts || parts.filter((p) => p.gap).length !== 1) return null;
  return withGaps(parts) || null;
}

/**
 * The Spaced Repetition cards for an entry, each a block of lines with no blank line in it, in the order the entry's
 * cards take turns. Of its cards (`cardsFor`), under the settings and its own choice:
 *
 * - **Definition**: the entry, then its definitions.
 * - **Word from definition**: its definitions with the entry's own words taken out, then the entry. Two cards rather
 *   than the plugin's two-way `??`, so the word is hidden in its definitions as it is in a review.
 * - **Fill in the blank**: each sentence the reader chose, the words in `==`, a cloze.
 * - **Passage recall**, and a word's old question: the question, then the passage or word.
 * - **Hidden words**: the passage with each run of hidden words in `==`. The plugin makes a card for each run.
 * - **Question and answer**: the question, then the answer.
 *
 * **Multiple choice** has no card in the plugin, so it is left out. None when the entry has no other card.
 */
export function srCards(entry: RecallEntry, ctx: SrExportContext): string[] {
  const cards: (string | null)[] = [];
  const text = safeLines(entry.text);
  for (const card of cardsFor(entry, ctx.rules)) {
    if (card === 'meaning')
      cards.push(
        oneWay(
          text,
          definitionLines(entry, ctx, (t) => t)
        )
      );
    else if (card === 'reverse')
      cards.push(
        oneWay(
          definitionLines(entry, ctx, (t) => withoutEntry(t, entry)),
          text
        )
      );
    else if (card === 'blank')
      for (const s of blankSentences(entry, null, 'chosen')) cards.push(cloze(s.sentence, s.words));
    else if (card === 'question') cards.push(oneWay(safeLines(entry.question ?? ''), text));
    else if (card === 'hidden') {
      const parts = hiddenParts(entry);
      if (parts) cards.push(withGaps(parts) || null);
    } else if (card === 'answer') cards.push(oneWay(text, safeLines(entry.notes ?? '')));
  }
  return cards.filter((c): c is string => !!c);
}

/**
 * The note's text after an export: `existing` with the new cards added at the end, a blank line between each, or,
 * when there is no note yet, `head` first. The head is the deck tag, which covers every card after it, and a line
 * saying where they came from.
 */
export function withCards(existing: string | null, head: readonly string[], cards: readonly string[]): string {
  const blocks = existing === null ? [...head, ...cards] : [...cards];
  const kept = existing?.replace(/\s+$/, '') ?? '';
  const added = blocks.join('\n\n');
  if (!kept) return `${added}\n`;
  return added ? `${kept}\n\n${added}\n` : `${kept}\n`;
}
