// The wait after startup before this device writes its own record.
//
// **A sync tool that is a plugin starts at the same time as Orbis.** Self-hosted LiveSync appears to check the vault's
// files first and watch them for changes afterwards, so a file written in between isn't sent until Obsidian next
// starts. This device's record is written at every startup that has something new to say, such as an update, and the
// other devices went on seeing the old version.
//
// Only that record waits. What a reader edits is written as soon as it changes, and what other devices wrote is read
// at once.

/** Long enough for a sync tool to start, as an estimate: nothing says when it has. */
export const STARTUP_WAIT_MS = 30_000;

export class StartupWait {
  /** Whether the record may be written. */
  over = false;
  private timer: number | null = null;

  /** Starts the wait. `then` runs once, when it is over. */
  start(then: () => void): void {
    this.stop();
    this.timer = window.setTimeout(() => {
      this.timer = null;
      this.over = true;
      then();
    }, STARTUP_WAIT_MS);
  }

  stop(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
  }
}
