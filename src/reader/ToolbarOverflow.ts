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
  { setting: 'showAutoScrollButton', icon: 'chevrons-down', toggle: true },
];
const RIGHT: Slot[] = [
  { setting: 'showNoteIconsButton', icon: 'pencil', toggle: true },
  { setting: 'showDisplayStyleButton', icon: 'palette' },
  { setting: 'showAnnotationsButton', icon: ANNOTATIONS_ICON_ID },
  { setting: 'showFocusButton', icon: 'scan' },
];

const OVERFLOWED = 'orbis-toolbar-overflowed';
/** The chip with its side padding trimmed (`.orbis-location-tight`), and that padding, both sides together. */
const TIGHT = 'orbis-location-tight';
const TIGHT_PADDING = 4;

/**
 * How many buttons each side keeps: as many as fit in half of what the indicator leaves. All of them when there is
 * nothing to measure yet.
 */
export function buttonsPerSide(width: number, reserve: number, button: number): number {
  if (!(button > 0) || !(width > 0)) return Number.POSITIVE_INFINITY;
  return Math.max(0, Math.floor((width - Math.max(0, reserve)) / (2 * button)));
}

/**
 * How many buttons each side keeps, and whether the chip's side padding is trimmed to make room for them. The padding
 * only widens the label's tap area, and the buttons have empty padding of their own beside it, so trimming it is
 * better than moving a button: it is trimmed when that keeps one more on each side, and not otherwise. On a 367px
 * phone, `📖 loc. 531 of 531` (134px of text) with its 20px of padding left room for 2 a side; with 4px, for 3.
 */
export function fitToolbar(
  width: number,
  labelText: number,
  padding: number,
  button: number
): { keep: number; tight: boolean } {
  const full = buttonsPerSide(width, labelText > 0 ? labelText + padding : 0, button);
  if (labelText <= 0) return { keep: full, tight: false };
  const tight = buttonsPerSide(width, labelText + TIGHT_PADDING, button);
  return tight > full ? { keep: tight, tight: true } : { keep: full, tight: false };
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
  lastLayout: {
    width: number;
    reserve: number;
    button: number;
    keep: number;
    tight: boolean;
    labels: string[];
  } | null = null;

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
    const { text, padding } = this.labelWidth(labels);
    const { keep, tight } = fitToolbar(width, text, padding, this.buttonWidth);
    this.indicator.chipElement?.toggleClass(TIGHT, tight);
    const outerFirst = [left.filter(shown), right.filter(shown).reverse()];
    for (const side of outerFirst) for (const p of side.slice(keep)) p.el.addClass(OVERFLOWED);
    const reserve = text > 0 ? text + (tight ? TIGHT_PADDING : padding) : 0;
    this.lastLayout = { width, reserve, button: this.buttonWidth, keep, tight, labels };
    this.log(
      `toolbar: ${Math.round(width)}px, label ${Math.round(text)}px + ${tight ? TIGHT_PADDING : Math.round(padding)}px ` +
        `padding${tight ? ' (trimmed)' : ''} for "${labels.join('" "')}", button ${Math.round(this.buttonWidth)}px → ` +
        `${keep === Number.POSITIVE_INFINITY ? 'all' : keep} a side`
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

  /**
   * The indicator's widest label, in the chip's own font: the text's width and the chip's full side padding. Nothing
   * when the indicator is hidden.
   */
  private labelWidth(labels: readonly string[]): { text: number; padding: number } {
    const chip = this.indicator.chipElement;
    if (!chip || !deviceSetting('showProgressIndicator')) return { text: 0, padding: 0 };
    const probe = this.toolbar.createSpan({ cls: `${chip.className} orbis-toolbar-probe` });
    probe.removeClass('orbis-location-hidden');
    probe.removeClass(TIGHT);
    const style = getComputedStyle(probe);
    const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
    let widest = 0;
    for (const label of labels) {
      probe.textContent = label;
      widest = Math.max(widest, probe.getBoundingClientRect().width - padding);
    }
    probe.remove();
    return { text: Math.max(0, widest), padding };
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
