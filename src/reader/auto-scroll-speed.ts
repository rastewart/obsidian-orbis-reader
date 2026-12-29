// How fast auto-scroll goes: a number of words a minute, turned into a distance by how the section is laid out.

/** Words a minute. Not the reading speed Orbis measures, which paging quickly through a book raises. */
export const AUTO_SCROLL_WPM = { start: 200, step: 25, min: 50, max: 800 } as const;

/** A stored speed as one the bar can show: on a step and in range, or the first one for anything else. */
export function settleWpm(stored: unknown): number {
  const { start, step, min, max } = AUTO_SCROLL_WPM;
  const n = Number(stored);
  return n > 0 ? Math.min(max, Math.max(min, Math.round(n / step) * step)) : start;
}

/** Written without spaces between words. About two characters go to a word. */
const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu;

export function wordsIn(text: string): number {
  const unspaced = text.match(UNSPACED)?.length ?? 0;
  const spaced = text.replace(UNSPACED, ' ').split(/\s+/).filter(Boolean).length;
  return spaced + unspaced / 2;
}

/** The fewest words a line counts as, so a title page or a page of pictures doesn't fly past. */
const FEWEST_A_LINE = 2;

/** How many pixels go to a word, in `height` pixels of text that holds `words` words, in lines `line` high. */
export function pixelsAWord(height: number, words: number, line: number): number {
  const most = line / FEWEST_A_LINE;
  return words > 0 ? Math.min(most, height / words) : most;
}
