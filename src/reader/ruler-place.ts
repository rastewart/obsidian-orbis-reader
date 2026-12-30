// Where the reading ruler's band is: only arithmetic, for `ReadingRuler`. See docs/design/reading-ruler.md.
//
// **The band stays where it is, and the text moves through it.** At the start and the end of a section the text can't
// scroll any further, so there the band goes to meet the first and the last line. It moves half as far as the text
// does, or a turn of the wheel would take twice as many lines through it.
//
// **The reader can put it anywhere**, and that is where it stays from then on. Where it would be somewhere else, at the
// start or the end of a section, there is a `gap` between the two, which closes as the text moves.
//
// All in pixels, down from the top of the ruler's own layer.

/** How many lines the band can keep clear, and how much of the text outside it goes. */
export const RULER_LINES = [1, 3, 5, 7, 9] as const;
export type RulerLines = (typeof RULER_LINES)[number];
export const RULER_DIMMING = { light: 0.4, medium: 0.6, strong: 0.8 } as const;
export type RulerDimming = keyof typeof RULER_DIMMING;
export const RULER_DIMMINGS = Object.keys(RULER_DIMMING) as RulerDimming[];

export const settleRulerLines = (stored: unknown): RulerLines =>
  RULER_LINES.find((lines) => lines === Number(stored)) ?? 3;
export const settleRulerDimming = (stored: unknown): RulerDimming =>
  RULER_DIMMINGS.find((dimming) => dimming === stored) ?? 'medium';

/** The most of the page that the band takes up. On a phone on its side, nine lines would leave nothing to dim. */
const MOST_OF_PAGE = 2 / 3;
/** How many of the lines that the reader set there is room for. */
export const linesWithRoom = (set: RulerLines, page: number, lineHeight: number): number =>
  Math.max(1, Math.min(set, Math.floor((page * MOST_OF_PAGE) / lineHeight)));

/** The side of the page that the handle is on, or none. */
export const RULER_HANDLES = ['off', 'left', 'right'] as const;
export type RulerHandle = (typeof RULER_HANDLES)[number];
export const settleRulerHandle = (stored: unknown): RulerHandle =>
  RULER_HANDLES.find((side) => side === stored) ?? 'right';

/** How far down the page the middle of the band is, as a share of it, until the reader moves it. */
export const RULER_RESTS_AT = 1 / 3;
export const settleRulerPlace = (stored: unknown): number =>
  typeof stored === 'number' && stored >= 0 && stored <= 1 ? stored : RULER_RESTS_AT;

/** A section of the book as it's laid out, and what of it is in view. */
export interface RulerLayout {
  /** The part of the page that nothing covers. */
  top: number;
  bottom: number;
  /** Where the section's first line starts and its last one ends, with the text scrolled to the top. */
  first: number;
  last: number;
  /** How far the text can scroll. */
  furthest: number;
  /** The height of the band, and how far down the page its middle is, as a share of it. */
  band: number;
  restsAt: number;
}

/** The band's top edge, and how far it goes for each pixel that the text scrolls. */
export interface BandPlace {
  top: number;
  rate: number;
}

const RATE = 0.5;
/** In a section that scrolls so little that the band would go faster than this, there is no band. */
const FASTEST = 3;

/** The top edge of a band, moved to where all of it is on the page. */
export const onPage = ({ top, bottom, band }: RulerLayout, at: number): number =>
  Math.max(top, Math.min(bottom - band, at));

/** Where a band with its top edge at `at` rests, as a share of the page. */
export const restsAt = ({ top, bottom, band }: RulerLayout, at: number): number =>
  settleRulerPlace((at + band / 2 - top) / (bottom - top));

/**
 * What is left of the gap between the band and its own place, once the text went `text` further and that place `place`.
 *
 * Where its own place comes to it, the band waits there. Where that goes away from it, the band follows by a pixel more
 * for each of the text's, so it's there within a screen.
 */
export function closeGap(gap: number, text: number, place: number): number {
  const closes = gap * place > 0 ? Math.abs(place) : Math.abs(text);
  return Math.sign(gap) * Math.max(0, Math.abs(gap) - closes);
}

/** How far the band goes for each pixel of the text's while the text goes on and there is a gap. */
export const rateWithGap = (rate: number, gap: number): number => (gap > 0 ? 0 : gap < 0 ? rate + 1 : rate);

/**
 * The band with the text scrolled down by `at`. Null where the text can't move through one: a section that fits on the
 * screen, or nearly does.
 */
export function bandPlace(layout: RulerLayout, at: number): BandPlace | null {
  const { top, first, last, bottom, furthest, band } = layout;
  const rests = onPage(layout, top + (bottom - top) * layout.restsAt - band / 2);
  // A first line further down than that, as below a picture, comes up to the band by itself.
  const starts = Math.min(rests, Math.max(top, first));
  const ends = Math.max(rests, Math.min(bottom, last - furthest) - band);
  const goes = ends - starts;
  if (furthest <= 0 || goes > furthest * FASTEST) return null;
  const scrolled = Math.min(furthest, Math.max(0, at));
  if (goes > furthest * RATE) {
    const rate = goes / furthest;
    return { top: starts + scrolled * rate, rate };
  }
  const left = furthest - scrolled;
  if (scrolled * RATE < rests - starts) return { top: starts + scrolled * RATE, rate: RATE };
  if (left * RATE < ends - rests) return { top: ends - left * RATE, rate: RATE };
  return { top: rests, rate: 0 };
}

/** The top and bottom of something on the page. */
export interface Extent {
  top: number;
  bottom: number;
}

const middle = (e: Extent): number => (e.top + e.bottom) / 2;
const height = (e: Extent): number => e.bottom - e.top;
const holds = (e: Extent, y: number): boolean => y > e.top && y < e.bottom;

/** A letter this much taller than the text beside it doesn't make their line taller. */
const TALLER = 1.6;

/** The lines that pieces of text make, from the top down. A line has a piece for each change of font in it. */
export function linesFrom(pieces: readonly Extent[]): Extent[] {
  const lines: Extent[] = [];
  for (const piece of [...pieces].sort((a, b) => a.top - b.top)) {
    const line = lines.find((l) => holds(l, middle(piece)) && holds(piece, middle(l)));
    if (!line) {
      lines.push({ top: piece.top, bottom: piece.bottom });
    } else if (height(line) > TALLER * height(piece)) {
      Object.assign(line, { top: piece.top, bottom: piece.bottom });
    } else if (height(piece) <= TALLER * height(line)) {
      line.top = Math.min(line.top, piece.top);
      line.bottom = Math.max(line.bottom, piece.bottom);
    }
  }
  // A drop cap is beside the lines it goes down.
  const isLine = (l: Extent) => lines.filter((other) => other !== l && holds(l, middle(other))).length < 2;
  return lines.filter(isLine).sort((a, b) => a.top - b.top);
}

/**
 * The `count` lines nearest to a band around `center`, with the blank that belongs to them, so that a band which has
 * stopped cuts none in half. Null when they aren't together, as with a picture between them, or none is near.
 */
export function wholeLines(lines: readonly Extent[], count: number, center: number, lineHeight: number): Extent | null {
  const several = Math.min(count, lines.length);
  let best: Extent | null = null;
  for (let i = 0; several > 0 && i + several <= lines.length; i++) {
    const first = lines[i];
    const last = lines[i + several - 1];
    const blank = (line: Extent) => Math.max(0, (lineHeight - height(line)) / 2);
    const these = { top: first.top - blank(first), bottom: last.bottom + blank(last) };
    if (height(these) > 2 * count * lineHeight) continue;
    if (!best || Math.abs(middle(these) - center) < Math.abs(middle(best) - center)) best = these;
  }
  return best && Math.abs(middle(best) - center) <= (count / 2 + 1) * lineHeight ? best : null;
}
