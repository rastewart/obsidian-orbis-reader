// Obsidian's native interface on phones, from 1.16: the header and navigation buttons are the system's own, drawn over
// the page, so nothing on the page can cover them and hiding `.mobile-navbar` doesn't hide them. Everything here does
// nothing where there is no native interface: an older Obsidian, a computer, a tablet, or the setting turned off.
//
// None of it is public API (app.js 1.16.2). If a name drifts, the buttons show over a dialog or the book again.
// See docs/design/dialog-system.md, Obsidian's native interface.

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
