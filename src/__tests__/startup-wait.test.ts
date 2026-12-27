import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STARTUP_WAIT_MS, StartupWait } from '../sync/startup-wait';

describe('the wait before a device writes its own record', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', globalThis);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('is over after the time a sync tool needs to start, and says so once', () => {
    const wait = new StartupWait();
    const then = vi.fn();
    wait.start(then);
    vi.advanceTimersByTime(STARTUP_WAIT_MS - 1);
    expect([wait.over, then.mock.calls.length]).toEqual([false, 0]);
    vi.advanceTimersByTime(STARTUP_WAIT_MS * 3);
    expect([wait.over, then.mock.calls.length]).toEqual([true, 1]);
  });

  it('does nothing after the plugin is unloaded', () => {
    const wait = new StartupWait();
    const then = vi.fn();
    wait.start(then);
    wait.stop();
    vi.advanceTimersByTime(STARTUP_WAIT_MS * 2);
    expect([wait.over, then.mock.calls.length]).toEqual([false, 0]);
  });
});
