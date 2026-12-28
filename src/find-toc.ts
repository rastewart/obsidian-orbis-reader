// Building a table of contents from a book's text, for a book whose own doesn't link to its chapters. The reader asks
// for it and checks the result, so a wrong line is easy to leave out. See docs/design/table-of-contents-repair.md.
//
// **By name first, then by number.** A book that names its chapters and gets the links wrong already says what to look
// for, so each name is looked up in the text. Otherwise a chapter is a short line with a number in it: Chapter 12,
// CHAPTER XII, 12, or a heading such as 12 The Storm. Numbers also come first when there are many more of them than
// names, in a book whose own names cover little of it.
//
// **Never by the HTML tag alone.** In books that need this, chapter titles are often ordinary paragraphs, and headings
// are often something else.
//
// Pure: it's given a book's lines and returns the lines that start a chapter. `reader/book-lines.ts` reads the lines.

import { CHAPTER_NUMBER, chapterNumber } from './chapter-number';

/** One line of a book's text: a block, or a part of one between line breaks. */
export interface BookLine {
  /** Its text, with each run of whitespace as one space. */
  text: string;
  /** How many words of the book are before it. */
  words: number;
  /** The part of the book it's in. */
  section: number;
  /** Whether it's in a heading element. */
  heading: boolean;
  /** Whether it's the first in its block, so that a link to the block leads to it. */
  begins: boolean;
}

/** An entry of the book's own table of contents. */
export interface NamedEntry {
  label?: string;
  href?: unknown;
  subitems?: readonly unknown[] | null;
}

export interface FoundEntry {
  label: string;
  /** Which of the lines it starts at. */
  line: number;
  subitems: FoundEntry[];
}

interface FoundToc {
  entries: FoundEntry[];
  /** How many names in the book's own table of contents aren't in the text, and have no link that works. */
  unplaced: number;
  /** How many numbered chapters are among the entries. None when they're the book's own names, or only its parts. */
  numbered: number;
  /** Whether those start again at 1 with no part to hold them, as in several novels in one book. */
  restarts: boolean;
}

/** A book with fewer words than this isn't offered a table of contents. */
const MIN_WORDS = 8000;
/** How much of a book can be without an entry before its table of contents is no use. */
const MAX_GAP = 0.8;
/**
 * The same for a book with numbered chapters in its text. Less, since those are surer than names or parts: a Bible's
 * entries can lead to a page of chapter numbers for each book, with most of the text in between.
 */
const MAX_GAP_NUMBERED = 0.5;
/** This many times more numbered chapters than names found, and the names are only what comes before the chapters. */
const FEW_NAMES = 2;
/** The longest line that can name a chapter, in characters. */
const MAX_NAME = 120;
/** The longest line that can be a chapter's title on the line after its number, in characters. */
const MAX_TITLE = 80;
/** Fewer words than this between two numbers, and there is no chapter there: it's a list of them. */
const CLOSE = 150;
/** Fewer words than this between two names, and it's a list of them. Less, since a name can be a short part's. */
const CLOSE_NAMES = 30;
/** How many in a row make a list, such as the contents page a book prints. */
const LISTED = 4;
/** This many of a book's chapters under other chapters' numbers, and its links are wrong. Fewer, and it miscounts. */
const MANY_WRONG = 1 / 3;
/** The fewest chapters worth finding. */
const MIN_CHAPTERS = 3;
/** How many of the numbers must follow the one before. Not all of them, since books miscount. */
const IN_ORDER = 0.8;
/** How much of the book there must be from the first chapter to the last. Less is a numbered list in one chapter. */
const MIN_SPAN = 0.5;
/** Parts that cover this many times fewer words than the same parts elsewhere are a list of them. */
const LIST_SPAN = 5;

/**
 * Whether a book is worth searching for chapters that its table of contents leaves out: one stretch without an entry is
 * half of it or more.
 *
 * `starts` is where each entry leads, as a fraction of the book. By how much is covered, not by how many entries there
 * are: a list of sixty that all lead to the first page is no better than none.
 */
export function mayMissChapters(starts: readonly number[], words: number): boolean {
  return words >= MIN_WORDS && leavesGap(starts, MAX_GAP_NUMBERED);
}

function leavesGap(starts: readonly number[], most: number): boolean {
  const at = [0, ...starts, 1].sort((a, b) => a - b);
  return at.some((start, i) => i > 0 && start - at[i - 1] > most);
}

/**
 * The chapters in a book's `lines`, or null when there are too few to go by. `toc` is the book's own, and `leadsTo` is
 * the line that each `href` in it leads to. `starts` is how many words are before each place it leads to, which can be a
 * page with only a picture, and so no line.
 */
export function findToc(
  lines: readonly BookLine[],
  toc: readonly NamedEntry[],
  leadsTo: ReadonlyMap<string, number> = new Map(),
  starts: readonly number[] = [...leadsTo.values()].map((line) => lines[line].words)
): FoundToc | null {
  const own = fractions(lines, starts);
  const named = byName(lines, toc, leadsTo);
  const found = byNumber(lines, !named && leavesGap(own, MAX_GAP));
  if (!named || !found) return named ?? found;
  const names = allOf(named.entries).map((e) => lines[e.line].words);
  const most = maxGap(found);
  const isBetter =
    found.numbered > FEW_NAMES * names.length && leavesGap(own, most) && leavesGap(fractions(lines, names), most);
  return isBetter ? found : named;
}

/** How much of a book can be without an entry before what was found is better. */
const maxGap = (found: FoundToc): number => (found.numbered && !found.restarts ? MAX_GAP_NUMBERED : MAX_GAP);

/**
 * Whether the text has chapters that the book's own table of contents leaves out, so that a new one is worth offering:
 * its longest stretch without an entry is too long for what was found, and most of what was found isn't in it.
 */
export function missesChapters(
  lines: readonly BookLine[],
  toc: readonly NamedEntry[],
  leadsTo: ReadonlyMap<string, number>,
  starts: readonly number[]
): boolean {
  const found = findToc(lines, toc, leadsTo, starts);
  if (!found || !leavesGap(fractions(lines, starts), maxGap(found))) return false;
  const entries = allOf(found.entries);
  const left = entries.filter((e) => !starts.some((start) => Math.abs(start - lines[e.line].words) < CLOSE));
  return left.length * 2 > entries.length;
}

/**
 * Whether the book's own table of contents already has all that was found, so that a new one could only leave some out:
 * each entry is where one of its own leads. `starts` is how many words are before the place that each `href` leads to.
 *
 * Its links can lead to all of those places and still be wrong, as when each is one chapter off. So a name has to be
 * where its own one leads. A numbered chapter is wrong when every entry that leads there has another chapter's number. An
 * entry with its number can lead somewhere else, since that can be the chapter's notes.
 */
export function hasNothingNew(
  found: FoundToc,
  lines: readonly BookLine[],
  toc: readonly NamedEntry[],
  starts: ReadonlyMap<unknown, number>
): boolean {
  const own = allOf(toc).map((e) => ({ label: labelOf(e), words: starts.get(e.href) ?? Number.NaN }));
  /** Each entry found, with the book's own that lead there. */
  const places = allOf(found.entries).map(({ label, line }) => ({
    label,
    there: own.filter((e) => Math.abs(e.words - lines[line].words) < CLOSE),
  }));
  if (places.some(({ there }) => !there.length)) return false;
  if (!found.numbered) return places.every(({ label, there }) => there.some((e) => e.label === label));
  const wrong = places.filter(({ label, there }) => {
    const number = numberIn(label);
    const others = there.map((e) => numberIn(e.label)).filter((n) => n !== null && n !== number);
    return number !== null && others.length === there.length;
  });
  return wrong.length < found.numbered * MANY_WRONG;
}

/** `entries` with those under them. */
export const allOf = <T extends { subitems?: readonly unknown[] | null }>(entries: readonly T[]): T[] =>
  entries.flatMap((e) => [e, ...allOf((e.subitems ?? []) as readonly T[])]);

/** An entry's name in the book's own table of contents, on one line. */
const labelOf = (entry: NamedEntry): string => (entry.label ?? '').replace(/\s+/g, ' ').trim();

/** Each of these numbers of words, as a fraction of the book. */
function fractions(lines: readonly BookLine[], words: readonly number[]): number[] {
  const end = lines[lines.length - 1]?.words || 1;
  return words.map((n) => n / end);
}

/** Whether chapters at these lines, in order, cover the book: from early to late, with no gap like the one to fill. */
function coversBook(lines: readonly BookLine[], at: readonly number[]): boolean {
  const starts = fractions(
    lines,
    at.map((line) => lines[line].words)
  );
  return starts[starts.length - 1] - starts[0] >= MIN_SPAN && !leavesGap(starts, MAX_GAP);
}

/** `items` in groups, each of them fewer than `close` words after the one before. */
function closeTogether<T extends { words: number }>(items: readonly T[], close: number): T[][] {
  const groups: T[][] = [];
  let last: T | null = null;
  for (const item of items) {
    if (last && item.words - last.words < close) groups[groups.length - 1].push(item);
    else groups.push([item]);
    last = item;
  }
  return groups;
}

// ── By number ────────────────────────────────────────────────────────────────

/** How a chapter's number is written: after a word, alone, or before a title. */
type ChapterKind = 'word' | 'alone' | 'titled';

/** A line that can start a chapter, or a part of the book. */
interface Mark {
  line: number;
  /** The last line that its number is on, when the word before it has a line of its own. */
  last: number;
  words: number;
  kind: ChapterKind | 'part' | 'prologue' | 'epilogue';
  /** What it's the number of, for a part: `part`, `book` or `volume`. */
  word: string;
  number: number;
  /** The line without its title: `Chapter 12`. */
  name: string;
  title: string;
}

const CHAPTER_WORDS = 'chapter|chap|canto|stave|letter|lesson|day|scene|adventure|episode';
const PART_WORDS = 'part|book|volume|vol|section|act';
const SEPARATOR = '\\s*([.:)–—-]*)\\s*';
/** What a book can put before a number, and after it: "— 12 —". */
const ORNAMENT = '[\\s.:*~•·()[\\]–—-]*';
const after = (words: string): RegExp =>
  new RegExp(`^${ORNAMENT}((${words})\\.?\\s+(?:the\\s+)?(${CHAPTER_NUMBER}))${SEPARATOR}(.*)$`, 'iu');
const WORD = after(CHAPTER_WORDS);
const PART = after(PART_WORDS);
const WORD_ONLY = new RegExp(`^(?:${CHAPTER_WORDS}|${PART_WORDS})$`, 'iu');
const ENDS = new RegExp(`^${ORNAMENT}((prologue|epilogue))${SEPARATOR}(.*)$`, 'iu');
/** Nothing but a number, and what a book puts around one. Not a quotation mark, since "Six" can be an answer. */
const ALONE = new RegExp(`^${ORNAMENT}(${CHAPTER_NUMBER})${ORNAMENT}$`, 'iu');
const TITLED = new RegExp(`^((?:0?\\d{1,3}(?=\\s|[.:)])|${CHAPTER_NUMBER}(?=\\s*[.:)–—-])))${SEPARATOR}(\\S.*)$`, 'iu');

/** What one line says, wherever it is. */
type Said = Pick<Mark, 'kind' | 'word' | 'number' | 'name' | 'title'>;

/** Whether the rest of a line is a title. "Chapter 3 was written later" is a sentence. */
const isTitle = (separator: string, rest: string): boolean => !!separator || !/^\p{Ll}/u.test(rest);

/** What a line says by one of the patterns that start with a word, or null. */
function named(pattern: RegExp, text: string): Omit<Said, 'kind'> | null {
  const m = pattern.exec(text);
  if (!m) return null;
  const [, name, word, number] = m;
  const [separator, title] = m.slice(-2);
  if (!isTitle(separator, title)) return null;
  const value = pattern === ENDS ? 1 : chapterNumber(number);
  return value === null ? null : { word: word.toLowerCase(), number: value, name, title };
}

/** Whether a name is a part's, such as "Part Two" or "BOOK II. The River", and not a chapter's. */
export const isPartName = (name: string): boolean => named(PART, name) !== null;

/** What a line's text says, with chapters numbered the way `kind` says, or null for most lines. */
function saidBy(text: string, heading: boolean, kind: ChapterKind): Said | null {
  const part = named(PART, text);
  if (part) return { kind: 'part', ...part };
  const end = named(ENDS, text);
  if (end) return { kind: end.word === 'prologue' ? 'prologue' : 'epilogue', ...end };
  if (kind === 'word') {
    const chapter = named(WORD, text);
    return chapter && { kind, ...chapter };
  }
  const m = kind === 'alone' ? ALONE.exec(text) : heading ? TITLED.exec(text) : null;
  const number = m && chapterNumber(m[1].replace(/^0/, ''));
  return m && number ? { kind, word: '', number, name: m[1], title: kind === 'titled' ? m[3] : '' } : null;
}

/** The chapter number in an entry's name, however it's written, or null. A part's isn't one. */
function numberIn(name: string): number | null {
  for (const kind of ['word', 'alone', 'titled'] as const) {
    const said = saidBy(name, true, kind);
    if (said?.kind === kind) return said.number;
  }
  return null;
}

/** The lines that can start a chapter numbered the way `kind` says, or a part. */
function marksIn(lines: readonly BookLine[], kind: ChapterKind): Mark[] {
  const marks: Mark[] = [];
  lines.forEach((line, i) => {
    if (!line.begins || line.text.length > MAX_NAME) return;
    // "CHAPTER" on one line and "1" on the next.
    const number = WORD_ONLY.test(line.text) ? ALONE.exec(lines[i + 1]?.text ?? '') : null;
    const said = saidBy(number ? `${line.text} ${number[1]}` : line.text, line.heading, kind);
    if (said) marks.push({ line: i, last: number ? i + 1 : i, words: line.words, ...said });
  });
  return marks;
}

const same = (a: Mark, b: Mark): boolean => a.kind === b.kind && a.word === b.word && a.number === b.number;

/**
 * The marks that aren't in a list of chapters, such as a printed contents page.
 *
 * The first part or chapter can come straight after that page, and be the last in its group. In a shorter group, only
 * one of two that are the same is kept: a title page, then the chapter.
 */
function notListed(marks: readonly Mark[]): Mark[] {
  return closeTogether(marks, CLOSE).flatMap((group) => {
    const isRepeat = (mark: Mark): boolean => group.findIndex((m) => same(m, mark)) < group.indexOf(mark);
    if (group.length < LISTED) return group.filter((mark) => !isRepeat(mark));
    const first = group.findLastIndex((m) => m.number !== 1) + 1;
    const after = group.slice(first);
    return first > 0 && after.some((m) => isRepeat(m) || (m.kind !== 'part' && m.kind !== 'epilogue')) ? after : [];
  });
}

/** Whether most of the numbers follow the one before. A new part of the book can start again at 1. */
function inOrder(marks: readonly Mark[]): boolean {
  const following = marks.filter((m, i) => i > 0 && (m.number === marks[i - 1].number + 1 || m.number === 1));
  return following.length >= IN_ORDER * (marks.length - 1);
}

/** The chapters numbered the way `kind` says, with the parts, prologues and epilogues, or null when they don't add up. */
function numberedBy(lines: readonly BookLine[], kind: ChapterKind): { marks: Mark[]; chapters: Mark[] } | null {
  const marks = notListed(marksIn(lines, kind));
  const chapters = marks.filter((m) => m.kind === kind);
  if (chapters.length < MIN_CHAPTERS || !inOrder(chapters)) return null;
  // Page numbers left in the text start partway, wherever the first one is.
  if (kind === 'alone' && chapters[0].number !== 1) return null;
  const at = chapters.map((m) => m.line);
  return coversBook(lines, at) ? { marks, chapters } : null;
}

/**
 * The parts among `marks`, by the word that names the most of them, when there are two or more in order. None that all
 * come after `last`, the book's last chapter: those are the sections of a license or an appendix.
 */
function partsAmong(marks: readonly Mark[], last = Number.POSITIVE_INFINITY): Set<Mark> {
  const byWord = new Map<string, Mark[]>();
  for (const m of marks) if (m.kind === 'part') byWord.set(m.word, [...(byWord.get(m.word) ?? []), m]);
  const inBook = [...byWord.values()].filter(([first]) => first.line < last);
  const parts = inBook.sort((a, b) => b.length - a.length)[0] ?? [];
  return new Set(parts.length > 1 && inOrder(parts) ? parts : []);
}

/**
 * `parts` without a printed list of them. The list can have too few to be one by itself, or each part's chapters in
 * between, so it's known by the same parts being further apart elsewhere. Most of them are enough, since the text can
 * leave out a part's heading.
 */
function notRepeated(parts: readonly Mark[]): Mark[] {
  const runs: Mark[][] = [];
  for (const part of parts) {
    const run = runs[runs.length - 1];
    if (run && part.number > run[run.length - 1].number) run.push(part);
    else runs.push([part]);
  }
  const span = (run: readonly Mark[]): number => run[run.length - 1].words - run[0].words;
  const isList = (run: readonly Mark[]): boolean => {
    const longer = runs.filter((other) => span(other) > LIST_SPAN * span(run)).flat();
    return run.length > 1 && run.filter((part) => longer.some((other) => same(part, other))).length * 2 > run.length;
  };
  return runs.filter((run) => !isList(run)).flat();
}

/** The parts, in a book numbered only by them, such as a poem in twelve books. Null when they don't add up. */
function numberedByPart(lines: readonly BookLine[]): { marks: Mark[]; chapters: Mark[] } | null {
  const found = notListed(marksIn(lines, 'word'));
  const chapters = notRepeated([...partsAmong(found)]);
  if (chapters.length < MIN_CHAPTERS) return null;
  const marks = found.filter((m) => m.kind === 'prologue' || m.kind === 'epilogue' || chapters.includes(m));
  const at = chapters.map((m) => m.line);
  return coversBook(lines, at) ? { marks, chapters } : null;
}

/** How a sentence ends, or speech, which has its punctuation inside the quotation marks. A title in them has none. */
const SENTENCE_END = /[.,;:!]$|[.,;:!?…—–-]["”'’]+$/;

/** The line after a chapter's number when it reads as a title: short, and not a sentence. */
function titleAfter(lines: readonly BookLine[], at: number, taken: ReadonlySet<number>): string {
  const next = lines[at + 1];
  if (!next || taken.has(at + 1) || next.section !== lines[at].section || next.text.length > MAX_TITLE) return '';
  if (!/^[^\p{L}]*[\p{Lu}\p{Lo}]/u.test(next.text) && !/^\d/.test(next.text)) return '';
  return !next.heading && SENTENCE_END.test(next.text) ? '' : next.text;
}

/** Whether chapters start again: 1 and 2, after a later one. A 1 alone can be from another book, advertised at the end. */
const startAgain = (chapters: readonly Mark[]): boolean =>
  chapters.some((m, i) => i > 0 && chapters[i - 1].number > 1 && m.number === 1 && chapters[i + 1]?.number === 2);

/**
 * The numbered chapters, in their parts. With no such chapters, the parts alone if `orParts`, which is for a book whose
 * own table of contents is no use: one that has the chapters is better than a few parts.
 */
function byNumber(lines: readonly BookLine[], orParts: boolean): FoundToc | null {
  const [most] = (['word', 'alone', 'titled'] as const)
    .map((kind) => numberedBy(lines, kind))
    .filter((found) => found !== null)
    .sort((a, b) => b.chapters.length - a.chapters.length);
  const best = most ?? (orParts ? numberedByPart(lines) : null);
  if (!best) return null;
  const parts = new Set(most ? notRepeated([...partsAmong(best.marks, most.chapters.at(-1)?.line)]) : best.chapters);
  const marks = best.marks.filter((m) => m.kind !== 'part' || parts.has(m));

  // A title on the next line, when most chapters without one on their own line have it. A few are only short lines.
  const taken = new Set(marks.map((m) => m.line));
  const untitled = marks.filter((m) => !m.title);
  const titles = new Map(untitled.map((m) => [m, titleAfter(lines, m.last, taken)]));
  const titled = [...titles.values()].filter(Boolean).length * 2 >= untitled.length;
  const label = (m: Mark): string => {
    const title = m.title || (titled && titles.get(m)) || '';
    return title ? `${m.name}. ${title}` : m.name;
  };

  const entries: FoundEntry[] = [];
  let into = entries;
  /** The chapters in each part, after those before the first. */
  const held: Mark[][] = [[]];
  const lastPart = marks.findLastIndex((m) => m.kind === 'part');
  marks.forEach((m, i) => {
    const entry: FoundEntry = { label: label(m), line: m.line, subitems: [] };
    // An epilogue after the last part belongs to the book.
    if (m.kind === 'part' || (m.kind === 'epilogue' && i > lastPart)) entries.push(entry);
    else into.push(entry);
    if (m.kind === 'part') {
      into = entry.subitems;
      held.push([]);
    } else if (most?.chapters.includes(m)) held[held.length - 1].push(m);
  });
  return { entries, unplaced: 0, numbered: most?.chapters.length ?? 0, restarts: held.some(startAgain) };
}

// ── By name ──────────────────────────────────────────────────────────────────

/** Text to compare by: letters and numbers only, as a book can punctuate a name two ways. */
const plain = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

/** A name's chapter number, which the text can leave out: a picture, or not there at all. */
const NUMBERED = new RegExp(`^(?:(?:${CHAPTER_WORDS}|${PART_WORDS}) )?${CHAPTER_NUMBER} (?=\\S)`, 'iu');

/** What to look for, for one name: the whole of it, and its title. */
function keysOf(label: string): string[] {
  const name = plain(label);
  return [...new Set([name, name.replace(NUMBERED, '')])].filter(Boolean);
}

/** The most lines that one name can be on. */
const NAME_LINES = 4;

/** A line that says one of the names. */
interface Place {
  line: number;
  words: number;
  key: string;
  name: number;
}

/** The lines that say each of the `keys`, on one line or a few. Lists of names are left out. */
function placesOf(lines: readonly BookLine[], keys: ReadonlyMap<string, number>): Map<string, number[]> {
  const texts = lines.map((line) => (line.text.length > MAX_NAME ? null : plain(line.text)));
  const said: Place[] = [];
  lines.forEach((line, i) => {
    if (!line.begins) return;
    let text = '';
    let key = '';
    for (const next of texts.slice(i, i + NAME_LINES)) {
      if (next === null) break;
      text = `${text} ${next}`.trim();
      if (keys.has(text)) key = text;
    }
    const name = keys.get(key);
    if (name !== undefined) said.push({ line: i, words: line.words, key, name });
  });
  const places = new Map<string, number[]>();
  for (const group of closeTogether(said, CLOSE_NAMES)) {
    const last = group[group.length - 1];
    const isList = new Set(group.map((p) => p.name)).size >= LISTED;
    // The first chapter can come straight after a printed contents page, so its name is there twice.
    const real = !isList ? group : group.some((p) => p !== last && p.name === last.name) ? [last] : [];
    for (const p of real) places.set(p.key, [...(places.get(p.key) ?? []), p.line]);
  }
  return places;
}

/**
 * Which line each name is at, from the lines it could be: the most names that can be placed with every one after the
 * one before.
 *
 * One at a time wouldn't do. A name that is only in a later chapter would take every name after it out of reach.
 */
function placeInOrder(places: ReadonlyArray<readonly number[]>): Map<number, number> {
  interface Step {
    name: number;
    line: number;
    before: Step | null;
  }
  /** The best way to place 1, 2, 3… names: the one that ends earliest. */
  const best: Step[] = [];
  places.forEach((at, i) => {
    // Last line first, so that one name is never placed twice.
    for (const line of [...at].sort((a, b) => b - a)) {
      const found = best.findIndex((s) => s.line >= line);
      const count = found < 0 ? best.length : found;
      best[count] = { name: i, line, before: count > 0 ? best[count - 1] : null };
    }
  });
  const placed = new Map<number, number>();
  for (let step = best.at(-1) ?? null; step; step = step.before) placed.set(step.name, step.line);
  return placed;
}

/**
 * Place the names that aren't in the text by the book's own links, where those work: a heading can say "Dedicated to"
 * where the entry says "Dedication". `links` is the line that each name's link leads to.
 *
 * A link works when no other name's leads to the same line, and it comes between the names before and after it.
 */
function placeByLink(placed: Map<number, number>, links: ReadonlyArray<number | undefined>): void {
  const uses = new Map<number, number>();
  for (const line of links) if (line !== undefined) uses.set(line, (uses.get(line) ?? 0) + 1);
  let before = -1;
  links.forEach((line, i) => {
    if (!placed.has(i) && line !== undefined && uses.get(line) === 1 && line > before) {
      const next = links.findIndex((_, j) => j > i && placed.has(j));
      if (line < (placed.get(next) ?? Number.POSITIVE_INFINITY)) placed.set(i, line);
    }
    before = placed.get(i) ?? before;
  });
}

/**
 * The book's own entries, each where its name is in the text, or where its link leads when that works. One with neither
 * gives its place to those under it.
 */
function byName(
  lines: readonly BookLine[],
  toc: readonly NamedEntry[],
  leadsTo: ReadonlyMap<string, number>
): FoundToc | null {
  const labels: string[] = [];
  const links: Array<number | undefined> = [];
  const collect = (items: readonly NamedEntry[]): void => {
    for (const item of items) {
      labels.push(labelOf(item));
      links.push(typeof item.href === 'string' ? leadsTo.get(item.href) : undefined);
      collect((item.subitems ?? []) as NamedEntry[]);
    }
  };
  collect(toc);
  const names = labels.map(keysOf);
  /** Which name each key is first for, so that a name and its title count as one. */
  const keys = new Map<string, number>();
  names.forEach((own, i) => {
    for (const key of own) if (!keys.has(key)) keys.set(key, i);
  });
  if (new Set(keys.values()).size < LISTED) return null;

  const places = placesOf(lines, keys);
  const placed = placeInOrder(names.map((own) => own.flatMap((key) => places.get(key) ?? [])));
  const at = [...placed.values()].sort((a, b) => a - b);
  if (at.length < Math.max(MIN_CHAPTERS, labels.length / 2) || !coversBook(lines, at)) return null;
  placeByLink(placed, links);

  let i = -1;
  const entriesFor = (items: readonly NamedEntry[]): FoundEntry[] =>
    items.flatMap((item) => {
      const label = labels[++i];
      const line = placed.get(i);
      const subitems = entriesFor((item.subitems ?? []) as NamedEntry[]);
      return line === undefined ? subitems : [{ label, line, subitems }];
    });
  const entries = entriesFor(toc);
  return { entries, unplaced: labels.length - placed.size, numbered: 0, restarts: false };
}
