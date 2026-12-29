// The reader's toolbar, laid out: its buttons in the reader's order, the progress indicator where it is set to be, and
// the buttons that do not fit beside it in the ⋯ menu.
//
// See docs/design/toolbar-and-panels.md ("Buttons that do not fit"). What goes where is worked out in
// `toolbar-layout.ts`. This measures the toolbar and moves its elements.
//
// **The indicator's room is its widest label, not its current one** (`widestLocLabels`): the longest label any stop in
// the cycle can show in this book. Measured against the current label, a button would come and go as the numbers grew
// (`loc. 99`, `loc. 100`) and as the reader tapped through the modes. So the toolbar changes only when the window, the
// book or the settings do.
//
// **Everything not on the toolbar is in the ⋯ menu**, moved for room or off in settings, in the reader's order, except
// a button taken out of the menu too. Each item clicks its button, so the menu does exactly what the button does.

import type { Menu } from 'obsidian';
import { deviceSetting } from '../device-settings';
import { type ProgressPlace, progressPlace } from '../progress-place';
import { isInMenuWhenOff, isOn, type ToolbarItem, type ToolbarItemId, toolbarOrder } from './toolbar-items';
import {
  fitToolbar,
  indicatorWidth,
  TIGHT_PADDING,
  type ToolbarMeasure,
  toolbarSides,
  withoutRoom,
} from './toolbar-layout';

const OVERFLOWED = 'orbis-toolbar-overflowed';
/** The chip with its side padding trimmed to `TIGHT_PADDING`. */
const TIGHT = 'orbis-location-tight';

/** The toolbar's two groups, and its buttons as the view holds them. One that isn't built yet is null or left out. */
interface ToolbarParts {
  left: HTMLElement;
  right: HTMLElement;
  buttons(): Partial<Record<ToolbarItemId, HTMLElement | null>>;
}

/** The progress indicator (`ReadingStats`): its chip, and the widest label it can show in this book. */
export interface IndicatorLabels {
  readonly chipElement: HTMLElement | null;
  widestLabels(): string[];
}

interface Placed {
  item: ToolbarItem;
  el: HTMLElement;
}

let lastMeasure: ToolbarMeasure | null = null;

/** What the last toolbar laid out here measured, for the preview in settings. Null before there is one. */
export function lastToolbarMeasure(): ToolbarMeasure | null {
  return lastMeasure;
}

/** The width of the widest label in the chip's own font, and the chip's full side padding. `cls` is the chip's. */
export function measureLabels(
  toolbar: HTMLElement,
  cls: string,
  labels: readonly string[]
): Pick<ToolbarMeasure, 'label' | 'padding'> {
  const probe = toolbar.createSpan({ cls: `${cls} orbis-toolbar-probe` });
  probe.removeClass(TIGHT);
  const style = getComputedStyle(probe);
  const padding = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
  let widest = 0;
  for (const label of labels) {
    probe.textContent = label;
    widest = Math.max(widest, probe.getBoundingClientRect().width - padding);
  }
  probe.remove();
  return { label: Math.max(0, widest), padding };
}

/** A button's width with its margins. */
export function measureButton(el: HTMLElement): number {
  const style = getComputedStyle(el);
  return el.getBoundingClientRect().width + Number.parseFloat(style.marginLeft) + Number.parseFloat(style.marginRight);
}

/** The room inside the toolbar's own padding. */
export function measureInside(toolbar: HTMLElement, width: number): number {
  const style = getComputedStyle(toolbar);
  return width - Number.parseFloat(style.paddingLeft) - Number.parseFloat(style.paddingRight);
}

export class ToolbarOverflow {
  private observer: ResizeObserver | null = null;
  /** The widest button, kept from the last time one was on the toolbar. */
  private buttonWidth = 0;
  /** The widest labels the last layout kept room for, to lay out again when they change (`refresh`). */
  private labelsKey: string | null = null;
  /** What the last layout measured, for the debug log and the e2e tests. */
  lastLayout: (ToolbarMeasure & { place: ProgressPlace; room: number; tight: boolean; labels: string[] }) | null = null;

  constructor(
    private readonly toolbar: HTMLElement,
    private readonly indicator: IndicatorLabels,
    private readonly parts: ToolbarParts,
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

  /** Each button with its item, in the reader's order. */
  private placed(): Placed[] {
    const els = this.parts.buttons();
    return toolbarOrder(deviceSetting('toolbarOrder')).flatMap((item) => {
      const el = els[item.id];
      return el ? [{ item, el }] : [];
    });
  }

  /** Put a side's buttons in it, in order. Nothing moves when they are there already: moving one drops the keyboard. */
  private arrange(side: HTMLElement, buttons: readonly Placed[]): void {
    if (buttons.some((p, i) => side.children[i] !== p.el)) side.append(...buttons.map((p) => p.el));
  }

  /** Put the indicator before, between or after the two groups, where the arrow keys find it in order too. */
  private placeIndicator(place: ProgressPlace): void {
    const { left, right } = this.parts;
    this.toolbar.toggleClass('is-progress-left', place === 'left');
    this.toolbar.toggleClass('is-progress-right', place === 'right');
    const chip = this.indicator.chipElement;
    if (!chip) return;
    if (place === 'left') {
      if (chip.nextElementSibling !== left) left.before(chip);
      return;
    }
    const before = place === 'right' ? right : left;
    if (chip.previousElementSibling !== before) before.after(chip);
  }

  /**
   * Put the buttons that are on in the reader's order, on their sides, and hide the others, which wait at the end of
   * the left. Answers the ones that are on.
   */
  private showInOrder(place: ProgressPlace): Placed[] {
    const placed = this.placed();
    const on = placed.filter((p) => isOn(p.item));
    const { left, right } = toolbarSides(on, place);
    this.arrange(this.parts.left, [...left, ...placed.filter((p) => !isOn(p.item))]);
    this.arrange(this.parts.right, right);
    for (const p of placed) {
      p.el.toggle(isOn(p.item));
      p.el.removeClass(OVERFLOWED);
    }
    return on;
  }

  /** Show the buttons in order, then move the ones that do not fit to the ⋯ menu, or back when they do. */
  layout(): void {
    const place = progressPlace('toolbar');
    this.placeIndicator(place);
    const on = this.showInOrder(place);
    if (!this.toolbar.isConnected) return;
    this.buttonWidth = Math.max(this.buttonWidth, ...on.map((p) => measureButton(p.el)));
    const chip = this.indicator.chipElement;
    const labels = this.indicator.widestLabels();
    this.labelsKey = labels.join('\n');
    const measure: ToolbarMeasure = {
      width: measureInside(this.toolbar, this.toolbar.clientWidth),
      ...(chip ? measureLabels(this.toolbar, 'orbis-location orbis-loc-label', labels) : { label: 0, padding: 0 }),
      button: this.buttonWidth,
    };
    const { room, tight } = fitToolbar(measure, place);
    chip?.toggleClass(TIGHT, tight);
    chip?.setCssProps({ '--orbis-indicator-width': `${indicatorWidth(measure, place, Math.min(on.length, room))}px` });
    for (const p of withoutRoom(on, room)) p.el.addClass(OVERFLOWED);
    this.lastLayout = { ...measure, place, room, tight, labels };
    if (Number.isFinite(room)) lastMeasure = measure; // not from a tab that isn't on screen, which has no width
    this.log(
      `toolbar: ${Math.round(measure.width)}px, indicator ${place}, label ${Math.round(measure.label)}px + ` +
        `${tight ? TIGHT_PADDING : Math.round(measure.padding)}px padding${tight ? ' (trimmed)' : ''} for ` +
        `"${labels.join('" "')}", button ${Math.round(this.buttonWidth)}px → room for ` +
        `${room === Number.POSITIVE_INFINITY ? 'all' : room} of ${on.length}`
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

  /** The ⋯ menu's buttons: moved there for room, or off in settings and not taken out of the menu too. */
  notOnToolbar(): Array<{ title: string; icon: string; checked?: boolean; el: HTMLElement }> {
    return this.placed()
      .filter((p) => (isOn(p.item) ? p.el.hasClass(OVERFLOWED) : isInMenuWhenOff(p.item)))
      .map((p) => ({
        title: p.el.getAttribute('aria-label') ?? '',
        icon: p.item.icon,
        checked: p.item.toggle ? p.el.hasClass('is-active') : undefined,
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
