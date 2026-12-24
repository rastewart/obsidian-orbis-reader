// Rest days a reader marks, without Obsidian: one file per device of the changes it made, merged so the newest change
// for a date wins, and which dates can be marked.
//
// Pure, so every rule can be tested with made-up files. `history-store.ts` reads and writes the files. See
// docs/design/reading-streaks-and-goals.md, Rest days marked, per device.

import { shiftDate } from './reading-history';

/** One date's last change on a device: marked or unmarked, and when. */
interface RestChange {
  rest: boolean;
  at: number;
}

/** A device's file of marked rest days: the last change it made to each date. */
export interface RestFile {
  version: 1;
  deviceId: string;
  days: Record<string, RestChange>;
}

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** How far ahead a day can be marked, in days. */
export const LATEST_REST_DAYS = 366;

/** A file as read, or null when it isn't one. A date of the wrong shape, or a change of the wrong kind, is left out. */
export function settleRestFile(raw: unknown): RestFile | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const held = raw as Record<string, unknown>;
  if (typeof held.deviceId !== 'string') return null;
  const days: Record<string, RestChange> = {};
  const rawDays = typeof held.days === 'object' && held.days !== null ? (held.days as Record<string, unknown>) : {};
  for (const [date, change] of Object.entries(rawDays)) {
    if (!DATE_KEY.test(date) || typeof change !== 'object' || change === null) continue;
    const { rest, at } = change as Record<string, unknown>;
    if (typeof rest === 'boolean' && typeof at === 'number' && Number.isFinite(at)) days[date] = { rest, at };
  }
  return { version: 1, deviceId: held.deviceId, days };
}

/** An empty file for a device. */
export const emptyRestFile = (deviceId: string): RestFile => ({ version: 1, deviceId, days: {} });

/**
 * The dates marked as rest days across every device's file. **The newest change for a date wins**, so a day marked on
 * one device and unmarked later on another is unmarked, though neither writes the other's file.
 */
export function mergeRestDays(files: readonly RestFile[]): Set<string> {
  const newest = new Map<string, RestChange>();
  for (const file of files) {
    for (const [date, change] of Object.entries(file.days)) {
      const held = newest.get(date);
      if (!held || change.at > held.at) newest.set(date, change);
    }
  }
  return new Set([...newest].filter(([, change]) => change.rest).map(([date]) => date));
}

/** A device's file after marking, or unmarking, each date given, at `now`. The file given is not changed. */
export function withRestChange(file: RestFile, dates: readonly string[], rest: boolean, now: number): RestFile {
  const days = { ...file.days };
  for (const date of dates) days[date] = { rest, at: now };
  return { ...file, days };
}

/** Every date from `from` to `to`, both included, in order, whichever is given first. */
export function datesFrom(from: string, to: string): string[] {
  const [first, last] = from <= to ? [from, to] : [to, from];
  const out: string[] = [];
  for (let d = first; d <= last; d = shiftDate(d, 1)) out.push(d);
  return out;
}

/** Whether a date can be marked: any date in the past, today, or up to a year ahead. */
export const restDateAllowed = (date: string, today: string): boolean =>
  DATE_KEY.test(date) && date <= shiftDate(today, LATEST_REST_DAYS);
