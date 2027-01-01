// The sleep timer: how much listening is left before the audio pauses, in minutes or in chapters.
//
// No screen code and no clock of its own, so every rule here can be tested. `TtsController.ts` asks it between
// sentences rather than setting one long timeout, which a device can delay while the app is in the background.
// See docs/design/text-to-speech.md, Sleep timer.

import type { ChapterPart } from '../../book-chapters';

/** The three times in the dialog until they are changed in settings, in minutes. */
export const SLEEP_TIMES_DEFAULT: readonly number[] = [15, 30, 60];
/** What the setting allows, and what **−** and **+** move between, in minutes. */
export const SLEEP_MINUTES = { min: 1, max: 180, step: 5, start: 20 } as const;

const settleMinutes = (value: unknown, otherwise: number): number => {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n) || n < SLEEP_MINUTES.min) return otherwise;
  return Math.min(n, SLEEP_MINUTES.max);
};

/** The three times, whatever the stored value holds. */
export function settleSleepTimes(value: unknown): number[] {
  const list: unknown[] = Array.isArray(value) ? value : [];
  return SLEEP_TIMES_DEFAULT.map((minutes, i) => settleMinutes(list[i], minutes));
}

/** The Minutes row's time: a multiple of the step. */
export function settleSleepStep(value: unknown): number {
  const { step, max, start } = SLEEP_MINUTES;
  return Math.min(max, Math.max(step, Math.round(settleMinutes(value, start) / step) * step));
}

/** A chapter as the timer counts them: every track it is divided into, as one. */
export interface SleepChapter {
  href: string;
  label: string;
  /** Its first and last track. */
  first: number;
  last: number;
}

/** The book's chapters, in reading order. */
export function sleepChapters(parts: readonly ChapterPart[]): SleepChapter[] {
  const out: SleepChapter[] = [];
  parts.forEach((part, i) => {
    const before = out.at(-1);
    if (before?.href === part.chapterHref) before.last = i;
    else out.push({ href: part.chapterHref, label: part.baseLabel || part.label, first: i, last: i });
  });
  return out;
}

const chapterAt = (chapters: readonly SleepChapter[], part: number): number =>
  chapters.findIndex((c) => part >= c.first && part <= c.last);

export type SleepLeft = { kind: 'minutes'; minutes: number } | { kind: 'chapters'; chapters: number; label: string };

export class SleepTimer {
  /** Listening time left in milliseconds, up to `since`. Null when the timer counts chapters or is off. */
  private leftMs: number | null = null;
  /** When the audio last started, or null while it isn't playing. */
  private since: number | null = null;
  /**
   * The chapter to stop after. By its href: the list of tracks is divided again once the book is measured, which
   * moves every number after a long chapter.
   */
  private href: string | null = null;
  private playing = false;

  constructor(private readonly now: () => number) {}

  isSet(): boolean {
    return this.leftMs !== null || this.href !== null;
  }

  startMinutes(minutes: number): void {
    this.href = null;
    this.leftMs = minutes * 60_000;
    this.since = this.playing ? this.now() : null;
  }

  startChapter(href: string): void {
    this.off();
    this.href = href;
  }

  off(): void {
    this.leftMs = null;
    this.since = null;
    this.href = null;
  }

  /** The audio started or stopped. Only listening time counts, so a pause holds the timer. */
  setPlaying(playing: boolean): void {
    if (playing === this.playing) return;
    this.playing = playing;
    if (this.leftMs === null) return;
    if (!playing) this.leftMs = this.msLeft();
    this.since = playing ? this.now() : null;
  }

  private msLeft(): number {
    return Math.max(0, (this.leftMs ?? 0) - (this.since === null ? 0 : this.now() - this.since));
  }

  timeIsUp(): boolean {
    return this.leftMs !== null && this.msLeft() === 0;
  }

  /**
   * Whether the audio stops between two tracks, `to` being -1 at the end of the book. A chapter timer stops after its
   * chapter, or after the one the reader skipped to when that is later.
   */
  stopsBetween(parts: readonly ChapterPart[], from: number, to: number): boolean {
    if (this.timeIsUp()) return true;
    if (this.href === null) return false;
    const chapters = sleepChapters(parts);
    const here = chapterAt(chapters, from);
    if (here < 0 || here === chapterAt(chapters, to)) return false;
    return here >= chapters.findIndex((c) => c.href === this.href);
  }

  /** What is left, for the button and the dialog. Null when the timer is off. */
  left(parts: readonly ChapterPart[], at: number): SleepLeft | null {
    if (this.leftMs !== null) return { kind: 'minutes', minutes: Math.max(1, Math.ceil(this.msLeft() / 60_000)) };
    if (this.href === null) return null;
    const chapters = sleepChapters(parts);
    const here = chapterAt(chapters, at);
    const end = Math.max(
      here,
      chapters.findIndex((c) => c.href === this.href)
    );
    return { kind: 'chapters', chapters: end - Math.max(0, here) + 1, label: chapters[end]?.label ?? '' };
  }
}
