// The reader's place is saved a second after the book stops moving, never while it opens, and never an older place than
// the last one reported.

import type { App, TFile } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveLocation } from '../progress';
import { PlaceSaver } from '../reader/PlaceSaver';

vi.mock('../progress', () => ({ saveLocation: vi.fn(async () => undefined) }));

const book = { path: 'one.epub' } as TFile;
const other = { path: 'two.epub' } as TFile;
const written = () => vi.mocked(saveLocation).mock.calls.map(([, file, cfi]) => `${file.path} ${cfi}`);

describe('saving the place in a book', () => {
  let place: PlaceSaver;
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(saveLocation).mockClear();
    place = new PlaceSaver({} as App, () => undefined);
  });
  afterEach(() => vi.useRealTimers());

  it('saves only the last place, a second after the book stops moving', () => {
    place.opening(null);
    place.opened(book, 'start');
    place.moved(book, 'page 1');
    vi.advanceTimersByTime(900);
    place.moved(book, 'page 2');
    vi.advanceTimersByTime(900);
    expect(written()).toEqual([]);
    vi.advanceTimersByTime(100);
    expect(written()).toEqual(['one.epub page 2']);
  });

  it('saves nothing reported while the book opens, however long that takes', () => {
    place.opening('page 9');
    place.moved(book, 'start');
    vi.advanceTimersByTime(5000);
    place.opened(book, 'page 9');
    vi.advanceTimersByTime(5000);
    expect(written()).toEqual([]);
  });

  it('drops a place it passed through when the book comes back to the one saved', () => {
    place.opening('page 9');
    place.opened(book, 'start');
    place.moved(book, 'page 9');
    vi.advanceTimersByTime(5000);
    expect(written()).toEqual([]);
    expect(place.saved).toBe('page 9');
  });

  it('saves where a book opened for the first time', () => {
    place.opening(null);
    place.opened(book, 'cover');
    vi.advanceTimersByTime(1000);
    expect(written()).toEqual(['one.epub cover']);
  });

  it('saves every half a minute while auto-scroll moves the text, and a second after it stops', () => {
    place.opening('start');
    place.opened(book, 'start');
    for (let s = 3; s <= 60; s += 3) {
      vi.advanceTimersByTime(3000);
      place.moved(book, `after ${s} s`, true);
    }
    expect(written()).toEqual(['one.epub after 30 s']);
    place.moved(book, 'paused');
    vi.advanceTimersByTime(1000);
    expect(written()).toEqual(['one.epub after 30 s', 'one.epub paused']);
  });

  it('saves the last place of auto-scroll when the book closes', () => {
    place.opening('start');
    place.opened(book, 'start');
    place.moved(book, 'one', true);
    place.moved(book, 'two', true);
    place.leave();
    expect(written()).toEqual(['one.epub two']);
  });

  it('saves at once when the app is put away while auto-scroll moves the text, and goes on after', () => {
    place.opening('start');
    place.opened(book, 'start');
    place.moved(book, 'one', true);
    place.moved(book, 'two', true);
    place.saveNow();
    expect(written()).toEqual(['one.epub two']);
    vi.advanceTimersByTime(60_000);
    expect(written()).toHaveLength(1);
    place.moved(book, 'three');
    vi.advanceTimersByTime(1000);
    expect(written()).toEqual(['one.epub two', 'one.epub three']);
  });

  it('saves at once when the book closes, and nothing it reports as it goes', () => {
    place.opening('page 9');
    place.opened(book, 'page 9');
    place.moved(book, 'page 10');
    place.leave();
    expect(written()).toEqual(['one.epub page 10']);
    place.moved(other, 'start');
    vi.advanceTimersByTime(5000);
    expect(written()).toHaveLength(1);
  });

  it('closes a book that has not moved without saving anything', () => {
    place.opening('page 9');
    place.opened(book, 'page 9');
    place.leave();
    expect(written()).toEqual([]);
  });
});
