// The color of a cover, read once and remembered on this device.
//
// Nothing here is written to a note or synced: it can always be read again from the cover. The file's bytes are read
// through the vault instead of an `<img>`, because on the desktop a cover's URL belongs to another origin and a canvas
// that has drawn it can't be read back.

import type { App, TFile } from 'obsidian';
import { readDeviceValue, writeDeviceValue } from '../device-store';
import { coverColor } from './bookshelf';
import { hashText } from './tile';

const LS_COVER_COLORS = 'orbis-cover-colors';
/** How many colors are kept. The oldest go first. About 20 characters each. */
const MOST_KEPT = 5000;
/** How many covers are read at once. */
const AT_ONCE = 3;
/** The size a cover is drawn at to read its color, in px. */
const SAMPLE = { width: 36, height: 54 };

/** One cover file at one version, in a few characters. A replaced cover has a new time, so it's read again. */
const keyOf = (file: TFile): string => (hashText(`${file.path}|${file.stat.mtime}`) >>> 0).toString(36);

export class CoverColors {
  private known: Map<string, string> | null = null;
  /** Covers that couldn't be read, so they aren't tried again until the Library is opened again. */
  private readonly failed = new Set<string>();
  private readonly waiting = new Map<string, { file: TFile; done: ((color: string) => void)[] }>();
  private readonly queue: string[] = [];
  private reading = 0;
  private saveTimer = 0;

  constructor(
    private readonly app: App,
    private readonly log: (message: string) => void
  ) {}

  /** The color of a cover that has been read before, or null. */
  get(file: TFile): string | null {
    return this.remembered().get(keyOf(file)) ?? null;
  }

  /** Read a cover's color when its turn comes, and call back with it. Doesn't call back if it can't be read. */
  request(file: TFile, done: (color: string) => void): void {
    const key = keyOf(file);
    if (this.failed.has(key)) return;
    const already = this.waiting.get(key);
    if (already) {
      already.done.push(done);
      return;
    }
    this.waiting.set(key, { file, done: [done] });
    this.queue.push(key);
    this.next();
  }

  /** Save what has been read so far. For when the Library closes. */
  flush(): void {
    if (!this.saveTimer) return;
    window.clearTimeout(this.saveTimer);
    this.save();
  }

  private next(): void {
    while (this.reading < AT_ONCE) {
      const key = this.queue.shift();
      const job = key === undefined ? undefined : this.waiting.get(key);
      if (key === undefined || !job) return;
      this.reading++;
      void this.read(job.file).then((color) => {
        this.reading--;
        this.waiting.delete(key);
        if (color) {
          this.remembered().set(key, color);
          this.saveSoon();
          for (const done of job.done) done(color);
        } else {
          this.failed.add(key);
        }
        this.next();
      });
    }
  }

  private async read(file: TFile): Promise<string | null> {
    const started = performance.now();
    try {
      const bitmap = await createImageBitmap(new Blob([await this.app.vault.readBinary(file)]));
      const canvas = createEl('canvas', { attr: SAMPLE });
      const pen = canvas.getContext('2d', { willReadFrequently: true });
      pen?.drawImage(bitmap, 0, 0, SAMPLE.width, SAMPLE.height);
      bitmap.close();
      const color = pen ? coverColor(pen.getImageData(0, 0, SAMPLE.width, SAMPLE.height).data) : null;
      this.log(`cover color ${color ?? 'none'} in ${Math.round(performance.now() - started)} ms`);
      return color;
    } catch (e) {
      this.log(`cover color failed: ${String(e)}`);
      return null;
    }
  }

  private remembered(): Map<string, string> {
    if (!this.known) {
      this.known = new Map();
      for (const entry of (readDeviceValue(LS_COVER_COLORS) ?? '').split(',')) {
        const [key, color] = entry.split('#');
        if (key && color) this.known.set(key, `#${color}`);
      }
    }
    return this.known;
  }

  private saveSoon(): void {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.save(), 2000);
  }

  private save(): void {
    this.saveTimer = 0;
    const kept = Array.from(this.remembered()).slice(-MOST_KEPT);
    writeDeviceValue(LS_COVER_COLORS, kept.map(([key, color]) => key + color).join(','));
  }
}
