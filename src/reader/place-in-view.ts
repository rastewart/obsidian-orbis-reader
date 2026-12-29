// The place on screen when no text is in view.
//
// foliate names the place by the text in view, less a margin at the top and bottom. With a phone's keyboard up, as for
// the command palette, the page can be too short to leave any. A picture taller than the screen leaves none either.
// foliate then names the whole section. That was saved as the reader's place, so a book opened after a reload from the
// palette was at the start of the section.

import type { FoliateViewEl } from './foliate-view';
import type { ScrolledRenderer } from './scrolled-end';

/** What foliate's report says about the text in view. */
interface TextInView {
  cfi?: string;
  range?: Range;
  tocItem?: unknown;
  pageItem?: unknown;
}

/** foliate's range for a view without text: nothing, at the start of the section's body. */
function holdsNoText(range: Range | undefined): boolean {
  return !!range?.collapsed && range.startContainer === range.startContainer.ownerDocument?.body;
}

/** At the top of a section the whole section is the right place, as for a cover. */
function atSectionTop(renderer: ScrolledRenderer & { page?: number }): boolean {
  return renderer.scrolled ? (renderer.start ?? 0) <= 2 : (renderer.page ?? 0) <= 1;
}

/**
 * Give a report without text the last place in the same section that had some, or no place when there is none. Called
 * before anything else listens to `view`, so that every listener gets the place this leaves in the report.
 */
export function keepPlaceWithoutText(view: FoliateViewEl, log: (message: string) => void): void {
  let last: { section: number | undefined; text: TextInView } | null = null;
  view.addEventListener('relocate', (e: Event) => {
    const detail = (e as CustomEvent<TextInView & { section?: { current?: number } }>).detail;
    const section = detail.section?.current;
    const { cfi, range, tocItem, pageItem } = detail;
    if (!holdsNoText(range) || atSectionTop(view.renderer)) {
      last = { section, text: { cfi, range, tocItem, pageItem } };
      return;
    }
    const kept = last?.section === section ? last : null;
    Object.assign(detail, kept?.text ?? { cfi: undefined, range: undefined });
    const { size = 0 } = view.renderer as ScrolledRenderer;
    log(`no text in view, ${Math.round(size)}px high: ${kept ? 'kept the last place' : 'no place yet'}`);
  });
}
