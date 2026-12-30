// The reading ruler's group on the Reading behavior page. No switch: the ruler is turned on in the book, from the More
// options menu, a command or its toolbar button.

import { t } from './i18n';
import { RULER_LINES } from './reader/ruler-place';
import { leadRow } from './settings-rows';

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
        options: Object.fromEntries(
          RULER_LINES.map((n) => [
            String(n),
            n === 1 ? t('ruler_settings.one_line') : t('ruler_settings.n_lines', { n: String(n) }),
          ])
        ),
      },
    },
    {
      name: t('ruler_settings.dimming'),
      aliases: [t('toolbar.reading_ruler')],
      control: {
        type: 'dropdown' as const,
        key: 'readingRulerDimming',
        options: {
          light: t('ruler_settings.light'),
          medium: t('ruler_settings.medium'),
          strong: t('ruler_settings.strong'),
        },
      },
    },
    {
      name: t('ruler_settings.handle'),
      desc: t('ruler_settings.handle_desc'),
      aliases: [t('toolbar.reading_ruler')],
      control: {
        type: 'dropdown' as const,
        key: 'readingRulerHandle',
        options: {
          off: t('ruler_settings.handle_off'),
          left: t('ruler_settings.handle_left'),
          right: t('ruler_settings.handle_right'),
        },
      },
    },
  ],
});
