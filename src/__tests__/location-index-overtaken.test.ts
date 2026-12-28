// A location index build whose book closes, or gives way to another in the same tab, keeps and saves nothing.
//
// The build is in steps, waiting for each section. It used to go on after its book had gone: an AZW3 book's chapter
// starts, which only the open book can place, came out empty, and the index was saved and read on every later open.

import type { TFile } from 'obsidian';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LocationIndex } from '../reader/LocationIndex';
import type { LocationIndexHost } from '../reader/LocationIndexHost';
import type { ReaderContext } from '../reader/ReaderContext';

const store = vi.hoisted(() => ({ save: vi.fn(async () => {}), read: vi.fn(async (): Promise<unknown> => null) }));
vi.mock('../progress', async (original) => ({
  ...(await original<typeof import('../progress')>()),
  saveLocsCache: store.save,
  readLocsCache: store.read,
}));

const HREF = 'kindle:pos:fid:0001:off:0000000000';
const doc = new DOMParser().parseFromString('<body><h2 id="a">One</h2><p>Some text here.</p></body>', 'text/html');
const tick = () => new Promise((r) => setTimeout(r, 0));

/** foliate's view of an AZW3 book, whose one contents entry only it can place. */
const kindleView = () =>
  ({
    book: {
      splitTOCHref: () => [0, null],
      resolveHref: async () => ({ index: 0, anchor: (d: Document) => d.querySelector('h2') }),
    },
  }) as unknown as ReaderContext['foliateView'];

function setup() {
  /** Each wait for a section, in turn, let go by calling it. */
  const waits: Array<() => void> = [];
  const section = {
    size: 200,
    createDocument: () => new Promise<Document>((r) => waits.push(() => r(doc))),
  };
  const ctx = {
    app: {},
    bookSections: [section, section],
    lastLocation: null,
    currentFile: { path: 'a.azw3', extension: 'azw3' } as TFile,
    tocItemHref: '',
    foliateView: kindleView(),
    debug: () => {},
  };
  const ready = vi.fn();
  const host = {
    totalBookSize: 400,
    tocItems: [{ href: HREF, label: 'One' }],
    lastSection: null,
    bookTitle: () => '',
    setNavigating: () => {},
    invalidateChapterBoundaries: () => {},
    indexReady: ready,
  } as unknown as LocationIndexHost;
  const index = new LocationIndex(ctx as unknown as ReaderContext, host);
  /** Lets `n` waits go, one after another. */
  const go = async (n: number) => {
    for (let i = 0; i < n; i++) {
      await tick();
      waits.shift()?.();
    }
    await tick();
  };
  /** Three page positions, which is when a book with no location total is measured. */
  const open = () => {
    for (let i = 0; i < 3; i++) index.maybeBuild({ fraction: 0 });
  };
  return { ctx, host, index, ready, go, open, waits };
}

describe('a location index whose book goes', () => {
  beforeEach(() => {
    store.save.mockClear();
    store.read.mockReset().mockResolvedValue(null);
  });

  it('is built and saved with its chapter starts when the book stays', async () => {
    const { index, go, open } = setup();
    open();
    await go(3);
    expect(index.isReady).toBe(true);
    expect(index.anchorOf(HREF)).toBe('a');
    expect(store.save).toHaveBeenCalledTimes(1);
  });

  // Both sections are opened to be measured, then the one with the contents entry again to place it.
  it.each([0, 1, 2])('saves nothing when the book closes after %i of its 3 steps', async (steps) => {
    const { ctx, index, ready, go, open } = setup();
    open();
    await go(steps);
    ctx.foliateView = null;
    await go(4);
    expect(store.save).not.toHaveBeenCalled();
    expect(ready).not.toHaveBeenCalled();
    expect([index.isReady, index.isBuilding]).toEqual([false, false]);
  });

  it.each([0, 1, 2])('leaves the next book in the tab its own, after %i of 3 steps', async (steps) => {
    const { ctx, index, go, open, waits } = setup();
    open();
    await go(steps);
    index.reset();
    ctx.foliateView = kindleView();
    ctx.currentFile = { path: 'b.azw3', extension: 'azw3' } as TFile;
    ctx.bookSections = [ctx.bookSections[0]];
    open();
    await tick();
    expect(index.isBuilding).toBe(true);
    while (waits.length) await go(1);
    expect(index.isReady).toBe(true);
    expect(index.sectionCharCounts).toHaveLength(1);
    expect(store.save).toHaveBeenCalledTimes(1);
  });

  it('uses a saved index only for the table of contents it was measured for', async () => {
    const saved = { totalLocs: 0, sectionWordCounts: [9, 9], sectionHeadings: ['x', ''], tocStartFractions: {} };
    const loads = async (tocKey: string | undefined, savedKey: string | undefined) => {
      store.read.mockResolvedValueOnce({ ...saved, tocKey: savedKey });
      const { host, index, open, waits } = setup();
      Object.assign(host, { tocKey });
      open();
      await tick();
      return { loaded: index.isReady, measuring: waits.length > 0 };
    };
    expect(await loads(undefined, undefined)).toEqual({ loaded: true, measuring: false });
    expect(await loads('a1', 'a1')).toEqual({ loaded: true, measuring: false });
    expect(await loads('a1', undefined)).toEqual({ loaded: false, measuring: true });
    expect(await loads(undefined, 'a1')).toEqual({ loaded: false, measuring: true });
    expect(await loads('a1', 'b2')).toEqual({ loaded: false, measuring: true });
  });

  it('says whether a rebuild finished', async () => {
    const { ctx, index, go } = setup();
    const finished = index.rebuild();
    await go(3);
    expect(await finished).toBe(true);
    // A second rebuild ends the first, and closing the book ends the second.
    const first = index.rebuild();
    const second = index.rebuild();
    await go(1);
    ctx.foliateView = null;
    await go(6);
    expect(await Promise.all([first, second])).toEqual([false, false]);
    expect(store.save).toHaveBeenCalledTimes(1);
  });

  it('does not load a saved index into the next book', async () => {
    let land = (_: unknown) => {};
    store.read.mockReturnValueOnce(new Promise((r) => (land = r)));
    const { index, ready, open } = setup();
    open();
    index.reset();
    land({ totalLocs: 0, sectionWordCounts: [9], sectionHeadings: ['x'], tocStartFractions: {} });
    await tick();
    expect(ready).not.toHaveBeenCalled();
    expect([index.isReady, index.isBuilding]).toEqual([false, false]);
  });
});
