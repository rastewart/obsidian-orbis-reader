// The buttons on the reader's toolbar and their order, on this device.
//
// The Toolbar page in settings shows the same list, and the ⋯ menu lists what isn't on the toolbar in the same order.
// Which side each is on, and which ones fit, is worked out from the order (`toolbar-layout.ts`). See
// docs/design/toolbar-and-panels.md ("The buttons and their order").

import { type DeviceSettings, deviceSetting } from '../device-settings';
import { ANNOTATIONS_ICON_ID } from '../system-glyphs';

export type ToolbarItemId =
  | 'navigator'
  | 'search'
  | 'bookmark'
  | 'listen'
  | 'auto-scroll'
  | 'reading-ruler'
  | 'go-to'
  | 'note-icons'
  | 'scrolled-mode'
  | 'display-style'
  | 'marks'
  | 'focus';

export interface ToolbarItem {
  id: ToolbarItemId;
  /** The device setting that shows it. */
  setting: Extract<keyof DeviceSettings, `show${string}Button`>;
  /** Its icon in the ⋯ menu (shown on mobile). */
  icon: string;
  /** A toggle shows its state with a check in the menu, as `is-active` shows it on the toolbar. */
  toggle?: boolean;
}

/** Every button, in the order they have until the reader changes it. */
export const TOOLBAR_ITEMS: readonly ToolbarItem[] = [
  { id: 'navigator', setting: 'showTocButton', icon: 'list' },
  { id: 'search', setting: 'showSearchButton', icon: 'search' },
  { id: 'bookmark', setting: 'showBookmarkButton', icon: 'bookmark' },
  { id: 'listen', setting: 'showTtsButton', icon: 'volume-2' },
  { id: 'auto-scroll', setting: 'showAutoScrollButton', icon: 'chevrons-down', toggle: true },
  { id: 'reading-ruler', setting: 'showReadingRulerButton', icon: 'gallery-vertical', toggle: true },
  { id: 'go-to', setting: 'showGoToButton', icon: 'map-pin' },
  { id: 'note-icons', setting: 'showNoteIconsButton', icon: 'pencil', toggle: true },
  { id: 'scrolled-mode', setting: 'showScrolledModeButton', icon: 'scroll-text', toggle: true },
  { id: 'display-style', setting: 'showDisplayStyleButton', icon: 'palette' },
  { id: 'marks', setting: 'showAnnotationsButton', icon: ANNOTATIONS_ICON_ID },
  { id: 'focus', setting: 'showFocusButton', icon: 'scan' },
];

/**
 * The saved order with every item in it once. An item the saved order doesn't know, from a later version of Orbis, goes
 * after the one it follows by default. One this version doesn't know is left out.
 */
export function toolbarOrder(saved: unknown): ToolbarItem[] {
  const ids = new Set<unknown>(Array.isArray(saved) ? saved : []);
  const order = [...ids].flatMap((id) => TOOLBAR_ITEMS.find((item) => item.id === id) ?? []);
  if (!order.length) return [...TOOLBAR_ITEMS];
  TOOLBAR_ITEMS.forEach((item, i) => {
    if (!order.includes(item)) order.splice(i ? order.indexOf(TOOLBAR_ITEMS[i - 1]) + 1 : 0, 0, item);
  });
  return order;
}

/** Whether the button is on the toolbar, as far as settings go: there may be no room for it. */
export const isOn = (item: ToolbarItem): boolean => deviceSetting(item.setting) === true;

/**
 * Whether a button that is off is in the ⋯ menu, as it is until the reader takes it out. One that is on and doesn't fit
 * is always there: it was asked for.
 */
export const isInMenuWhenOff = (item: ToolbarItem): boolean => !deviceSetting('toolbarNotInMenu').includes(item.id);

/** The order after the item at `from` moves to `to`, as the ids that are saved. */
export function movedOrder(order: readonly ToolbarItem[], from: number, to: number): ToolbarItemId[] {
  const ids = order.map((item) => item.id);
  ids.splice(to, 0, ...ids.splice(from, 1));
  return ids;
}
