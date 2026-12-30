// The Toolbar page: a preview of the reader's toolbar, its buttons in a list with a switch and an order, and which of
// the ones that are off are in the ⋯ menu.
//
// On a page of our own, as every reorderable list in settings is (see `settings-list.ts`). All of it is this device's: a
// phone and a desktop have room for different toolbars. See docs/design/toolbar-and-panels.md.

import { type App, Platform, Setting } from 'obsidian';
import { deviceSetting, setDeviceSetting } from './device-settings';
import { t } from './i18n';
import type { TranslationKey } from './i18n/en';
import { progressPlace } from './progress-place';
import { widestLocLabels } from './reader/stats-math';
import { lastToolbarMeasure, measureButton, measureInside, measureLabels } from './reader/ToolbarOverflow';
import {
  AUTO_SCROLL_GLYPH,
  BOOKMARK_GLYPH,
  DISPLAY_STYLE_GLYPH,
  FOCUS_GLYPH,
  GO_TO_GLYPH,
  LISTEN_GLYPH,
  NOTE_ICONS_GLYPH,
  READING_RULER_GLYPH,
  SCROLLED_MODE_GLYPH,
  SEARCH_GLYPH,
  TOC_GLYPH,
} from './reader/toolbar-icons';
import {
  isInMenuWhenOff,
  isOn,
  movedOrder,
  type ToolbarItem,
  type ToolbarItemId,
  toolbarOrder,
} from './reader/toolbar-items';
import { fitToolbar, rowAfterMiddle, type ToolbarMeasure, toolbarSides, withoutRoom } from './reader/toolbar-layout';
import { HISTORY_PROGRESS_MODES, PROGRESS_MODE_DISPLAY_ORDER } from './settings';
import { type ReorderRow, renderReorderList } from './settings-list';
import { openSettingsPage } from './settings-nav';
import { PAGE_I18N_KEYS } from './settings-rows';
import { annotationsSvg } from './system-glyphs';
import { setSvgIcon } from './ui-utils';

interface ToolbarPageHost {
  app: App;
  pluginId: string;
  /** Whether reading history is on, which adds Today to what the indicator shows. */
  historyOn: boolean;
  /** Tells open books, whose toolbars follow at once. */
  refreshViews(): void;
}

/** Each button's name and glyph. No descriptions, so a row is one line on a phone: the guide has them. */
const ROWS: Record<ToolbarItemId, { name: TranslationKey; svg: string }> = {
  navigator: { name: 'toolbar.navigator', svg: TOC_GLYPH },
  search: { name: 'toolbar.search_in_book', svg: SEARCH_GLYPH },
  bookmark: { name: 'toolbar_page.bookmark', svg: BOOKMARK_GLYPH },
  listen: { name: 'toolbar.read_aloud', svg: LISTEN_GLYPH },
  'auto-scroll': { name: 'toolbar.auto_scroll', svg: AUTO_SCROLL_GLYPH },
  'reading-ruler': { name: 'toolbar.reading_ruler', svg: READING_RULER_GLYPH },
  'go-to': { name: 'go_to.go_to_location', svg: GO_TO_GLYPH },
  'note-icons': { name: 'toolbar_page.note_icons', svg: NOTE_ICONS_GLYPH },
  'scrolled-mode': { name: 'display_menu.scrolled_mode', svg: SCROLLED_MODE_GLYPH },
  'display-style': { name: 'toolbar.display_style', svg: DISPLAY_STYLE_GLYPH },
  marks: { name: 'toolbar.annotation_presets', svg: annotationsSvg() },
  focus: { name: 'toolbar.focus_mode', svg: FOCUS_GLYPH },
};

const order = (): ToolbarItem[] => toolbarOrder(deviceSetting('toolbarOrder'));

/**
 * What a phone's toolbar would measure, before a book has been open in this run of Obsidian: it is as wide as the
 * screen, so a button and the indicator's widest label are drawn out of sight and measured. Elsewhere the toolbar is as
 * wide as its pane, which only a book can tell.
 */
function phoneMeasure(el: HTMLElement, historyOn: boolean): ToolbarMeasure | null {
  const screen = el.ownerDocument.defaultView?.innerWidth;
  if (!Platform.isPhone || !screen) return null;
  const bar = el.createDiv({ cls: 'orbis-toolbar orbis-toolbar-probe' });
  const button = bar.createEl('button', { cls: 'orbis-toc-btn' });
  setSvgIcon(button, TOC_GLYPH);
  const all = historyOn ? [...PROGRESS_MODE_DISPLAY_ORDER, ...HISTORY_PROGRESS_MODES] : PROGRESS_MODE_DISPLAY_ORDER;
  const modes = all.filter((id) => deviceSetting('progressModes').find((mode) => mode.id === id)?.visible !== false);
  const labels = widestLocLabels(modes, {
    locTotal: null,
    pageTotal: null,
    longestPageLabel: null,
    pageDisplay: deviceSetting('pageNumbersOrLocations'),
    todayPeriod: null,
  });
  const measure = {
    width: measureInside(bar, screen),
    ...measureLabels(bar, 'orbis-location orbis-loc-label', labels),
    button: measureButton(button),
  };
  bar.remove();
  return measure;
}

/**
 * Have the preview stop under what Obsidian keeps at the top of the page: the page's title bar, or on a phone the
 * header over the page. Measured, because the space for that header is the page's own padding in Obsidian 1.15, where a
 * sticky element stops, and isn't in 1.16. The one that isn't shown has no height.
 */
function stopUnderHeader(el: HTMLElement, box: HTMLElement): void {
  const page = box.closest('.vertical-tab-content');
  if (!page) return;
  const top = page.getBoundingClientRect().top;
  const headers = [page.querySelector('.setting-page-titlebar'), box.closest('.modal')?.querySelector('.modal-header')];
  const over = Math.max(
    0,
    ...headers.map((el) => el?.getBoundingClientRect()).map((r) => (r?.height ? r.bottom - top : 0))
  );
  const padding = Number.parseFloat(getComputedStyle(page).paddingTop);
  el.setCssProps({
    '--orbis-preview-top': `${Math.max(0, over - padding)}px`,
    '--orbis-preview-above': `${Math.max(over, padding)}px`,
  });
}

/** The narrowest a button is in the preview, where its glyph still has space around it. */
const PREVIEW_BUTTON = 28;

/**
 * Give the preview the toolbar's own width and spacing, or smaller in proportion where the page is narrower. With closer
 * buttons, it showed room for one that didn't fit.
 */
function drawToScale(bar: HTMLElement, measure: ToolbarMeasure): void {
  const edges = bar.offsetWidth - measureInside(bar, bar.clientWidth);
  bar.setCssProps({ '--orbis-preview-width': `${measure.width + edges}px` });
  const scale = Math.min(1, measureInside(bar, bar.clientWidth) / measure.width);
  bar.setCssProps({ '--orbis-preview-button': `${Math.max(PREVIEW_BUTTON, measure.button * scale)}px` });
}

/**
 * The toolbar as it will be on this device, and what the ⋯ menu has instead: the answer to "where did my button go",
 * on a phone especially, where settings covers the book. It stays at the top while the list scrolls under it.
 *
 * Laid out by the toolbar's own rules (`toolbar-layout.ts`) for the width of the last one shown. A picture, not a
 * control: each glyph is named, and nothing in it can be selected.
 *
 * `painted` is called each time with the buttons that have no room, so that the rows of the list say the same.
 */
function buildPreview(
  el: HTMLElement,
  historyOn: boolean,
  painted: (noRoom: readonly ToolbarItem[]) => void
): () => void {
  const box = el.createDiv({ cls: 'orbis-toolbar-preview' });
  const bar = box.createDiv({ cls: 'orbis-toolbar-preview-bar' });
  const menu = box.createDiv({ cls: 'orbis-toolbar-preview-menu' });
  const draw = (into: HTMLElement, items: readonly ToolbarItem[]): void => {
    for (const { id } of items) {
      const glyph = into.createSpan({ cls: 'orbis-toolbar-preview-glyph' });
      glyph.dataset.orbisButton = id;
      glyph.setAttribute('role', 'img');
      glyph.setAttribute('aria-label', t(ROWS[id].name));
      setSvgIcon(glyph, ROWS[id].svg);
    }
  };
  const paint = (): void => {
    const place = progressPlace('toolbar');
    const on = order().filter(isOn);
    const measure = lastToolbarMeasure() ?? phoneMeasure(box, historyOn);
    if (measure) drawToScale(bar, measure);
    const noRoom = withoutRoom(on, measure ? fitToolbar(measure, place).room : Number.POSITIVE_INFINITY);
    const { left, right } = toolbarSides(on, place);
    const stays = (item: ToolbarItem) => !noRoom.includes(item);

    bar.empty();
    bar.dataset.orbisProgress = place;
    const indicator = () => bar.createSpan({ cls: 'orbis-toolbar-preview-progress', text: t('toolbar_page.sample') });
    if (place === 'left') indicator();
    draw(bar.createSpan({ cls: 'orbis-toolbar-preview-side' }), left.filter(stays));
    if (place === 'center') indicator();
    draw(bar.createSpan({ cls: 'orbis-toolbar-preview-side' }), right.filter(stays));
    if (place === 'right') indicator();

    menu.empty();
    menu.createSpan({ text: t('toolbar_page.menu_has') });
    const inMenu = order().filter((item) => (isOn(item) ? noRoom.includes(item) : isInMenuWhenOff(item)));
    if (inMenu.length) draw(menu, inMenu);
    else menu.createSpan({ text: t('toolbar_page.menu_has_none') });
    painted(noRoom);
  };
  // Again once the page is on screen, since nothing can be measured before, and when a phone is turned. By its width
  // only: painting can change its height.
  let width = 0;
  const RO = el.ownerDocument.defaultView?.ResizeObserver;
  if (RO)
    new RO(() => {
      if (box.offsetWidth === width) return;
      width = box.offsetWidth;
      if (!width) return;
      stopUnderHeader(el, box);
      paint();
    }).observe(box);
  return paint;
}

/** The indicator is in the preview and isn't in the list, so this says where its setting is and leads there. */
function buildProgressLink(el: HTMLElement, host: ToolbarPageHost): void {
  const page = t(PAGE_I18N_KEYS.Reading);
  const [before, after] = t('toolbar_page.progress_elsewhere', { page: '\n' }).split('\n');
  const { descEl, settingEl } = new Setting(el);
  settingEl.addClass('orbis-toolbar-progress-link');
  descEl.appendText(before);
  const link = descEl.createEl('a', { text: page, href: '#' });
  link.addEventListener('click', (e) => {
    e.preventDefault();
    openSettingsPage(host.app, host.pluginId, [page]);
  });
  descEl.appendText(after ?? '');
}

/** A row of either list: the button's glyph and name, and its switch. `drawn` is called with the row. */
function buttonRow(
  item: ToolbarItem,
  key: string,
  value: boolean,
  onChange: (on: boolean) => void,
  drawn?: (row: Setting) => void
): ReorderRow {
  const { name, svg } = ROWS[item.id];
  return {
    key,
    name: t(name),
    decorate: (row) => {
      const { nameEl } = row;
      nameEl.addClass('orbis-label-row');
      const glyph = nameEl.createSpan({ cls: 'orbis-icon-opacity' });
      setSvgIcon(glyph, svg);
      nameEl.prepend(glyph);
      drawn?.(row);
    },
    toggle: { value, onChange },
  };
}

export function buildToolbarPage(el: HTMLElement, host: ToolbarPageHost): void {
  el.addClass('orbis-toolbar-page');
  el.createDiv({ cls: 'orbis-toolbar-cover' });
  el.createDiv({ cls: 'orbis-toolbar-intro', text: t('toolbar_page.intro') });
  el.createDiv({ cls: 'orbis-toolbar-preview-heading', text: t('toolbar_page.preview') });
  const rows = new Map<ToolbarItemId, Setting>();
  const line = el.createDiv({ cls: 'orbis-toolbar-middle', text: t('toolbar_page.middle') });
  /**
   * What the preview shows, on the rows: which buttons don't fit, by name, and a line at the middle, where they go from.
   * The line isn't a row, so it has nothing to move it by, and the list doesn't count it.
   */
  const paintPreview = buildPreview(el, host.historyOn, (noRoom) => {
    for (const [id, row] of rows) row.setDesc(noRoom.some((item) => item.id === id) ? t('toolbar_page.no_room') : '');
    const items = order();
    const after = rowAfterMiddle(items.map(isOn));
    if (after === null) line.remove();
    else rows.get(items[after].id)?.settingEl.before(line);
  });
  const changed = (): void => {
    host.refreshViews(); // before the preview: a book open beside settings measures its toolbar again
    paintPreview();
  };

  const list = renderReorderList(el, {
    desc: t('toolbar_page.middle_first'),
    rows: order().map((item) =>
      buttonRow(
        item,
        item.id,
        isOn(item),
        (on) => {
          setDeviceSetting(item.setting, on);
          changed();
          buildMenuList();
        },
        (row) => rows.set(item.id, row)
      )
    ),
    move: (from, to) => {
      setDeviceSetting('toolbarOrder', movedOrder(order(), from, to));
      changed();
      buildMenuList();
    },
  });
  list.addClass('orbis-toolbar-list');
  buildProgressLink(el, host);

  /**
   * The buttons that are off, each with a switch that takes it out of the ⋯ menu too. A second list, not a third choice
   * on each row above: that wouldn't fit beside a name on a phone. Drawn again when the list above changes.
   */
  const menuHost = el.createDiv({ cls: 'orbis-toolbar-menu-list' });
  const buildMenuList = (): void => {
    menuHost.empty();
    const off = order().filter((item) => !isOn(item));
    if (!off.length) return;
    renderReorderList(menuHost, {
      heading: t('toolbar_page.menu_heading'),
      desc: t('toolbar_page.menu_desc'),
      rows: off.map((item) =>
        buttonRow(item, `menu-${item.id}`, isInMenuWhenOff(item), (on) => {
          const others = deviceSetting('toolbarNotInMenu').filter((id) => id !== item.id);
          setDeviceSetting('toolbarNotInMenu', on ? others : [...others, item.id]);
          changed();
        })
      ),
    }).addClass('orbis-toolbar-list');
  };
  buildMenuList();
  paintPreview();
}
