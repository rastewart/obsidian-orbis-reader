// Play on the last screen of a section: it goes to the next one only once auto-scroll has given that screen its time.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReaderContext } from '../reader/ReaderContext';
import { augmentDom } from './dom-augment';

type Made = { doc: Document; past: number | undefined; end: (why: string) => void };
const made: Made[] = [];
const PAST = 120;
vi.mock('../reader/text-mover', () => ({
  atSectionEnd: (r: { atEnd: boolean }) => r.atEnd,
  TextMover: class {
    pastEnd = PAST;
    stop = () => undefined;
    constructor(_renderer: unknown, doc: Document, calls: { ended: (why: string) => void }, past?: number) {
      made.push({ doc, past, end: calls.ended });
    }
  },
}));
vi.mock('../reader/SecondaryBar', () => ({
  SecondaryBar: class {
    build = (container: HTMLElement) => container.appendChild(document.createElement('div'));
    isOpen = () => true;
    dispose = () => undefined;
  },
}));

augmentDom();
const { AutoScroll } = await import('../reader/AutoScroll');

const sectionOf = (tag: 'p' | 'img', text = ''): Document => {
  const doc = document.implementation.createHTMLDocument();
  doc.body.appendChild(doc.createElement(tag)).textContent = text;
  return doc;
};

describe('Play on the last screen of a section', () => {
  let section: Document;
  let renderer: { start: number; scrolled: boolean; atEnd: boolean };
  let auto: InstanceType<typeof AutoScroll>;
  const next = vi.fn();
  const putAway = vi.fn();
  const playOrPause = async () => {
    auto.playKey({ key: ' ', repeat: false });
    await new Promise((r) => setTimeout(r));
  };

  beforeEach(() => {
    vi.clearAllMocks();
    made.length = 0;
    section = sectionOf('p', 'Some words');
    renderer = { start: 900, scrolled: true, atEnd: true };
    next.mockImplementation(async () => {
      section = sectionOf('p', 'Some words');
      renderer.start = 0;
    });
    const ctx = {
      foliateView: { renderer, next },
      contentEl: document.body.appendChild(document.createElement('div')),
      clearSelection: () => false,
      currentSectionIndex: 1,
      debug: () => undefined,
    } as unknown as ReaderContext;
    auto = new AutoScroll(ctx, {} as never, {
      currentSectionDoc: () => section,
      covered: () => false,
      inFront: () => true,
      stillReading: () => undefined,
      focusReader: () => undefined,
      putAway,
    });
    auto.buildBar(document.body);
  });

  afterEach(() => auto.dispose());

  it('stays in a section that fits on the screen, or whose end was scrolled to', async () => {
    await playOrPause();
    expect(next).not.toHaveBeenCalled();
    expect(made).toHaveLength(1);
    expect(made[0].past ?? 0).toBe(0);
  });

  it('goes on with the rest of the screen after a pause', async () => {
    await playOrPause();
    await playOrPause();
    expect(auto.isPlaying()).toBe(false);
    await playOrPause();
    expect(next).not.toHaveBeenCalled();
    expect(made[1].past).toBe(PAST);
  });

  it('gives the screen its whole time when the text was moved since the pause', async () => {
    await playOrPause();
    await playOrPause();
    renderer.start = 880;
    await playOrPause();
    expect(next).not.toHaveBeenCalled();
    expect(made[1].past ?? 0).toBe(0);
  });

  it('starts from the text in view when the page got shorter since, and there is more to scroll', async () => {
    await playOrPause();
    await playOrPause();
    renderer.atEnd = false; // the top line is where it was
    await playOrPause();
    expect(next).not.toHaveBeenCalled();
    expect(made[1].past ?? 0).toBe(0);
  });

  it('goes straight on from a cover, which has no words, and shows a picture it comes to', async () => {
    const plate = sectionOf('img');
    section = sectionOf('img');
    next.mockImplementationOnce(async () => {
      section = plate;
    });
    await playOrPause();
    expect(next).toHaveBeenCalledTimes(1);
    expect(made.map((m) => m.doc)).toEqual([plate]);
  });

  it('scrolls a picture taller than the screen', async () => {
    section = sectionOf('img');
    renderer.atEnd = false;
    await playOrPause();
    expect(next).not.toHaveBeenCalled();
  });

  it('goes to the next section once the screen has had its time, and starts at its top', async () => {
    await playOrPause();
    made[0].end('end');
    expect(auto.isPlaying()).toBe(false);
    await playOrPause();
    expect(next).toHaveBeenCalledTimes(1);
    expect(made[1].doc).toBe(section);
    expect(made[1].past ?? 0).toBe(0);
  });

  it('stays when something else paused it there', async () => {
    await playOrPause();
    made[0].end('selection');
    await playOrPause();
    expect(next).not.toHaveBeenCalled();
    expect(made[1].past).toBe(PAST);
  });

  it('pauses and has the place saved when the app is put away', async () => {
    await playOrPause();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(auto.isPlaying()).toBe(false);
    expect(putAway).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(putAway).toHaveBeenCalledTimes(1);
  });
});
