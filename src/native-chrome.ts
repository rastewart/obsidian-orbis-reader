// Obsidian's native interface on phones, from 1.16: the header and navigation buttons are the system's own, drawn over
// the page, so nothing on the page can cover them and hiding `.mobile-navbar` doesn't hide them. Everything here does
// nothing where there is no native interface: an older Obsidian, a computer, a tablet, or the setting turned off.
//
// None of it is public API (app.js 1.16.2). If a name drifts, the buttons show over a dialog or the book again.
// See docs/design/dialog-system.md, Obsidian's native interface.

import type { App } from 'obsidian';

/**
 * Mark an element of `body` that Obsidian's native buttons must make way for. Obsidian looks for its own dialogs and
 * menus there, and for this mark. An `OrbisModal` needs none, since it is one of Obsidian's dialogs. An older Obsidian
 * ignores it.
 */
export function coverNativeChrome(el: HTMLElement): void {
  el.dataset.coversNativeChrome = 'true';
}

/** Set on `body` by Obsidian while its bars are out of the way, as when a note is scrolled. The native ones follow it. */
const HIDDEN_NAV = 'is-hidden-nav';
/** On the workspace while a phone's sidebar is open. */
const SIDEBAR_OPEN = '.workspace:is(.is-primary-sidedock-open, .is-secondary-sidedock-open)';

/**
 * Hide the native bars, for focus mode. Not while a sidebar is open: Obsidian shows them again for it, and they hold
 * the sidebar's own buttons. Returns whether there is a native interface to hide.
 */
export function hideNativeBars(doc: Document): boolean {
  const { body } = doc;
  if (!body.classList.contains('has-native-chrome')) return false;
  if (!body.classList.contains(HIDDEN_NAV) && !doc.querySelector(SIDEBAR_OPEN)) body.classList.add(HIDDEN_NAV);
  return true;
}

/** Whether the native bars are out of the way now. */
export function nativeBarsHidden(doc: Document): boolean {
  return doc.body.classList.contains(HIDDEN_NAV);
}

/** Show the native bars again. */
export function showNativeBars(doc: Document): void {
  doc.body.classList.remove(HIDDEN_NAV);
}

/** Obsidian's bottom bar on a phone, with the two calls it makes itself as the keyboard opens and closes. */
interface ObsidianBottomBar {
  containerEl: HTMLElement;
  hide(): void;
  show(): void;
}

/**
 * Hides Obsidian's bottom bar on a phone and leaves the header, for the full-screen audio player. By Obsidian's own
 * `mobileNavbar.hide()`, which takes the bar out of the page and, from 1.16, the native buttons with it.
 *
 * Obsidian shows the bar again after the keyboard closes, so it is hidden again. Not while a sidebar is open, since the
 * bar holds the sidebar's own buttons there.
 */
export class BottomBar {
  private observer: MutationObserver | null = null;

  constructor(private readonly app: App) {}

  /** Hide the bar, or show it again. Does nothing where there is no such bar. */
  setHidden(hidden: boolean): void {
    if (hidden === !!this.observer) return;
    const bar = (this.app as unknown as { mobileNavbar?: Partial<ObsidianBottomBar> | null }).mobileNavbar;
    if (!bar?.containerEl || !bar.hide || !bar.show) return;
    const { doc } = bar.containerEl;
    if (!hidden) {
      this.observer?.disconnect();
      this.observer = null;
      doc.body.classList.remove(BAR_HIDDEN);
      bar.show();
      return;
    }
    const settle = (): void => {
      const sidebar = !!doc.querySelector(SIDEBAR_OPEN);
      doc.body.classList.toggle(BAR_HIDDEN, !sidebar);
      const shown = !!bar.containerEl?.isConnected;
      if (shown !== sidebar) {
        // Only on a change, since each one comes back here.
        if (sidebar) bar.show?.();
        else {
          // Focus mode in another tab may have hidden it this way, and can't undo that once it is out of the page.
          bar.containerEl?.style.removeProperty('display');
          bar.hide?.();
        }
      }
    };
    this.observer = new MutationObserver(settle);
    // It is out of the page already while the keyboard is open.
    const around = bar.containerEl.parentElement ?? doc.querySelector('.app-container');
    if (around) this.observer.observe(around, { childList: true });
    const workspace = doc.querySelector('.workspace');
    if (workspace) this.observer.observe(workspace, { attributes: true, attributeFilter: ['class'] });
    settle();
  }
}

/** On `body` while the bar is hidden, so the player can use its room. */
const BAR_HIDDEN = 'orbis-bottom-bar-hidden';
