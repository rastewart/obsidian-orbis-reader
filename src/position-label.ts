// A mark's or a device's position as the reader shows it: `p. 12`, `loc. 51`, or `p. 12 · loc. 51`, as
// **Page numbers or locations** says. See docs/design/page-numbers.md.
//
// **Page numbers** shows the page, and the location where there is no page (a book without page numbers, or a mark
// before the first page). **Locations** shows only the location. **Both** shows both, page first, in the order of the
// setting's name. The words are the Annotations tab's (`annotations_tab.page_n`, `annotations_tab.loc_n`), so every
// place that shows a position says it the same way.

import { deviceSetting } from './device-settings';
import { t } from './i18n';
import type { PageDisplay } from './settings';

export function positionLabel(
  loc: number | null | undefined,
  page: string | null | undefined,
  display: PageDisplay = deviceSetting('pageNumbersOrLocations')
): string {
  const p = page ? t('annotations_tab.page_n', { n: page }) : '';
  const l = loc != null ? t('annotations_tab.loc_n', { n: loc }) : '';
  if (display === 'locations') return l;
  if (display === 'both') return [p, l].filter(Boolean).join(' · ');
  return p || l;
}
