// How a book looks standing on a shelf: its size, its color and how its title fits. See the Bookshelf view.
//
// Pure, so the rules can be tested without a screen. The way a long title is fitted and a cover's color is chosen is
// adapted from the Bookcase plugin by Mike Schmitz (https://github.com/bobbleheadjoe/bookcase, MIT). See NOTICES.

import { hashText, tileHue } from './tile';

/** Heights in px: most books stand between the first two, and one with a long title may be as tall as the last. */
const SHORTEST = 204;
const TALLEST_USUAL = 247;
export const TALLEST = 266;

/** Thicknesses in px. A title note has no page count, so this varies by title and says nothing about length. */
const THINNEST = 30;
const THICKEST = 44;
/** The thinnest spine that two lines of a title fit on. */
const TWO_LINES = 40;

/** What the spine keeps clear of text: its ends, and the space between the title and the author. */
const ENDS = 26;
const GAP = 12;
/** The most of a spine that an author's name takes. */
const AUTHOR_MOST = 84;

/** The width of a front cover against its height, until the image says otherwise. */
export const COVER_SHAPE = 2 / 3;

export interface SpineLook {
  width: number;
  height: number;
  /** Two when the title is too long for one, even on the tallest book. */
  lines: 1 | 2;
  /** Whether there is room for the author's name below the title. */
  showAuthor: boolean;
  /** How much of the spine the title may take. */
  titleRoom: number;
}

/**
 * The size of a book's spine, given how long its title and author are in px.
 *
 * The size comes from the title, so a book is the same size every time and can be recognized by it. A title is not
 * made smaller to fit. A long one gets a taller book, then two lines, then the author's place.
 */
export function spineLook(title: string, titleLength: number, authorLength: number): SpineLook {
  const seed = hashText(title) >>> 0; // unsigned, so the remainders below are never negative
  const author = Math.min(authorLength, AUTHOR_MOST);
  const authorRoom = author > 0 ? author + GAP : 0;
  const width = THINNEST + ((seed >>> 8) % (THICKEST - THINNEST + 1));
  const height = SHORTEST + (seed % (TALLEST_USUAL - SHORTEST + 1));
  const look = (h: number, lines: 1 | 2, withAuthor: boolean): SpineLook => ({
    width: lines === 2 ? Math.max(width, TWO_LINES) : width,
    height: h,
    lines,
    showAuthor: withAuthor && author > 0,
    titleRoom: h - ENDS - (withAuthor ? authorRoom : 0),
  });

  const needed = Math.ceil(titleLength) + ENDS + authorRoom;
  if (needed <= TALLEST) return look(Math.max(height, needed), 1, true);
  // Half the title on each line, and some slack for where the words break.
  const half = titleLength / 2 + 30;
  return look(TALLEST, 2, half <= TALLEST - ENDS - authorRoom);
}

/** Share books out among shelves `room` px wide, in order. Returns the place of the first book on each shelf. */
export function shareOut(widths: readonly number[], room: number, gap: number): number[] {
  const starts: number[] = [];
  let used = Number.POSITIVE_INFINITY;
  widths.forEach((width, i) => {
    used += gap + width;
    if (used <= room) return;
    starts.push(i);
    used = width;
  });
  return starts;
}

/**
 * Where a key moves the focus along a shelf, by place in the order. `line` is the shelf the book is on, and the arrows
 * go on to the next one. Null for other keys and past either end. In a right-to-left language the shelf runs the other
 * way.
 */
export function alongShelf(
  key: string,
  index: number,
  line: { from: number; to: number },
  count: number,
  rightToLeft: boolean
): number | null {
  const ahead = rightToLeft ? -1 : 1;
  const keys: Record<string, number> = {
    ArrowLeft: index - ahead,
    ArrowRight: index + ahead,
    Home: line.from,
    End: line.to - 1,
  };
  const to = keys[key];
  return to === undefined || to < 0 || to >= count ? null : to;
}

type Rgb = readonly [number, number, number];

const toHex = (rgb: Rgb): string =>
  `#${rgb
    .map((c) =>
      Math.max(0, Math.min(255, Math.round(c)))
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;

const fromHex = (hex: string): Rgb => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb;

/** Relative luminance as WCAG defines it, 0 for black and 1 for white. */
function luminance(hex: string): number {
  const [r, g, b] = fromHex(hex)
    .map((c) => c / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const DARK_INK = '#1d1b19';
const LIGHT_INK = '#f7f3ea';

/** The lettering for a spine: dark or light, whichever has more contrast with its color. */
export function inkFor(color: string): string {
  const back = luminance(color) + 0.05;
  const onDark = back / (luminance(DARK_INK) + 0.05);
  const onLight = (luminance(LIGHT_INK) + 0.05) / back;
  return onDark >= onLight ? DARK_INK : LIGHT_INK;
}

/** A nearly black book is made a little lighter, so it can still be seen on a black page. */
export function shadeFor(color: string): string {
  if (luminance(color) >= 0.012) return color;
  const [r, g, b] = fromHex(color);
  return toHex([r + (255 - r) * 0.1, g + (255 - g) * 0.1, b + (255 - b) * 0.1]);
}

/** The color of a book with no cover: the one its drawn cover starts from, `hsl(hue 42% 38%)`. */
export function titleColor(title: string): string {
  const hue = tileHue(title);
  const [s, l] = [0.42, 0.38];
  const channel = (n: number): number => {
    const k = (n + hue / 30) % 12;
    return 255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return toHex([channel(0), channel(8), channel(4)]);
}

/** Some pixels of about the same color, added up. */
interface Shade {
  count: number;
  sum: [number, number, number];
  score: number;
}

const noShade = (): Shade => ({ count: 0, sum: [0, 0, 0], score: 0 });

function addTo(shade: Shade, rgb: Rgb, score: number): void {
  shade.count++;
  shade.score += score;
  for (let c = 0; c < 3; c++) shade.sum[c] += rgb[c];
}

/** How much one pixel says about a cover's color. Strong colors say the most, white less than nothing. */
function scoreOf(rgb: Rgb): number {
  const most = Math.max(...rgb);
  const least = Math.min(...rgb);
  const light = (most + least) / 510;
  const strength = most === 0 ? 0 : (most - least) / most;
  return 0.25 + strength * 1.5 - (light > 0.9 ? 0.6 : 0) - (light < 0.08 ? 0.15 : 0);
}

/**
 * The color a cover is remembered by: its most common strong one. Null when there is nothing to read.
 *
 * White counts against a color and black counts for little, so a white cover with a red title gives a red spine. A
 * shelf of white spines would be hard to tell apart. A cover that is only white still gives white.
 *
 * `pixels` is what a canvas returns, four values for each pixel.
 */
export function coverColor(pixels: ArrayLike<number>): string | null {
  const shades = new Map<number, Shade>();
  const all = noShade();
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 200) continue; // see-through
    const rgb: Rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];
    addTo(all, rgb, 0);
    const score = scoreOf(rgb);
    if (score <= 0) continue;
    // Near shades are counted together, 16 steps to a channel.
    const key = ((rgb[0] >> 4) << 8) | ((rgb[1] >> 4) << 4) | (rgb[2] >> 4);
    const shade = shades.get(key) ?? noShade();
    shades.set(key, shade);
    addTo(shade, rgb, score);
  }
  let best = all;
  for (const shade of shades.values()) if (shade.score > best.score) best = shade;
  if (best.count === 0) return null;
  const [r, g, b] = best.sum;
  return toHex([r / best.count, g / best.count, b / best.count]);
}
