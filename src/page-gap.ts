// The space at the sides of a page, from the Text margins setting.

/**
 * The least space between one page and the next, in pixels.
 *
 * Pages are laid out side by side. Letters and punctuation reach a little past the end of a line, and more so with Bold
 * text's outline: up to 1.5px was measured. Column widths are rounded too, which moves the text by up to 3px some
 * hundreds of pages into one chapter. Half of this gap is on each side of a page's edge, so what spills over is hidden.
 */
const LEAST_PAGE_GAP = 6;

/**
 * Give foliate the Text margins, as a share of the page's width, or enough to keep neighboring pages apart if that is
 * more. A scrolled book has no neighboring page, so there the setting is used as it is.
 *
 * Called when the setting changes and on each page turn, which follows a resize too. Setting the attribute lays the book
 * out again even with the same value, so it is set only when it differs. The least share is in steps of a quarter, so
 * that dragging a sidebar doesn't lay the book out again for every pixel. Behind another tab the page has no width, and
 * what is there stays: showing it again lays it out, which leads back here.
 */
export function setPageGap(
  renderer: (Element & { size?: number }) | null | undefined,
  margins: number,
  flow: string
): void {
  const width = renderer?.size ?? 0;
  if (!renderer || (width <= 0 && renderer.hasAttribute('gap'))) return;
  const least = flow === 'scrolled' || width <= 0 ? 0 : Math.ceil((LEAST_PAGE_GAP / width) * 400) / 4;
  const gap = `${Math.max(margins, least)}%`;
  if (renderer.getAttribute('gap') !== gap) renderer.setAttribute('gap', gap);
}
