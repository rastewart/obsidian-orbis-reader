import { describe, expect, it } from 'vitest';
import type { ChapterPart } from '../book-chapters';
import { SleepTimer, settleSleepStep, settleSleepTimes, sleepChapters } from '../reader/tts/sleep-timer';

const part = (index: number, href: string, p = 1, count = 1): ChapterPart =>
  ({
    index,
    chapterHref: href,
    hrefs: [href],
    part: p,
    partCount: count,
    baseLabel: `Chapter ${href}`,
    label: `Chapter ${href} ${p} of ${count}`,
  }) as unknown as ChapterPart;

// Chapter b is divided into three tracks.
const parts = [part(0, 'a'), part(1, 'b', 1, 3), part(2, 'b', 2, 3), part(3, 'b', 3, 3), part(4, 'c'), part(5, 'd')];

const timer = (): { timer: SleepTimer; pass: (minutes: number) => void } => {
  let now = 1000;
  return { timer: new SleepTimer(() => now), pass: (m) => (now += m * 60_000) };
};

describe('the stored times', () => {
  it('keeps three whole numbers from 1 to 180', () => {
    expect(settleSleepTimes([5, 45, 90])).toEqual([5, 45, 90]);
    expect(settleSleepTimes([0, 500, 12.4])).toEqual([15, 180, 12]);
    expect(settleSleepTimes([10])).toEqual([10, 30, 60]);
    expect(settleSleepTimes(undefined)).toEqual([15, 30, 60]);
    expect(settleSleepTimes(['x', null, NaN])).toEqual([15, 30, 60]);
  });

  it('keeps the order they were set in', () => {
    expect(settleSleepTimes([60, 10, 30])).toEqual([60, 10, 30]);
  });

  it('opens the Minutes row on a multiple of five', () => {
    expect(settleSleepStep(undefined)).toBe(20);
    expect(settleSleepStep(1)).toBe(5);
    expect(settleSleepStep(43)).toBe(45);
    expect(settleSleepStep(999)).toBe(180);
  });
});

describe('a timer in minutes', () => {
  it('counts only while the audio plays', () => {
    const { timer: s, pass } = timer();
    s.startMinutes(15);
    pass(60); // set while paused
    expect(s.left(parts, 0)).toEqual({ kind: 'minutes', minutes: 15 });
    s.setPlaying(true);
    pass(10);
    s.setPlaying(false);
    pass(60);
    expect(s.left(parts, 0)).toEqual({ kind: 'minutes', minutes: 5 });
    expect(s.timeIsUp()).toBe(false);
    s.setPlaying(true);
    pass(5);
    expect(s.timeIsUp()).toBe(true);
  });

  it('starts at once when the audio is already playing', () => {
    const { timer: s, pass } = timer();
    s.setPlaying(true);
    pass(30);
    s.startMinutes(1);
    expect(s.timeIsUp()).toBe(false);
    pass(1);
    expect(s.timeIsUp()).toBe(true);
  });

  it('never shows 0 before it ends', () => {
    const { timer: s, pass } = timer();
    s.setPlaying(true);
    s.startMinutes(2);
    pass(1.99);
    expect(s.left(parts, 0)).toEqual({ kind: 'minutes', minutes: 1 });
  });

  it('runs through the end of a chapter', () => {
    const { timer: s } = timer();
    s.setPlaying(true);
    s.startMinutes(30);
    expect(s.stopsBetween(parts, 0, 1)).toBe(false);
  });
});

describe('a timer in chapters', () => {
  it('counts a chapter divided into tracks as one', () => {
    expect(sleepChapters(parts).map((c) => [c.href, c.first, c.last, c.label])).toEqual([
      ['a', 0, 0, 'Chapter a'],
      ['b', 1, 3, 'Chapter b'],
      ['c', 4, 4, 'Chapter c'],
      ['d', 5, 5, 'Chapter d'],
    ]);
  });

  it('stops at the end of its chapter, and not between the tracks of one', () => {
    const { timer: s } = timer();
    s.startChapter('b');
    expect(s.stopsBetween(parts, 0, 1)).toBe(false);
    expect(s.stopsBetween(parts, 1, 2)).toBe(false);
    expect(s.stopsBetween(parts, 2, 2)).toBe(false);
    expect(s.stopsBetween(parts, 3, 4)).toBe(true);
  });

  it('stops after the chapter Forward went into, when that is later', () => {
    const { timer: s } = timer();
    s.startChapter('a');
    expect(s.left(parts, 4)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter c' });
    expect(s.stopsBetween(parts, 4, 5)).toBe(true);
  });

  it('counts down as chapters go by, and up when rewinding into the one before', () => {
    const { timer: s } = timer();
    s.startChapter('c');
    expect(s.left(parts, 0)).toEqual({ kind: 'chapters', chapters: 3, label: 'Chapter c' });
    expect(s.left(parts, 2)).toEqual({ kind: 'chapters', chapters: 2, label: 'Chapter c' });
    expect(s.left(parts, 4)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter c' });
  });

  it('keeps its count when the reader goes somewhere else', () => {
    const { timer: s } = timer();
    s.startChapter('d');
    s.moved(parts, 5, 0); // back three chapters
    expect(s.left(parts, 0)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter a' });
    expect(s.stopsBetween(parts, 0, 1)).toBe(true);
    s.startChapter('b');
    s.moved(parts, 0, 2); // on, into the middle of a divided chapter
    expect(s.left(parts, 2)).toEqual({ kind: 'chapters', chapters: 2, label: 'Chapter c' });
    expect(s.stopsBetween(parts, 3, 4)).toBe(false);
    expect(s.left(parts, 4)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter c' });
  });

  it('keeps its count through two moves, the second before the audio has arrived', () => {
    const { timer: s } = timer();
    s.startChapter('a');
    s.moved(parts, 0, 1);
    expect(s.left(parts, 0)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter b' });
    s.moved(parts, 0, 4);
    expect(s.left(parts, 4)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter c' });
  });

  it('counts from the chapter chosen when the audio begins in the end of the one before', () => {
    const { timer: s } = timer();
    s.startChapter('a');
    s.moved(parts, 0, 4);
    expect(s.left(parts, 3)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter c' });
    expect(s.stopsBetween(parts, 3, 4)).toBe(false);
    expect(s.left(parts, 4)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter c' });
    expect(s.stopsBetween(parts, 4, 5)).toBe(true);
  });

  it('counts up again when rewinding after a move', () => {
    const { timer: s } = timer();
    s.startChapter('a');
    s.moved(parts, 0, 4);
    s.left(parts, 4);
    expect(s.left(parts, 3)).toEqual({ kind: 'chapters', chapters: 2, label: 'Chapter c' });
  });

  it('has no more chapters than the book has left', () => {
    const { timer: s } = timer();
    s.startChapter('c');
    s.moved(parts, 0, 5);
    expect(s.left(parts, 5)).toEqual({ kind: 'chapters', chapters: 1, label: 'Chapter d' });
  });

  it('stays off, or in minutes, when the reader goes somewhere else', () => {
    const { timer: s } = timer();
    s.moved(parts, 0, 4);
    expect(s.isSet()).toBe(false);
    s.startMinutes(10);
    s.moved(parts, 0, 4);
    expect(s.left(parts, 4)).toEqual({ kind: 'minutes', minutes: 10 });
    expect(s.stopsBetween(parts, 4, 5)).toBe(false);
  });

  it('keeps its chapter when the book is divided into more tracks', () => {
    const { timer: s } = timer();
    const before = [part(0, 'a'), part(1, 'b'), part(2, 'c')];
    s.startChapter('b');
    expect(s.stopsBetween(before, 1, 2)).toBe(true);
    expect(s.stopsBetween(parts, 1, 2)).toBe(false);
    expect(s.stopsBetween(parts, 3, 4)).toBe(true);
  });

  it('stops at the end of the book', () => {
    const { timer: s } = timer();
    s.startChapter('d');
    expect(s.stopsBetween(parts, 5, -1)).toBe(true);
  });
});

it('one timer replaces the other, and off clears both', () => {
  const { timer: s, pass } = timer();
  s.setPlaying(true);
  s.startMinutes(10);
  s.startChapter('b');
  pass(20);
  expect(s.timeIsUp()).toBe(false);
  s.startMinutes(10);
  expect(s.stopsBetween(parts, 3, 4)).toBe(false);
  s.off();
  expect(s.isSet()).toBe(false);
  expect(s.left(parts, 0)).toBeNull();
});
