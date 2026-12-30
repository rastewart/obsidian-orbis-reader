// The reading ruler over a page: what turns it on, when it makes way, and that it follows the text. Where the band goes
// is in ruler-place.test.ts, and how it looks over a real page in e2e/tests/reading-ruler.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReaderContext } from '../reader/ReaderContext';
import { augmentDom } from './dom-augment';

const device: Record<string, unknown> = {};
vi.mock('../device-settings', () => ({
  deviceSetting: (key: string) => device[key],
  setDeviceSetting: (key: string, value: unknown) => {
    device[key] = value;
  },
}));
const notices: string[] = [];
vi.mock('obsidian', async (original) => ({
  ...(await original<object>()),
  Notice: class {
    constructor(message: string) {
      notices.push(message);
    }
  },
}));

augmentDom();
const { ReadingRuler } = await import('../reader/ReadingRuler');

const LINE = 24;
const PAGE = 600;
const rect = (top: number, height: number, width = 400) =>
  ({ top, bottom: top + height, left: 0, right: width, width, height }) as DOMRect;

type Renderer = HTMLElement & { start: number; size: number; viewSize: number; scrolled?: boolean; scrollProp: string };

describe('the reading ruler', () => {
  let ruler: InstanceType<typeof ReadingRuler>;
  let renderer: Renderer;
  let doc: Document;
  let flow: string;
  let setAside: boolean;
  let moving: boolean;
  /** Blank after the second line, as between two paragraphs. */
  let gap: number;
  const changed = vi.fn(() => ruler.refresh());

  /** A section of `lines` lines, one to a paragraph, with 48px of blank at both ends. */
  const section = (lines: number): void => {
    doc = document.implementation.createHTMLDocument();
    for (let i = 0; i < lines; i++) doc.body.appendChild(doc.createElement('p')).textContent = `line ${i}`;
    const frame = document.createElement('iframe');
    frame.getBoundingClientRect = () => rect(-renderer.start, lines * LINE + 96);
    Object.defineProperty(doc, 'defaultView', {
      value: { frameElement: frame, getComputedStyle: () => ({ lineHeight: `${LINE}px` }) },
    });
    renderer.viewSize = lines * LINE + 96;
    renderer.start = 0;
  };
  const report = () => {
    const range = doc.createRange();
    range.selectNodeContents(doc.body);
    renderer.dispatchEvent(new CustomEvent('relocate', { detail: { range } }));
  };
  const scrollTo = (at: number) => {
    renderer.start = at;
    renderer.dispatchEvent(new Event('scroll'));
  };
  const layer = () => document.querySelector<HTMLElement>('.orbis-reading-ruler')!;
  const band = () =>
    ['top', 'bottom'].map((edge) => Number.parseFloat(layer().style.getPropertyValue(`--orbis-ruler-${edge}`)));

  beforeEach(() => {
    document.body.replaceChildren();
    notices.length = 0;
    changed.mockClear();
    for (const key of Object.keys(device)) delete device[key];
    Object.assign(device, { readingRuler: false, readingRulerLines: 3, readingRulerDimming: 'medium' });
    flow = 'scrolled';
    setAside = moving = false;
    gap = 0;
    // A line is 18px of letters in the middle of 24. The test DOM has no layout, so it has no such method to spy on.
    Range.prototype.getClientRects = function (this: Range) {
      const nth = Number(this.startContainer.nodeValue?.split(' ')[1]);
      return [rect(48 + nth * LINE + (nth > 1 ? gap : 0) + 3, 18)] as unknown as DOMRectList;
    };
    renderer = Object.assign(document.createElement('div'), {
      start: 0,
      size: PAGE,
      viewSize: 0,
      scrolled: true,
      scrollProp: 'scrollTop',
    });
    renderer.getBoundingClientRect = () => rect(0, PAGE);
    const host = document.body.appendChild(document.createElement('div'));
    host.append(renderer);
    const ctx = {
      get flow() {
        return flow;
      },
    } as unknown as ReaderContext;
    ruler = new ReadingRuler(ctx, {
      nextSection: { furthest: () => undefined, box: () => null },
      currentSectionDoc: () => doc,
      moving: () => moving,
      setAside: () => setAside,
      changed,
    });
    ruler.buildToolbarButton(document.body);
    ruler.buildLayer(host, document.createElement('div'));
    layer().isShown = () => layer().style.display !== 'none';
    ruler.follow(renderer);
    section(200);
    report();
  });
  afterEach(() => {
    ruler.dispose();
    vi.restoreAllMocks();
  });

  it('is off until it is turned on, and stays on for the next book', () => {
    expect(layer().isShown()).toBe(false);
    ruler.toggle();
    expect(device.readingRuler).toBe(true);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(layer().isShown()).toBe(true);
    expect(ruler.toolbarButton?.classList.contains('is-active')).toBe(true);
    expect(notices).toEqual([]);

    ruler.toggle();
    expect(layer().isShown()).toBe(false);
    expect(ruler.toolbarButton?.classList.contains('is-active')).toBe(false);
  });

  it('says why it cannot be turned on, and leaves the setting alone', () => {
    flow = 'paginated';
    renderer.scrolled = false;
    ruler.toggle();
    renderer.scrolled = undefined;
    ruler.toggle();
    renderer.scrolled = true;
    renderer.scrollProp = 'scrollLeft';
    ruler.toggle();
    expect(notices).toEqual([
      'The reading ruler is only available in Scrolled mode.',
      "The reading ruler isn't available for this book.",
      "The reading ruler isn't available for this book.",
    ]);
    expect(device.readingRuler).toBe(false);
  });

  it('says that it is on where a section is too short to show it', () => {
    section(10);
    report();
    ruler.toggle();
    expect(layer().isShown()).toBe(false);
    expect(notices).toEqual(['Reading ruler: on']);
  });

  it('starts on the first lines, and has whole lines in it wherever the text stops', () => {
    ruler.toggle();
    expect(band()).toEqual([48, 48 + 3 * LINE]);
    for (const at of [35, 701, 1000, 1717]) {
      scrollTo(at);
      report();
      const [top, bottom] = band();
      expect((top + at - 48) % LINE).toBeCloseTo(0);
      expect(bottom - top).toBe(3 * LINE);
    }
    scrollTo(renderer.viewSize - PAGE);
    report();
    expect(band()[1]).toBe(PAGE - 48);
  });

  it('stays still while the text moves, from where it stopped', () => {
    ruler.toggle();
    scrollTo(1000);
    report();
    const still = band();
    for (const at of [1003, 1011, 1500]) {
      scrollTo(at);
      expect(band()).toEqual(still);
    }
    moving = true; // auto-scroll has its place reported as it goes
    scrollTo(1507);
    report();
    expect(band()).toEqual(still);
  });

  it('gets back to its own height as the text goes, after lines with a blank between them', () => {
    gap = 20;
    ruler.toggle();
    expect(band()).toEqual([48, 48 + 3 * LINE + 20]);
    scrollTo(6);
    expect(band()).toEqual([51, 51 + 3 * LINE + 14]);
    scrollTo(40);
    expect(band()).toEqual([68, 68 + 3 * LINE]);
  });

  it('makes way for search and listening, and is hidden until a new section is laid out', () => {
    ruler.toggle();
    setAside = true;
    ruler.refresh();
    expect(layer().isShown()).toBe(false);
    expect(ruler.pace()).toBe(1);
    setAside = false;
    ruler.refresh();
    expect(layer().isShown()).toBe(true);
    renderer.dispatchEvent(new Event('load'));
    expect(layer().isShown()).toBe(false);
    report();
    expect(layer().isShown()).toBe(true);
  });

  it('takes its share of the speed only while it moves, and has its own lines left at the end', () => {
    expect(ruler.unread()).toBeUndefined();
    ruler.toggle();
    expect(ruler.pace()).toBeCloseTo(1 / 1.5);
    scrollTo(1000);
    expect(ruler.pace()).toBe(1);
    scrollTo(renderer.viewSize - PAGE);
    expect(ruler.pace()).toBeCloseTo(1 / 1.5);
    expect(ruler.unread()).toBe(3 * LINE);
  });
});
