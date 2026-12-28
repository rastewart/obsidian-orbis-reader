import { describe, expect, it } from 'vitest';
import { afterLastBatch, batchNotice, failedNotice } from '../sources/batch';
import type { DownloadOutcome } from '../sources/download';

const saved: DownloadOutcome = { kind: 'saved', title: 'A', path: 'Books/A.epub', notePath: null };
const skipped: DownloadOutcome = { kind: 'skipped', title: 'B', path: 'Books/B.epub' };
const failed: DownloadOutcome = { kind: 'failed', title: 'C', reason: 'not-found' };

describe('batchNotice', () => {
  it('counts what was saved, and leaves out what there was none of', () => {
    expect(batchNotice([saved, saved], 0)).toBe('Downloads finished. 2 saved.');
  });

  it('counts failures and books already in the vault apart', () => {
    expect(batchNotice([saved, skipped, failed], 0)).toBe(
      'Downloads finished. 1 saved, 1 already in your vault, 1 not downloaded.'
    );
  });

  it('says a stopped batch was stopped, and counts the books never tried as not downloaded', () => {
    expect(batchNotice([saved, failed], 3)).toBe('Downloads stopped. 1 saved, 4 not downloaded.');
  });
});

describe('failedNotice', () => {
  it('puts each title in quotes, as a title can have an “and” of its own', () => {
    expect(failedNotice(['Salt and Sand'])).toBe('Something went wrong with “Salt and Sand”. Try again.');
    expect(failedNotice(['Tides', 'Salt and Sand'])).toBe(
      'Something went wrong with “Tides” and “Salt and Sand”. Try again.'
    );
  });
});

describe('afterLastBatch', () => {
  it('starts a second batch only once the first has ended', async () => {
    const order: string[] = [];
    let end = (): void => {};
    const first = afterLastBatch(async () => {
      order.push('first starts');
      await new Promise<void>((resolve) => {
        end = resolve;
      });
      order.push('first ends');
    });
    const second = afterLastBatch(async () => {
      order.push('second starts');
    });
    await new Promise((r) => setTimeout(r, 5));
    expect(order).toEqual(['first starts']);
    end();
    await Promise.all([first, second]);
    expect(order).toEqual(['first starts', 'first ends', 'second starts']);
  });

  it('runs the next batch after one that failed, and still reports the failure', async () => {
    await expect(afterLastBatch(() => Promise.reject(new Error('no room')))).rejects.toThrow('no room');
    await expect(afterLastBatch(async () => 'ran')).resolves.toBe('ran');
  });
});
