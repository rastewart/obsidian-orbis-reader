// The Toolbar page: everything on the reader's toolbar in one list, each with a switch, in the order it has there.
//
// On a page of our own, as every reorderable list in settings is (see `settings-list.ts`). The list and its order are
// this device's: a phone and a desktop have room for different toolbars. See docs/design/toolbar-and-panels.md.

import { deviceSetting, setDeviceSetting } from './device-settings';
import { t } from './i18n';
import type { TranslationKey } from './i18n/en';
import { toolbarRoom } from './reader/ToolbarOverflow';
import {
  AUTO_SCROLL_GLYPH,
  BOOKMARK_GLYPH,
  DISPLAY_STYLE_GLYPH,
  FOCUS_GLYPH,
  GO_TO_GLYPH,
  NOTE_ICONS_GLYPH,
  PROGRESS_GLYPH,
  SEARCH_GLYPH,
  TOC_GLYPH,
} from './reader/toolbar-icons';
import { movedOrder, TOOLBAR_ITEMS, type ToolbarItemId, toolbarOrder } from './reader/toolbar-items';
import { renderReorderList } from './settings-list';
import { annotationsSvg, HEADPHONES_SVG } from './system-glyphs';
import { setSvgIcon } from './ui-utils';

/** Each row's name and the glyph its button has. No descriptions, so a row is one line on a phone: the guide has them. */
const ROWS: Record<ToolbarItemId, { name: TranslationKey; svg: string }> = {
  navigator: { name: 'toolbar.navigator', svg: TOC_GLYPH },
  search: { name: 'toolbar.search_in_book', svg: SEARCH_GLYPH },
  bookmark: { name: 'toolbar_page.bookmark', svg: BOOKMARK_GLYPH },
  listen: { name: 'toolbar.read_aloud', svg: HEADPHONES_SVG },
  'auto-scroll': { name: 'toolbar.auto_scroll', svg: AUTO_SCROLL_GLYPH },
  'go-to': { name: 'go_to.go_to_location', svg: GO_TO_GLYPH },
  progress: { name: 'toolbar_page.progress_heading', svg: PROGRESS_GLYPH },
  'note-icons': { name: 'toolbar_page.note_icons', svg: NOTE_ICONS_GLYPH },
  'display-style': { name: 'toolbar.display_style', svg: DISPLAY_STYLE_GLYPH },
  marks: { name: 'toolbar.annotation_presets', svg: annotationsSvg() },
  focus: { name: 'toolbar.focus_mode', svg: FOCUS_GLYPH },
};

/**
 * How the list works, and how many buttons fit when the screen is too narrow for all of them. Without the number when
 * they all fit, or before a book has been open.
 */
function noteText(): string {
  const lines = [t('toolbar_page.sides'), t('toolbar_page.hidden_in_menu')];
  const room = toolbarRoom();
  if (room !== null && room < TOOLBAR_ITEMS.length - 1)
    lines.push(room === 1 ? t('toolbar_page.room_one') : t('toolbar_page.room', { count: room }));
  return lines.join(' ');
}

/** `refreshViews` tells open books, whose toolbars follow at once. */
export function buildToolbarPage(el: HTMLElement, refreshViews: () => void): void {
  const list = renderReorderList(el, {
    desc: noteText(),
    rows: toolbarOrder(deviceSetting('toolbarOrder')).map(({ id, setting: key }) => {
      const { name, svg } = ROWS[id];
      return {
        key: id,
        name: t(name),
        decorate: (setting) => {
          setting.nameEl.addClass('orbis-label-row');
          const glyph = setting.nameEl.createSpan({ cls: 'orbis-icon-opacity' });
          setSvgIcon(glyph, svg);
          setting.nameEl.prepend(glyph);
        },
        toggle: {
          value: deviceSetting(key),
          onChange: (on) => {
            setDeviceSetting(key, on);
            refreshViews();
            if (note) note.textContent = noteText(); // hiding the indicator leaves room for more
          },
        },
      };
    }),
    move: (from, to) => {
      setDeviceSetting('toolbarOrder', movedOrder(toolbarOrder(deviceSetting('toolbarOrder')), from, to));
      refreshViews();
    },
  });
  list.addClass('orbis-toolbar-list');
  const note = list.listEl.querySelector('.orbis-reorder-note');
}
