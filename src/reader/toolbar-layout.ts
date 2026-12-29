// Where the toolbar's buttons go: how many fit, which side each is on, and which leave for the ⋯ menu.
//
// Only arithmetic, so the toolbar (`ToolbarOverflow`) and its preview in settings (`settings-toolbar.ts`) can't
// disagree. See docs/design/toolbar-and-panels.md ("The buttons and their order", "Buttons that do not fit").

import type { ProgressPlace } from '../progress-place';

/** The chip's side padding when it is trimmed (`.orbis-location-tight`), both sides together. */
export const TIGHT_PADDING = 4;

/** What a toolbar measures, in pixels. */
export interface ToolbarMeasure {
  /** Inside its padding. */
  width: number;
  /** The text of the indicator's widest label. */
  label: number;
  /** The indicator's side padding, both sides together. */
  padding: number;
  /** The widest button, its margins included. */
  button: number;
}

/**
 * How many buttons fit beside `reserve`. All of them when there is nothing to measure yet. With the indicator in the
 * center, the same number on each side, since it is the shorter side that runs out.
 */
export function buttonsThatFit(width: number, reserve: number, button: number, place: ProgressPlace): number {
  if (!(button > 0) || !(width > 0)) return Number.POSITIVE_INFINITY;
  const room = Math.max(0, Math.floor((width - Math.max(0, reserve)) / button));
  return place === 'center' ? 2 * Math.floor(room / 2) : room;
}

/**
 * How many buttons fit, and whether the chip's side padding is trimmed to make room for them. The padding only widens
 * the label's tap area, and the buttons have empty padding of their own beside it, so trimming it is better than moving
 * a button: it is trimmed when that keeps another one, and not otherwise. On a phone with 340px, `📖 loc. 531 of 531`
 * (134px of text) with its 20px of padding leaves room for 4; with 4px, for 6.
 */
export function fitToolbar(m: ToolbarMeasure, place: ProgressPlace): { room: number; tight: boolean } {
  if (place === 'off' || m.label <= 0) return { room: buttonsThatFit(m.width, 0, m.button, place), tight: false };
  const full = buttonsThatFit(m.width, m.label + m.padding, m.button, place);
  const tight = buttonsThatFit(m.width, m.label + TIGHT_PADDING, m.button, place);
  return tight > full ? { room: tight, tight: true } : { room: full, tight: false };
}

/** The indicator is at least this wide where there is room, so a finger finds it without aiming. */
const TAP_WIDTH = 120;

/**
 * The indicator's least width beside this many buttons, for tapping. Its text is often much narrower than its widest
 * label, and at the cycle's blank stop there is none, which left 32px to hit. The room it keeps for that label is empty
 * until then, so it takes that, or `TAP_WIDTH`, and never any of a button's. Nothing moves: it had the room already.
 */
export function indicatorWidth(m: ToolbarMeasure, place: ProgressPlace, buttons: number): number {
  if (place === 'off') return 0;
  const beside = place === 'center' ? 2 * Math.ceil(buttons / 2) : buttons;
  return Math.max(0, Math.min(m.width - beside * m.button, Math.max(TAP_WIDTH, m.label + m.padding)));
}

/**
 * The buttons on each side, both from left to right. With the indicator at an edge they are all together at the other
 * one: its width changes as you read, and a button beside it would move every time. Otherwise the first half is on the
 * left, with the odd one.
 */
export function toolbarSides<T>(shown: readonly T[], place: ProgressPlace): { left: T[]; right: T[] } {
  const half = place === 'left' ? 0 : place === 'right' ? shown.length : Math.ceil(shown.length / 2);
  return { left: shown.slice(0, half), right: shown.slice(half) };
}

/**
 * The row of the settings list that its line for the middle goes above: as many buttons that are on are over the line as
 * under it, or one more. Rows that are off don't count, so when some of them are there, the line goes among them where
 * it is nearest to halfway down the list. None when there are no two buttons for it to be between.
 */
export function rowAfterMiddle(on: readonly boolean[]): number | null {
  const rows = on.flatMap((isOn, row) => (isOn ? [row] : []));
  const half = Math.ceil(rows.length / 2);
  if (half >= rows.length) return null;
  return Math.min(rows[half], Math.max(rows[half - 1] + 1, Math.round(on.length / 2)));
}

/** The buttons there is no room for: the middle of the list, so both of its ends stay on the toolbar. */
export function withoutRoom<T>(shown: readonly T[], room: number): T[] {
  if (shown.length <= room) return [];
  return shown.slice(Math.ceil(room / 2), shown.length - Math.floor(room / 2));
}
