// Dialogs and Obsidian 1.16's native interface on a phone: its buttons are drawn over the page, and its Settings is a
// sheet with a document of its own.

import type { App } from 'obsidian';
import { afterEach, describe, expect, it } from 'vitest';
import { BottomBar } from '../native-chrome';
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

describe("Obsidian's bottom bar on a phone, behind the full-screen player", () => {
  /** Obsidian's page with its bar, which `hide` takes out of the page and `show` puts back. */
  function phone() {
    const appEl = document.body.createDiv();
    const workspace = appEl.createDiv({ cls: 'workspace' });
    const containerEl = appEl.createDiv({ cls: 'mobile-navbar' });
    const mobileNavbar = {
      containerEl,
      hide: () => containerEl.remove(),
      show: () => void appEl.appendChild(containerEl),
    };
    const shown = () => containerEl.isConnected;
    return { bar: new BottomBar({ mobileNavbar } as unknown as App), mobileNavbar, workspace, shown };
  }
  const settled = () => new Promise((r) => setTimeout(r, 0));
  const roomUsed = () => document.body.classList.contains('orbis-bottom-bar-hidden');

  it('is hidden, and shown again', () => {
    const { bar, shown } = phone();
    bar.setHidden(true);
    expect([shown(), roomUsed()]).toEqual([false, true]);
    bar.setHidden(false);
    expect([shown(), roomUsed()]).toEqual([true, false]);
  });

  it('is hidden again when Obsidian shows it, as after the keyboard closes, until it is let go', async () => {
    const { bar, mobileNavbar, shown } = phone();
    bar.setHidden(true);
    mobileNavbar.show();
    await settled();
    expect(shown()).toBe(false);
    bar.setHidden(false);
    await settled();
    expect(shown()).toBe(true);
  });

  it('shows while a sidebar is open, which needs its buttons', async () => {
    const { bar, workspace, shown } = phone();
    bar.setHidden(true);
    workspace.classList.add('is-primary-sidedock-open');
    await settled();
    expect([shown(), roomUsed()]).toEqual([true, false]);
    workspace.classList.remove('is-primary-sidedock-open');
    await settled();
    expect([shown(), roomUsed()]).toEqual([false, true]);
  });

  it('is not left hidden by focus mode in another tab', () => {
    const { bar, mobileNavbar } = phone();
    mobileNavbar.containerEl.style.setProperty('display', 'none', 'important');
    bar.setHidden(true);
    bar.setHidden(false);
    expect(mobileNavbar.containerEl.style.getPropertyValue('display')).toBe('');
  });

  it('is left alone where Obsidian has none', () => {
    const bar = new BottomBar({} as App);
    bar.setHidden(true);
    expect(roomUsed()).toBe(false);
    bar.setHidden(false);
  });
});
