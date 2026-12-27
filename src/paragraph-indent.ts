// Paragraph indent's five answers — follow the book, none, or one of three sizes — the same shape as text alignment's
// (`text-align.ts`) and hyphenation's.

import type { TranslationKey } from './i18n/en';
import { INDENT, INDENT_FIRST } from './reader/paragraph-indents';

/** This device's live paragraph indent. */
export const STORAGE_KEY_PARAGRAPH_INDENT = 'orbis-paragraph-indent';

/**
 * How far the first line of a paragraph is set in: as the book sets it, not at all, or by a size.
 *
 * **The book's choice is the default,** and adds no rule. **A list, not a slider:** the spacing sliders start at 0 and
 * 0 is the book's, but no indent is an answer of its own here.
 */
export type ParagraphIndent = 'book' | 'none' | 'small' | 'medium' | 'large';

/** The values in the dropdown's order, which **Cycle paragraph indent** follows. */
export const PARAGRAPH_INDENTS: readonly ParagraphIndent[] = ['book', 'none', 'small', 'medium', 'large'];

/** Each answer by the name the Paragraph indent dropdown gives it. */
export const PARAGRAPH_INDENT_LABELS: Record<ParagraphIndent, TranslationKey> = {
  book: 'appearance_page.paragraph_indent_book',
  none: 'appearance_page.paragraph_indent_none',
  small: 'appearance_page.paragraph_indent_small',
  medium: 'appearance_page.paragraph_indent_medium',
  large: 'appearance_page.paragraph_indent_large',
};

/** Each size, in font sizes. Medium is what most books that indent use. */
const SIZES: Partial<Record<ParagraphIndent, number>> = { none: 0, small: 1, medium: 1.5, large: 2 };

/** A stored value as an answer, anything unrecognized — a style saved before this setting, say — reading as the book's. */
export function parseParagraphIndent(v: string | null | undefined): ParagraphIndent {
  return PARAGRAPH_INDENTS.includes(v as ParagraphIndent) ? (v as ParagraphIndent) : 'book';
}

/** The indent as a CSS length, or null for the book's own. */
export function paragraphIndentLength(indent: ParagraphIndent): string | null {
  const size = SIZES[indent];
  if (size === undefined) return null;
  return size ? `${size}em` : '0';
}

/**
 * The rules that make `indent` so in a book's document, none for the book's own.
 *
 * On the paragraphs that `tagParagraphIndents` marks. The ones that start a run have no indent at any size, as in
 * print. A paragraph's indent is inherited by any box inside it, such as a picture's, which would move by as much
 * again, so those start from 0: in `:where`, so that a book's own rule for them wins.
 */
export function paragraphIndentCss(indent: ParagraphIndent): string[] {
  const length = paragraphIndentLength(indent);
  if (length === null) return [];
  return [
    `.${INDENT} { text-indent: ${length} !important; }`,
    `.${INDENT}.${INDENT_FIRST} { text-indent: 0 !important; }`,
    `:where(.${INDENT} *) { text-indent: 0; }`,
  ];
}
