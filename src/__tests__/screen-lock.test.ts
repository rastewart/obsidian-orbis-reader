// Keeping the screen on: held once, let go when no longer wanted, and asked for again after the device lets go.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScreenLock } from '../reader/screen-lock';

class FakeLock extends EventTarget {
  release = vi.fn(async () => {
    this.dispatchEvent(new Event('release'));
  });
}

describe('keeping the screen on', () => {
  let locks: FakeLock[];
  const request = vi.fn(async () => {
    const lock = new FakeLock();
    locks.push(lock);
    return lock;
  });
  const held = () => locks.filter((l) => l.release.mock.calls.length === 0).length;

  beforeEach(() => {
    locks = [];
    request.mockClear();
    Object.defineProperty(navigator, 'wakeLock', { value: { request }, configurable: true });
  });
  afterEach(() => Reflect.deleteProperty(navigator, 'wakeLock'));

  it('holds one lock however often it is asked, and lets it go', async () => {
    const screen = new ScreenLock();
    await screen.keepOn(true);
    await screen.keepOn(true);
    expect(request).toHaveBeenCalledTimes(1);
    await screen.keepOn(false);
    expect(held()).toBe(0);
  });

  it('keeps none that comes after it stopped being wanted, and one of two asked for at once', async () => {
    const screen = new ScreenLock();
    const asked = screen.keepOn(true);
    await screen.keepOn(false);
    await asked;
    expect(held()).toBe(0);
    await Promise.all([screen.keepOn(true), screen.keepOn(true)]);
    expect(held()).toBe(1);
  });

  it('asks again after the device let go, as it does when the page is hidden', async () => {
    const screen = new ScreenLock();
    await screen.keepOn(true);
    locks[0].dispatchEvent(new Event('release'));
    await screen.keepOn(true);
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('does nothing where the device has no such lock, or refuses it', async () => {
    request.mockRejectedValueOnce(new Error('low battery'));
    await expect(new ScreenLock().keepOn(true)).resolves.toBeUndefined();
    Reflect.deleteProperty(navigator, 'wakeLock');
    await expect(new ScreenLock().keepOn(true)).resolves.toBeUndefined();
  });
});
