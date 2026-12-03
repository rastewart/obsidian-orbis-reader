import type { PanelTabId } from './panel-utils';

/**
 * The content panel's six tab glyphs, in one place.
 *
 * `ReaderPanels` is their only user. A settings page with a switch to hide each tab once drew these glyphs beside
 * the switches, which is why they left `ReaderPanels`. The switches were removed (see "All five tabs, always" in
 * `ReaderPanels`), and the glyphs stay here because the markup would only lengthen that file.
 */
export const PANEL_TAB_SVGS: Record<PanelTabId, string> = {
  // Bulleted list (dots + lines) — a table-of-contents glyph, distinct from the toolbar's plain hamburger that
  // opens the panel.
  contents:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="4" cy="6" r="1.6"/><circle cx="4" cy="12" r="1.6"/><circle cx="4" cy="18" r="1.6"/><rect x="8" y="4.75" width="13" height="2.5" rx="1.25"/><rect x="8" y="10.75" width="13" height="2.5" rx="1.25"/><rect x="8" y="16.75" width="13" height="2.5" rx="1.25"/></svg>',
  search:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="22" y2="22"/></svg>',
  // Star — a saved collection (bookmarks + highlights + notes), not just bookmarks; also avoids clashing with the
  // bookmark glyph used for "bookmark this location" in the toolbar.
  saved:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.5l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.9l-5.8 3.05 1.11-6.46-4.7-4.58 6.49-.94z"/></svg>',
  backlinks:
    '<svg width="24" height="16" viewBox="0 0 36 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/><path d="M34 12H28"/><polyline points="31 8 27 12 31 16"/></svg>',
  stats:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="14" width="4" height="8" rx="1"/><rect x="16" y="4" width="4" height="18" rx="1"/><rect x="9" y="9" width="4" height="13" rx="1"/></svg>',
  // Two index cards, the one behind turned: the recall list's glyph (`recall-glyph.ts`, which says why that shape), at
  // the strip's size.
  recall:
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M7.05 5.29Q7.30 3.51 9.09 3.76L20.38 5.34Q22.16 5.59 21.91 7.38L20.95 14.21Q20.70 15.99 19.00 15.75L19.00 11.80A3.3 3.3 0 0 0 15.70 8.50L6.60 8.50Z"/><rect x="2.5" y="10" width="15" height="10.5" rx="1.8"/></svg>',
};
