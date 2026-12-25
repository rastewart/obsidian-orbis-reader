import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ReadingHistory } from '../reader/ReadingHistory';
import type { PageChars } from '../reader/text-end';

vi.mock('../history-store', () => ({
  readBookHistories: () => Promise.resolve([]),
  readOwnHistory: () => Promise.resolve(null),
  saveHistorySessions: () => Promise.resolve(null),
}));

type Args = ConstructorParameters<typeof ReadingHistory>;

/** One location of 250 words and 1,500 characters holds two short chapters and the start of a long one. */
const starts: Record<string, number> = { one: 0, two: 600, long: 1350 };
let min = 100;
let shown: PageChars = { from: 0, to: 0 };
let history: ReadingHistory;

const pass = (ms: number) => vi.setSystemTime(Date.now() + ms);
/** Turns to a page, which leaves the one before it. */
const turnTo = (from: number, to: number) => {
  shown = { from, to };
  history.relocated('page', 1, undefined, undefined);
};
const counted = () => Object.fromEntries((history as unknown as { log: { counted: Map<string, string> } }).log.counted);

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 1, 12));
  vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  const none = () => undefined;
  const host = {
    enabled: () => true,
    cutoffSec: () => 120,
    isPlaying: () => false,
    listeningRate: () => 1,
    isActivePane: () => true,
    title: () => 'Book',
    syncFolder: () => '',
    rootEl: () => document.body,
    loadedDocs: () => [],
    locForCfi: () => 1,
    locWords: () => 250,
    wordsBetween: () => 0,
    tocItems: () => Object.keys(starts).map((href) => ({ href })),
    chapterMinWords: () => min,
    sectionTexts: () => ({ sectionCharCounts: [15_000], sectionWordCounts: [2500] }),
    removedSessions: () => [],
    onChaptersMarked: () => none,
    counted: none,
    written: none,
    chapterStartChar: (href: string) => starts[href] ?? null,
    bookChars: () => 15_000,
    pageChars: () => shown,
    finishEnd: () => null,
    endRead: none,
    daysDone: none,
  } as unknown as Args[1];
  const ctx = { app: {}, lastLocation: { total: 10 }, currentFile: null, debug: none } as unknown as Args[0];
  history = new ReadingHistory(ctx, host);
  min = 100;
  await history.open({ path: 'book.epub', basename: 'book' } as Parameters<ReadingHistory['open']>[0]);
});

afterEach(async () => {
  await history.close();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it('counts the short chapter on screen when the minimum length changes, once its page is left', () => {
  turnTo(0, 600);
  pass(1000);
  min = 0;
  pass(60_000);
  turnTo(600, 1350);
  expect(counted()).toEqual({ one: '2026-12-01' });
});

it('does not count a short chapter again from a glance at its end, in a book left open for over a week', () => {
  turnTo(600, 1350);
  pass(60_000);
  turnTo(5000, 6000);
  expect(counted()).toEqual({ two: '2026-12-01' });
  pass(8 * 86_400_000);
  turnTo(600, 1350);
  pass(600);
  turnTo(5000, 6000);
  expect(counted()).toEqual({ two: '2026-12-01' });
  turnTo(600, 1350);
  pass(60_000);
  turnTo(5000, 6000);
  expect(counted()).toEqual({ two: '2026-12-09' });
});
