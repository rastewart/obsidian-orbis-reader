// Keeps the screen on, for listening and for auto-scroll. Does nothing where the device has no such lock.

export class ScreenLock {
  private held: WakeLockSentinel | null = null;
  private wanted = false;

  /** Keep the screen on, or stop. The device lets go by itself when the page is hidden, so ask again once it shows. */
  async keepOn(on: boolean): Promise<void> {
    this.wanted = on;
    if (!on) {
      const { held } = this;
      this.held = null;
      await held?.release().catch(() => undefined); // released already
      return;
    }
    if (this.held || !('wakeLock' in navigator)) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      lock.addEventListener('release', () => {
        if (this.held === lock) this.held = null;
      });
      // No longer wanted, or asked for twice, by the time it came.
      if (this.wanted && !this.held) this.held = lock;
      else await lock.release();
    } catch {
      /* refused: the page isn't visible, or the battery is low */
    }
  }
}
