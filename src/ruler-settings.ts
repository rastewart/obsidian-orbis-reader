// The reading ruler's group on the Reading behavior page. No switch: the ruler is turned on in the book, from the More
// options menu, a command or its toolbar button.

import { t } from './i18n';
import type { TranslationKey } from './i18n/en';
import { RULER_LINES, type RulerDimming, type RulerHandle, type RulerLines } from './reader/ruler-place';
import { leadRow } from './settings-rows';

/** What the dropdowns call each value, and the commands that cycle through them. */
export const rulerLinesLabel = (n: RulerLines): string =>
  n === 1 ? t('ruler_settings.one_line') : t('ruler_settings.n_lines', { n: String(n) });
export const RULER_DIMMING_LABELS: Record<RulerDimming, TranslationKey> = {
  light: 'ruler_settings.light',
  medium: 'ruler_settings.medium',
  strong: 'ruler_settings.strong',
};
export const RULER_HANDLE_LABELS: Record<RulerHandle, TranslationKey> = {
  off: 'ruler_settings.handle_off',
  left: 'ruler_settings.handle_left',
  right: 'ruler_settings.handle_right',
};

const options = (labels: Record<string, TranslationKey>): Record<string, string> =>
  Object.fromEntries(Object.entries(labels).map(([value, key]) => [value, t(key)]));

export const rulerGroup = () => ({
  type: 'group' as const,
  heading: t('toolbar.reading_ruler'),
  items: [
    leadRow(t('ruler_settings.lead')),
    {
      name: t('ruler_settings.height'),
      aliases: [t('toolbar.reading_ruler')],
      control: {
        type: 'dropdown' as const,
        key: 'readingRulerLines',
        options: Object.fromEntries(RULER_LINES.map((n) => [String(n), rulerLinesLabel(n)])),
      },
    },
    {
      name: t('ruler_settings.dimming'),
      aliases: [t('toolbar.reading_ruler')],
      control: {
        type: 'dropdown' as const,
        key: 'readingRulerDimming',
        options: options(RULER_DIMMING_LABELS),
      },
    },
    {
      name: t('ruler_settings.handle'),
      desc: t('ruler_settings.handle_desc'),
      aliases: [t('toolbar.reading_ruler')],
      control: {
        type: 'dropdown' as const,
        key: 'readingRulerHandle',
        options: options(RULER_HANDLE_LABELS),
      },
    },
  ],
});
