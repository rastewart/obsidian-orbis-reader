// The debug log on a phone: open, it is a marked element of `body`, the only place Obsidian looks for what its own
// buttons must make way for. Closed, rebuilt or released, nothing of it stays there.

import type { App } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DebugLog } from '../reader/DebugLog';
import { augmentDom } from './dom-augment';

augmentDom();
const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
const setDisplay = (el: HTMLElement, value: string) => el.style.setProperty('display', value);
proto.hide ??= function hide(this: HTMLElement) {
  setDisplay(this, 'none');
};
proto.show ??= function show(this: HTMLElement) {
  this.style.removeProperty('display');
};

const app = { loadLocalStorage: () => null, saveLocalStorage: () => undefined } as unknown as App;
const { body } = document;
const inBody = () => [...body.children].filter((el) => el.classList.contains('orbis-debug-overlay'));

describe('the debug log on a phone', () => {
  let view: HTMLElement;
  let log: DebugLog;
  beforeEach(() => {
    body.replaceChildren();
    body.className = 'is-phone';
    view = body.createDiv({ cls: 'orbis-container' });
    log = new DebugLog(app);
    log.buildPanel(view);
  });
  afterEach(() => {
    log.dispose();
    body.className = '';
  });

  it('opens in the page’s body, marked, and goes back to its view when closed', () => {
    expect(inBody()).toHaveLength(0);
    log.toggle();
    expect(inBody()).toHaveLength(1);
    expect((inBody()[0] as HTMLElement).dataset.coversNativeChrome).toBe('true');
    log.toggle();
    expect(inBody()).toHaveLength(0);
    expect(view.querySelectorAll('.orbis-debug-overlay')).toHaveLength(1);
  });

  it('stays open, and only once, when its view is painted again', () => {
    log.toggle();
    log.buildPanel(view);
    expect(inBody()).toHaveLength(1);
    expect(view.querySelector('.orbis-debug-overlay')).toBeNull();
  });

  it('goes with its view', () => {
    log.toggle();
    log.dispose();
    expect(document.querySelector('.orbis-debug-overlay')).toBeNull();
  });

  it('stays in its view on a computer or a tablet', () => {
    body.className = 'is-mobile is-tablet';
    log.toggle();
    expect(inBody()).toHaveLength(0);
    expect(view.querySelector('.orbis-debug-overlay')).not.toBeNull();
  });
});
