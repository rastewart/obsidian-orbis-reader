/**
 * The recall list's glyph: two index cards, the one behind turned a little, for something kept to be reviewed. Used by
 * the Look-up dialog's button and the entry editor's title. The Navigator's Recall list tab draws the same shape at its
 * own size (`panel-tab-icons.ts`).
 *
 * - **Landscape**, so the cards read as flashcards, not playing cards.
 * - **Turned**, so they do not read as Copy, which is two straight cards.
 * - **Solid**, like the Contents, Annotations and Stats tab icons beside it.
 * - **No mask.** The back card is one shape cut around the front card with a gap. A mask is found by id across the
 *   whole page, and the glyph shows in several places at once, so a copy inside a hidden pane could leave the others
 *   blank.
 */
export const RECALL_GLYPH =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M7.05 5.29Q7.30 3.51 9.09 3.76L20.38 5.34Q22.16 5.59 21.91 7.38L20.95 14.21Q20.70 15.99 19.00 15.75L19.00 11.80A3.3 3.3 0 0 0 15.70 8.50L6.60 8.50Z"/><rect x="2.5" y="10" width="15" height="10.5" rx="1.8"/></svg>';
