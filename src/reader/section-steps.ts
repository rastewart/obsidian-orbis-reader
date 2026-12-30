// From one section to the one before or after it, in the reading order. foliate's page turns skip the sections outside
// that order (`linear="no"`), such as a file of notes, so these do too.

import type { FoliateViewEl, RawSection } from './foliate-view';

const inOrder = (section: RawSection): boolean => section.linear !== 'no';

export function sectionAfter(sections: readonly RawSection[], index: number): number | null {
  const at = sections.findIndex((section, i) => i > index && inOrder(section));
  return at < 0 ? null : at;
}

export function sectionBefore(sections: readonly RawSection[], index: number): number | null {
  for (let i = index - 1; i >= 0; i--) if (inOrder(sections[i])) return i;
  return null;
}

/**
 * The end of a section, where someone reading back wants to be: they have just come from there. A place in the history
 * too, as any jump is, since the page arrow leaves from anywhere in a section.
 */
export async function goToEndOf(view: FoliateViewEl, index: number): Promise<void> {
  await view.renderer.goTo?.({ index, anchor: () => 1 });
  const cfi = view.lastLocation?.cfi;
  if (cfi) view.history.pushState(cfi);
}
