// What Obsidian and Orbis put over the book, as auto-scroll sees it.
//
// **The command palette is not a dialog here.** It's how a command is run, so the text waits for it and then goes on,
// or a command would always find auto-scroll paused. Obsidian's other searchable lists look the same and count as one,
// such as **Switch reader theme**. On a phone it slides away, and is still there when its command runs.

const PALETTE = '.prompt';
const dialogs = (doc: Document): Element[] => Array.from(doc.querySelectorAll('.modal-container'));

/** The command palette, or another searchable list. */
export const paletteOver = (doc: Document): boolean => dialogs(doc).some((dialog) => dialog.querySelector(PALETTE));

/** A dialog, a menu or a note. */
export const dialogOver = (doc: Document): boolean =>
  !!doc.querySelector('.orbis-popup-close-btn, .menu') || dialogs(doc).some((dialog) => !dialog.querySelector(PALETTE));
