// A small Chrome DevTools Protocol client for the Obsidian window the end-to-end tests drive.
//
// **Why not Playwright or WebdriverIO.** Both can drive Electron, and both bring a browser download, a driver and a
// test framework the repository would then keep in step with Obsidian. What the tests need is narrower: run code in
// the page, press keys, take a screenshot and hear about errors. CDP does all four over one WebSocket, and Node has
// `fetch` and `WebSocket` built in, so this file is the whole dependency.

import { writeFileSync } from 'node:fs';

interface CdpMessage {
  id?: number;
  method?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
  error?: { message: string };
}

interface RemoteObject {
  type: string;
  value?: unknown;
  description?: string;
}

interface ExceptionDetails {
  text: string;
  exception?: RemoteObject;
}

/**
 * `promise`'s value, or `timedOut` once `ms` have passed. A page that froze never answers, so every wait on one that
 * might have frozen (a screenshot after a failure, closing Obsidian) has an end.
 */
export function within<T, U>(promise: Promise<T>, ms: number, timedOut: U): Promise<T | U> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => resolve(timedOut), ms);
    promise.then(
      (v) => (clearTimeout(timer), resolve(v)),
      (e) => (clearTimeout(timer), reject(e))
    );
  });
}

/** An error the page reported while a test ran: an uncaught exception or a `console.error`. */
export interface PageError {
  kind: 'exception' | 'console';
  text: string;
}

export class Page {
  private nextId = 0;
  private readonly pending = new Map<number, (msg: CdpMessage) => void>();
  /** Every error since the last `takeErrors()`. */
  private errors: PageError[] = [];

  private constructor(private readonly ws: WebSocket) {
    ws.addEventListener('message', (event) => this.onMessage(JSON.parse(String(event.data)) as CdpMessage));
  }

  /** Connects to Obsidian's main window, the page whose URL ends in `index.html`. */
  static async connect(port: number): Promise<Page> {
    const targets = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()) as {
      type: string;
      url: string;
      webSocketDebuggerUrl: string;
    }[];
    const target = targets.find((t) => t.type === 'page' && t.url.endsWith('index.html'));
    if (!target) throw new Error('Obsidian has no main window yet');
    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise<void>((resolve, reject) => {
      ws.addEventListener('open', () => resolve(), { once: true });
      ws.addEventListener('error', () => reject(new Error('could not connect to Obsidian')), { once: true });
    });
    const page = new Page(ws);
    await page.send('Runtime.enable');
    await page.send('Page.enable');
    // **The window keeps focus, whatever else is in front.** On a desktop, reading history counts time only while
    // Obsidian's window has focus. A run that someone works beside, or a window that opens behind another, would
    // otherwise count nothing, and its tests would fail at random.
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    return page;
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, (msg) => (msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result ?? {})));
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  /**
   * Runs `fn` in the page with `args`, and returns what it returns.
   *
   * `fn` crosses as source text, so it can use only its arguments and the page's globals (`app`, `document`), never
   * a variable from the test file. The arguments cross as JSON.
   *
   * **`__name`.** tsx compiles the test files with esbuild's `keepNames`, which wraps every inner function in
   * `__name(fn, "name")`. That helper exists in Node, not in the page, so a no-op one is defined around the call.
   *
   * **A promise is held in the page until it settles.** The debugger alone holds it weakly, so a garbage collection
   * while it was pending failed the test with "Promise was collected".
   */
  async run<A extends unknown[], R>(fn: (...args: A) => R | Promise<R>, ...args: A): Promise<R> {
    const call = `(${fn.toString()})(...${JSON.stringify(args)})`;
    const expression = `(() => {
      const __name = (f) => f;
      const result = ${call};
      if (!(result instanceof Promise)) return result;
      const held = (window.__orbisE2eHeld ??= new Set());
      held.add(result);
      const drop = () => held.delete(result);
      result.then(drop, drop);
      return result;
    })()`;
    const res = (await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })) as { result: RemoteObject; exceptionDetails?: ExceptionDetails };
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text);
    }
    return res.result.value as R;
  }

  /**
   * A real key press, as a person's would arrive: Obsidian closes a dialog on Escape this way. `held` is how many times
   * the key repeats before it's let go, 90 ms apart.
   */
  async press(
    key:
      | 'Escape'
      | 'Enter'
      | 'ArrowRight'
      | 'ArrowLeft'
      | 'ArrowUp'
      | 'ArrowDown'
      | 'Tab'
      | ' '
      | 'PageDown'
      | 'PageUp'
      | 'Home'
      | 'End',
    held = 0
  ): Promise<void> {
    const codes = {
      Escape: 27,
      Enter: 13,
      ArrowRight: 39,
      ArrowLeft: 37,
      ArrowUp: 38,
      ArrowDown: 40,
      Tab: 9,
      ' ': 32,
      PageDown: 34,
      PageUp: 33,
      Home: 36,
      End: 35,
    } as const;
    const base = { key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: codes[key] };
    // Enter comes with its character, as from a keyboard: that is what presses the button that has the focus.
    const typed = key === 'Enter' ? { text: '\r' } : {};
    await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, ...typed });
    for (let i = 0; i < held; i++) {
      await new Promise((r) => setTimeout(r, 90));
      await this.send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, autoRepeat: true });
    }
    await this.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  }

  /** A real mouse click at a place on the screen. */
  async click(x: number, y: number): Promise<void> {
    const at = { x, y, button: 'left', clickCount: 1 };
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...at });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...at });
  }

  /** A real finger, down at a place on the screen, moved `by` px up over half a second, then lifted after `restMs`. */
  async touch(x: number, y: number, by = 0, restMs = 0): Promise<void> {
    const send = (type: string, points: { x: number; y: number }[]) =>
      this.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    try {
      await send('touchStart', [{ x, y }]);
      for (let i = 1; by && i <= 10; i++) {
        await new Promise((r) => setTimeout(r, 50));
        await send('touchMove', [{ x, y: y - (by * i) / 10 }]);
      }
      await new Promise((r) => setTimeout(r, restMs));
      await send('touchEnd', []);
      await new Promise((r) => setTimeout(r, 100));
    } finally {
      await this.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
  }

  /** Whether the page still runs script. One that froze, as a layout that never ends does, answers nothing. */
  async responsive(ms: number): Promise<boolean> {
    return within(
      this.run(() => true).catch(() => false),
      ms,
      false
    );
  }

  async screenshot(path: string): Promise<void> {
    const res = (await this.send('Page.captureScreenshot', { format: 'png' })) as { data: string };
    writeFileSync(path, Buffer.from(res.data, 'base64'));
  }

  /** The errors since the last call, and a fresh list for the next test. */
  takeErrors(): PageError[] {
    const taken = this.errors;
    this.errors = [];
    return taken;
  }

  close(): void {
    this.ws.close();
  }

  private onMessage(msg: CdpMessage): void {
    if (msg.id !== undefined) {
      this.pending.get(msg.id)?.(msg);
      this.pending.delete(msg.id);
      return;
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const details = (msg.params as { exceptionDetails: ExceptionDetails }).exceptionDetails;
      this.errors.push({ kind: 'exception', text: details.exception?.description ?? details.text });
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const params = msg.params as { type: string; args: RemoteObject[] };
      if (params.type === 'error') {
        const text = params.args.map((a) => (a.value !== undefined ? String(a.value) : a.description)).join(' ');
        this.errors.push({ kind: 'console', text });
      }
    }
  }
}
