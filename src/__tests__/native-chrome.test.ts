// Dialogs and Obsidian 1.16's native interface on a phone: its buttons are drawn over the page, and its Settings is a
// sheet with a document of its own.

import { afterEach, describe, expect, it } from 'vitest';
import { dialogIsOpen } from '../OrbisModal';
import { createOrbisPopup } from '../ui-utils';
import { augmentDom } from './dom-augment';

augmentDom();
const g = globalThis as unknown as Record<string, unknown>;
g.activeDocument = document;
g.activeWindow = window;

afterEach(() => {
  document.body.replaceChildren();
  document.body.className = '';
});

describe('a popup', () => {
  /** The elements of `body` Obsidian's native buttons make way for: it reads only the direct children. */
  const covers = () =>
    [...document.body.children]
      .filter((el) => (el as HTMLElement).dataset.coversNativeChrome)
      .map((el) => el.className);
  const host = { contentEl: document.body, lockMobileHeights: () => {}, unlockMobileHeights: () => {} };

  it('covers the native buttons with its backdrop, until it closes', () => {
    const { close } = createOrbisPopup(host, { title: 'A popup' });
    expect(covers()).toEqual(['modal-bg', 'orbis-popup']);
    close();
    expect(covers()).toEqual([]);
  });

  it('covers them with no backdrop too', () => {
    const { close } = createOrbisPopup(host, { title: 'A popup', showBackdrop: false });
    expect(covers()).toEqual(['orbis-popup']);
    close();
  });
});

describe('a prompt nobody asked for', () => {
  it('waits while Settings is open, in a window or a sheet, unless it may open over it', () => {
    expect(dialogIsOpen()).toBe(false);
    for (const settings of ['is-popout-modal', 'is-native-sheet']) {
      document.body.className = settings;
      expect(dialogIsOpen()).toBe(true);
      expect(dialogIsOpen(true)).toBe(false);
    }
  });
});
