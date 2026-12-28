// What the book calls each of its files: the file's first heading, or its `<title>` when that says something.
//
// **One reader for every list.** The location index asks it of the whole book as it measures it, and Save as Markdown and
// Save as PDF ask it of the files the contents doesn't list, so a row and the note it writes carry one name.

import { t } from './i18n';
import { isPictureOnly, sharedTitleOf } from './unlisted-sections';

/**
 * A section's own heading, or its document title — what the BOOK calls this, as opposed to what the file is
 * called. The export dialog reads the same two, in the same order, so a row and the file it writes agree.
 *
 * Only ever used for a section the contents page does NOT name; a listed chapter takes its contents label. That
 * is what makes the two rules below safe, since neither can reach a chapter title someone chose.
 *
 * **`<title>` is metadata, and usually the packager's.** Every section but one of a Project Gutenberg novel carries
 * `<title><Title> | Project Gutenberg</title>` — the book's name and the publisher's, saying nothing about the section
 * and identical across all of them. So a document title that is, or starts with, the book's own title is refused: a
 * number is more honest than a name that is the same for everything. So is `sharedTitle`, the one title most of the
 * book's files carry whatever it says (`sharedTitleOf`). Both are optional, so a caller with nothing to compare against
 * still gets a heading.
 */
export function headingOf(doc: Document, bookTitle = '', sectionIndex?: number, sharedTitle = ''): string {
  const heading = tidyHeading(doc.querySelector('h1, h2, h3, h4, h5, h6')?.textContent ?? '');
  if (heading) return heading;
  const title = documentTitle(doc);
  // A book's first page holding only a picture is its cover — see `isPictureOnly`.
  if (!title || title === sharedTitle)
    return sectionIndex === 0 && isPictureOnly(doc) ? t('book_export_modal.cover') : '';
  const book = bookTitle.trim().toLowerCase();
  return book && title.toLowerCase().startsWith(book) ? '' : title;
}

/** A section's `<title>`, as `headingOf` reads it. */
function documentTitle(doc: Document): string {
  return tidyHeading(doc.title ?? '');
}

/** What one section offers for a name, before the rest of the book has been read — see `settleNames`. */
export interface SectionName {
  title: string;
  heading: string;
  /** Its name if `title` turns out to be the one most of the book's files carry. */
  withoutTitle: string;
}

export function sectionNameOf(doc: Document, bookTitle: string, index: number): SectionName {
  const title = documentTitle(doc);
  return {
    title,
    heading: headingOf(doc, bookTitle, index),
    withoutTitle: headingOf(doc, bookTitle, index, title),
  };
}

/** Every section's name, now that all their titles are known, and the title that names none of them. */
export function settleNames(names: readonly (SectionName | null)[]): {
  sectionHeadings: string[];
  sharedTitle: string;
} {
  const sharedTitle = sharedTitleOf(names.map((n) => n?.title ?? ''));
  const nameOf = (n: SectionName): string => (sharedTitle && n.title === sharedTitle ? n.withoutTitle : n.heading);
  return { sectionHeadings: names.map((n) => (n ? nameOf(n) : '')), sharedTitle };
}

/**
 * Collapse the whitespace, and **unwrap a matched pair of quotes around the whole string**.
 *
 * Not a rule about punctuation — `"Hello," he said` keeps every mark it has, because it is not wrapped. This
 * undoes a wrapper, and it earns its place because the file being written has already lost it: `sanitizeName`
 * strips `"`, so a cover page whose `<title>` reads `"Cover"` would be listed as `"Cover"` and saved as `Cover.md`.
 * The row is the promise and the file is the delivery; they should say the same thing.
 */
function tidyHeading(raw: string): string {
  const text = raw.replace(/\s+/g, ' ').trim();
  const wrapped = /^(["'\u201c\u2018])(.*)(["'\u201d\u2019])$/s.exec(text);
  return wrapped ? wrapped[2].trim() : text;
}
