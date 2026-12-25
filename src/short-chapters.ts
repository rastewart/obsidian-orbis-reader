// Whether the chapters too short to have a location of their own were read, while their book is open.
//
// A location is about 250 words and counts whole, so one counted for the chapter before says nothing of a dedication or
// a one-page chapter that starts in it. Those go by the text itself: the pages read and the sentences heard. Pure, and
// fed by `reader/ReadingHistory.ts`. See docs/design/reading-streaks-and-goals.md, Chapters read.

import { CHAPTER_SHARE, type ChapterSpan } from './chapters-read';
import { type SectionTexts, wordsInChars } from './reader/location-math';
import { type PageChars, withoutStretch, withStretch } from './reader/text-end';

export class ShortChapters {
  /** The text read or heard since the book opened, less the chapters whose end was reached. */
  private read: PageChars[] = [];
  /** The chapters whose last words were on screen or heard, and whose text hasn't been read yet. */
  private endsShown = new Set<string>();

  /** A page was read, or a sentence heard. */
  textRead(chars: PageChars | null): void {
    if (chars && chars.to > chars.from) this.read = withStretch(this.read, chars);
  }

  /** A chapter's last words were on screen for long enough, or heard. */
  endShown(href: string): void {
    this.endsShown.add(href);
  }

  /**
   * The chapters whose end is now reached: their last words were shown and 80% of their words read, in either order.
   * Their text is forgotten, or in a book left open a glance at the end would count one again a week later.
   */
  takeReached(spans: readonly ChapterSpan[], text: SectionTexts): string[] {
    const reached = spans.filter((s) => this.endsShown.has(s.href) && this.isRead(s, text));
    for (const span of reached) {
      this.endsShown.delete(span.href);
      this.read = withoutStretch(this.read, span);
    }
    return reached.map((s) => s.href);
  }

  private isRead(span: ChapterSpan, text: SectionTexts): boolean {
    const words = this.read.reduce(
      (n, r) => n + wordsInChars(Math.max(r.from, span.from), Math.min(r.to, span.to), text),
      0
    );
    return words >= span.words * CHAPTER_SHARE;
  }
}
