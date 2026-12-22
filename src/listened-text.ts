// What listening has spoken of the open book, by characters, and the locations that makes read.
//
// Pages can't tell it: they don't turn behind the full-screen player, with another pane in front or with the screen
// off. The player says each sentence as it starts, so a sentence counts by how long it played. Pure, and every call
// says what time it is. `reader/ReadingHistory.ts` feeds it. See docs/design/reading-streaks-and-goals.md, What counts
// as reading.

import type { PageChars } from './reader/text-end';

/** The most characters a second a voice speaks at normal speed. Most speak about 15, so half a sentence heard counts. */
const MAX_CHARS_PER_SEC = 30;
/** Taken off the time a sentence needs, since when one ends inside a clip is an estimate. */
const SLACK_MS = 500;
/** The share of a location's text, or of a chapter's part of it, that must be heard for the location to count. */
const HEARD_SHARE = 0.5;

/** A sentence that was heard, and the one that started after it, null when playback stopped. */
export interface HeardSentence {
  chars: PageChars;
  next: PageChars | null;
}

export class ListenedText {
  private sentence: PageChars | null = null;
  /** How long the sentence played before `since`. */
  private playedMs = 0;
  /** When it last started playing, or null while paused. */
  private since: number | null = null;
  /** The text heard, in order, with no two stretches touching. */
  private heard: PageChars[] = [];

  /** The player is at a new sentence, or null where its characters aren't known. Returns the one before, if heard. */
  sentenceAt(now: number, chars: PageChars | null, playing: boolean, rate: number): HeardSentence | null {
    const before = this.sentence;
    // The same sentence drawn again, as when the page comes back to it.
    if (before && chars && before.from === chars.from) return this.setPlaying(now, playing, rate);
    const done = this.finish(now, chars, rate);
    this.sentence = chars;
    this.playedMs = 0;
    this.since = playing ? now : null;
    return done;
  }

  /** Playback started, or stopped. Stopping counts the sentence it stopped in if enough of it was heard. */
  setPlaying(now: number, playing: boolean, rate: number): HeardSentence | null {
    if (playing) {
      this.since ??= now;
      return null;
    }
    if (this.since === null) return null;
    this.playedMs += Math.max(0, now - this.since);
    this.since = null;
    return this.finish(now, null, rate);
  }

  /** Forget what was heard, on a new day, so text heard again counts again. */
  reset(): void {
    this.heard = [];
  }

  /**
   * The locations that `chars` touches with at least half of their text heard. **Where chapters meet in a location,
   * half of one chapter's part is enough**, or a chapter's first and last lines could never count. `cuts` are the
   * characters chapters start at, in any order, and `locChars` is the characters in a location.
   */
  locsHeard(chars: PageChars, locChars: number, cuts: readonly number[]): number[] {
    if (locChars <= 0) return [];
    const out: number[] = [];
    for (let i = Math.floor(chars.from / locChars); i * locChars < chars.to; i++) {
      const start = i * locChars;
      const end = start + locChars;
      const inside = cuts.filter((c) => c > start && c < end).sort((a, b) => a - b);
      const edges = [start, ...inside, end];
      const read = edges.slice(1).some((to, n) => {
        const from = edges[n] ?? start;
        const touched = chars.from < to && chars.to > from;
        return touched && this.heardIn(from, to) >= (to - from) * HEARD_SHARE;
      });
      if (read) out.push(i + 1);
    }
    return out;
  }

  /** The sentence the player is leaving, if it played for long enough, added to the text heard. */
  private finish(now: number, next: PageChars | null, rate: number): HeardSentence | null {
    const chars = this.sentence;
    if (!chars || chars.to <= chars.from) return null;
    const ms = this.playedMs + (this.since === null ? 0 : Math.max(0, now - this.since));
    const needMs = ((chars.to - chars.from) / (MAX_CHARS_PER_SEC * Math.max(0.1, rate))) * 1000 - SLACK_MS;
    if (ms <= 0 || ms < needMs) return null;
    this.add(chars);
    return { chars, next };
  }

  private heardIn(from: number, to: number): number {
    return this.heard.reduce((n, h) => n + Math.max(0, Math.min(to, h.to) - Math.max(from, h.from)), 0);
  }

  private add({ from, to }: PageChars): void {
    const apart = this.heard.filter((h) => h.to < from || h.from > to);
    const joined = this.heard.filter((h) => h.to >= from && h.from <= to);
    const all = { from: Math.min(from, ...joined.map((h) => h.from)), to: Math.max(to, ...joined.map((h) => h.to)) };
    this.heard = [...apart, all].sort((a, b) => a.from - b.from);
  }
}
