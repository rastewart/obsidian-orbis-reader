// The toolbar on a narrow screen: the buttons that do not fit beside the progress indicator move to the ⋯ menu, and so
// do the buttons hidden in settings.
//
// See docs/design/toolbar-and-panels.md ("Buttons that do not fit"). The toolbar is a three-column grid with the
// progress indicator centered, so the room for buttons is the same on both sides: half of what the indicator leaves.
//
// **The indicator's room is its widest label, not its current one** (`widestLocLabels`): the longest label any stop in
// the cycle can show in this book. Measured against the current label, a button would come and go as the numbers grew
// (`loc. 99`, `loc. 100`) and as the reader tapped through the modes. So the toolbar changes only when the window, the
// book or the settings do.
//
// **Equal on both sides, nearest the indicator first.** Each side keeps the same number of buttons, counted from its
// outer edge, so the ones beside the indicator go first: that is the room the indicator grows into. The order is fixed;
// a reader who wants a button kept hides another in settings, and the hidden one stays in the ⋯ menu.
//
// **Everything not on the toolbar is in the ⋯ menu**, moved for room or hidden in settings, in toolbar order. Each item
// clicks its button, so the menu does exactly what the button does.

import type { Menu } from 'obsidian';
import { type DeviceSettings, deviceSetting } from '../device-settings';
import { ANNOTATIONS_ICON_ID } from '../system-glyphs';

/** One toolbar button: its device setting, and its icon in the ⋯ menu (shown on mobile). */
interface Slot {
  setting: keyof DeviceSettings;
  icon: string;
  /** A toggle shows its state with a check in the menu, as `is-active` shows it on the toolbar. */
  toggle?: boolean;
}

/** The left group, from the outer edge in, then the right group, from the indicator out, as the toolbar builds them. */
const LEFT: Slot[] = [
  { setting: 'showTocButton', icon: 'list' },
  { setting: 'showSearchButton', icon: 'search' },
  { setting: 'showBookmarkButton', icon: 'bookmark' },
  { setting: 'showTtsButton', icon: 'volume-2' },
];
const RIGHT: Slot[] = [
  { setting: 'showNoteIconsButton', icon: 'pencil', toggle: true },
  { setting: 'showDisplayStyleButton', icon: 'palette' },
  { setting: 'showAnnotationsButton', icon: ANNOTATIONS_ICON_ID },
  { setting: 'showFocusButton', icon: 'scan' },
];

const OVERFLOWED = 'orbis-toolbar-overflowed';

/**
 * How many buttons each side keeps: as many as fit in half of what the indicator leaves. All of them when there is
 * nothing to measure yet.
 */
export function buttonsPerSide(width: number, reserve: number, button: number): number {
  if (!(button > 0) || !(width > 0)) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor((width - Math.max(0, reserve)) / (2 * button)));
}

/** The toolbar's buttons, as the view holds them: the left group and the right group, in the order they are built. */
export interface ToolbarButtons {
  left(): ReadonlyArray<HTMLElement | null>;
  right(): ReadonlyArray<HTMLElement | null>;
}

/** The progress indicator (`ReadingStats`): its chip, and the widest label it can show in this book. */
export interface IndicatorLabels {
  readonly chipElement: HTMLElement | null;
  widestLabels(): string[];
}

interface Placed {
  slot: Slot;
  el: HTMLElement;
}

export class ToolbarOverflow {
  private observer: ResizeObserver | null = null;
  /** The widest button, kept from the last time one was on the toolbar. */
  private buttonWidth = 0;
  /** The widest labels the last layout kept room for, to lay out again when they change (`refresh`). */
  private labelsKey: string | null = null;
  /** What the last layout measured, for the debug log and the e2e tests. */
  lastLayout: { width: number; reserve: number; button: number; keep: number; labels: string[] } | null = null;

  constructor(
    private readonly toolbar: HTMLElement,
    private readonly indicator: IndicatorLabels,
    private readonly buttons: ToolbarButtons,
    private readonly log: (msg: string) => void = () => {}
  ) {
    const RO = toolbar.ownerDocument.defaultView?.ResizeObserver;
    if (RO) {
      this.observer = new RO(() => this.layout());
      this.observer.observe(toolbar);
    }
  }

  dispose(): void {
    this.observer?.disconnect();
    this.observer = null;
  }

  /** Each button with its slot: left from the outer edge in, right from the indicator out. */
  private placed(): { left: Placed[]; right: Placed[] } {
    const pair = (slots: Slot[], els: ReadonlyArray<HTMLElement | null>) =>
      slots.flatMap((slot, i) => {
        const el = els[i];
        return el ? [{ slot, el }] : [];
      });
    return { left: pair(LEFT, this.buttons.left()), right: pair(RIGHT, this.buttons.right()) };
  }

  /** Move the buttons that do not fit to the ⋯ menu, and back when they do. */
  layout(): void {
    if (!this.toolbar.isConnected) return;
    const { left, right } = this.placed();
    const shown = (p: Placed) => deviceSetting(p.slot.setting) === true;
    for (const p of [...left, ...right]) p.el.removeClass(OVERFLOWED);
    for (const p of [...left, ...right].filter(shown)) {
      const style = getComputedStyle(p.el);
      const width =
        p.el.getBoundingClientRect().width + Number.parseFloat(style.marginLeft) + Number.parseFloat(style.marginRight);
      if (width > 0) this.buttonWidth = Math.max(this.buttonWidth, width);
    }
    const bar = getComputedStyle(this.toolbar);
    const width = this.toolbar.clientWidth - Number.parseFloat(bar.paddingLeft) - Number.parseFloat(bar.paddingRight);
    const labels = this.indicator.widestLabels();
    this.labelsKey = labels.join('\n');
    const reserve = this.reserve(labels);
    const keep = buttonsPerSide(width, reserve, this.buttonWidth);
    const outerFirst = [left.filter(shown), right.filter(shown).reverse()];
    for (const side of outerFirst) for (const p of side.slice(keep)) p.el.addClass(OVERFLOWED);
    this.lastLayout = { width, reserve, button: this.buttonWidth, keep, labels };
    this.log(
      `toolbar: ${Math.round(width)}px, label room ${Math.round(reserve)}px for "${labels.join('" "')}", ` +
        `button ${Math.round(this.buttonWidth)}px → ${keep === Number.POSITIVE_INFINITY ? 'all' : keep} a side`
    );
  }

  /**
   * Lay out again if the widest labels have changed — the book's locations counted, its page numbers found — and not
   * otherwise. Cheap enough for every page turn: it compares a few short strings, and measures nothing unless they
   * differ.
   */
  refresh(): void {
    if (this.indicator.widestLabels().join('\n') !== this.labelsKey) this.layout();
  }

  /** The indicator's widest label, as the chip draws it, padding included; nothing when the indicator is hidden. */
  private reserve(labels: readonly string[]): number {
    const chip = this.indicator.chipElement;
    if (!chip || !deviceSetting('showProgressIndicator')) return 0;
    const probe = this.toolbar.createSpan({ cls: `${chip.className} orbis-toolbar-probe` });
    probe.removeClass('orbis-location-hidden');
    let widest = 0;
    for (const label of labels) {
      probe.textContent = label;
      widest = Math.max(widest, probe.getBoundingClientRect().width);
    }
    probe.remove();
    return widest;
  }

  /** The buttons not on the toolbar — moved for room, or hidden in settings — in toolbar order. */
  notOnToolbar(): Array<{ title: string; icon: string; checked?: boolean; el: HTMLElement }> {
    const { left, right } = this.placed();
    return [...left, ...right]
      .filter((p) => deviceSetting(p.slot.setting) !== true || p.el.hasClass(OVERFLOWED))
      .map((p) => ({
        title: p.el.getAttribute('aria-label') ?? '',
        icon: p.slot.icon,
        checked: p.slot.toggle ? p.el.hasClass('is-active') : undefined,
        el: p.el,
      }));
  }

  /** The ⋯ menu's group for them, first in the menu: they are what the reader was doing a moment ago. */
  addMenuItems(menu: Menu): void {
    const items = this.notOnToolbar();
    if (!items.length) return;
    menu.addSeparator();
    for (const item of items) {
      menu.addItem((m) => {
        m.setTitle(item.title)
          .setIcon(item.icon)
          .onClick(() => item.el.click());
        if (item.checked !== undefined) m.setChecked(item.checked);
      });
    }
  }
}
