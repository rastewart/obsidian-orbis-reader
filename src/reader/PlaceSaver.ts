import type { App, TFile } from 'obsidian';
import { saveLocation } from '../progress';

/** How long the reader stays before the place is saved. */
const SAVE_AFTER_MS = 1000;
/** How often it's saved while auto-scroll moves the text, which never stays. Each save is a write, and synced. */
const SAVE_MOVING_MS = 30_000;

/**
 * Saves the reader's place in the open book, a second after it stops moving.
 *
 * **Nothing is saved while a book opens.** Laying it out reports the start of the file, and sometimes other places,
 * before the one it opens at. Those aren't where the reader is.
 *
 * **A new place always drops the one waiting,** also when it's the place already saved. A book reopened where it was left
 * reports the start of the file, then the place it has saved. Leaving the first one waiting saved it, and the next
 * time the book opened at the start of the file.
 */
export class PlaceSaver {
  private timer: number | null = null;
  /** The timer runs from the first place of a stretch of auto-scroll, not from the last. */
  private moving = false;
  /** What the timer is about to save. It can be a sentence from the full-screen player, not the page in view. */
  private waiting: { file: TFile; cfi: string } | null = null;
  private open = false;
  /** The place in the book's file for this device. */
  saved: string | null = null;

  constructor(
    private readonly app: App,
    private readonly log: (message: string) => void
  ) {}

  /** A book starts to open at the place saved for it, or at its start for null. */
  opening(saved: string | null): void {
    this.leave();
    this.saved = saved;
  }

  /** The book is laid out, at `cfi`. From here on its places are saved. */
  opened(file: TFile, cfi: string | null): void {
    this.open = true;
    if (cfi) this.moved(file, cfi);
  }

  /** The reader, or the sentence being read aloud, is at `cfi`. `moving`: auto-scroll is taking the text on from it. */
  moved(file: TFile, cfi: string, moving = false): void {
    if (!this.open) return;
    if (moving && this.moving && this.timer !== null) {
      this.waiting = { file, cfi };
      return;
    }
    this.stopTimer();
    if (cfi === this.saved) return;
    this.moving = moving;
    this.waiting = { file, cfi };
    this.timer = window.setTimeout(() => this.saveWaiting(), moving ? SAVE_MOVING_MS : SAVE_AFTER_MS);
  }

  /** Save what is waiting now: the app was put away, and the device may close it before the timer runs. */
  saveNow(): void {
    if (this.waiting) this.saveWaiting();
  }

  /** The book closes, or another takes its place: save what is waiting now, and nothing more until one has opened. */
  leave(): void {
    this.saveNow();
    this.open = false;
  }

  private stopTimer(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
    this.waiting = null;
  }

  private saveWaiting(): void {
    const { waiting } = this;
    this.stopTimer();
    if (!waiting) return;
    this.saved = waiting.cfi;
    this.log(`persist-loc: saved cfi=${waiting.cfi.slice(0, 48)}`);
    void saveLocation(this.app, waiting.file, waiting.cfi);
  }
}
