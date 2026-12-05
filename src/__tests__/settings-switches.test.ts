import { describe, expect, it } from 'vitest';
import { featureSwitchRow, NOTE_ICONS_SWITCH, watchFeatureSwitches } from '../settings-switches';

/** A toggle as Obsidian's behaves: setValue shows the value and, like a click, calls the change handler. */
class FakeToggle {
  value = false;
  private changed: ((on: boolean) => void) | null = null;
  setValue(on: boolean): this {
    this.value = on;
    this.changed?.(on);
    return this;
  }
  onChange(fn: (on: boolean) => void): this {
    this.changed = fn;
    return this;
  }
  click(): void {
    this.setValue(!this.value);
  }
}

function fakeApp() {
  const store = new Map<string, string>();
  const handlers = new Map<string, ((...args: unknown[]) => void)[]>();
  const app = {
    loadLocalStorage: (key: string) => store.get(key) ?? null,
    saveLocalStorage: (key: string, value: string) => store.set(key, value),
    workspace: {
      on: (name: string, fn: (...args: unknown[]) => void) => {
        handlers.set(name, [...(handlers.get(name) ?? []), fn]);
        return { name };
      },
      trigger: (name: string, ...args: unknown[]) => {
        for (const fn of handlers.get(name) ?? []) fn(...args);
      },
    },
  };
  return { app, store };
}

describe('the switch rows on Reading behavior', () => {
  it('follow a change made from the book while drawn, and write a change made in them', () => {
    const { app, store } = fakeApp();
    const plugin = { app, registerEvent: () => {} };
    watchFeatureSwitches(plugin as never);
    const toggle = new FakeToggle();
    const row = featureSwitchRow(app as never, NOTE_ICONS_SWITCH, 'Show note icons', '') as unknown as {
      render(setting: unknown): void;
    };
    row.render({ addToggle: (fn: (t: FakeToggle) => void) => fn(toggle) });
    expect(toggle.value).toBe(true); // on until the reader turns them off

    // The toolbar button: the switch changes and every open book is told. The drawn row follows.
    NOTE_ICONS_SWITCH.set(app as never, false);
    expect(toggle.value).toBe(false);

    // The row itself.
    toggle.click();
    expect(store.get('orbis-notes-visible')).toBe('true');
    expect(toggle.value).toBe(true);
  });
});
