// The devices that have written to this vault: each one's name, version and when it was last active, and whether its update alerts
// are muted. Shown on the Devices settings page.
//
// **From the files as well as the records.** A device has a record only when it shares its configuration, but every
// device has its id in the names of the files it writes. So one that never shared, or was replaced long ago, is listed
// by its id.

import type { DeviceInfo, MutedDevice } from './sync/devices';
import { dayOf } from './sync/devices';
import { parseSyncFileName } from './sync/paths';

/** One row of the list. */
export interface ListedDevice {
  id: string;
  /** What the reader called it, or '' with no name or no record. */
  name: string;
  isSelf: boolean;
  version?: string;
  build?: string;
  /** The day of its newest file, or with no file here, the day in its record. `YYYY-MM-DD` on this device's clock. */
  day: string | null;
  /** Whether alerts can name it, which takes a record, and never this device. */
  canMute: boolean;
  muted: boolean;
}

/** `<book>.location.<id>.json` and the others kept beside a book, and `orbis-history.<id>.json` and its like. */
const BESIDE_BOOK = /\.(?:location|marks|history|recall|recall-index)\.([a-z0-9]{6,})\.json$/;
const FOR_VAULT = /^orbis-[a-z-]+\.([a-z0-9]{6,})\.json$/;

/** The device that writes a file, by the file's name, or null when it isn't a device's file. */
export function deviceOfFile(name: string): string | null {
  return parseSyncFileName(name)?.deviceId ?? (FOR_VAULT.exec(name) ?? BESIDE_BOOK.exec(name))?.[1] ?? null;
}

/** When each device's newest file changed, by device id. */
function newestFiles(files: Iterable<{ name: string; stat: { mtime: number } }>): Map<string, number> {
  const newest = new Map<string, number>();
  for (const { name, stat } of files) {
    const id = deviceOfFile(name);
    if (id) newest.set(id, Math.max(newest.get(id) ?? 0, stat.mtime));
  }
  return newest;
}

/** A time's day where the reader is. `dayOf` is in UTC, which in the evening can be tomorrow. */
function localDay(time: number): string {
  const d = new Date(time);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

/** Every device in the vault, this one first and then the most recent. */
export function listDevices(
  roster: readonly DeviceInfo[],
  muted: readonly MutedDevice[],
  files: Iterable<{ name: string; stat: { mtime: number } }>,
  self: { id: string; version: string; build: string }
): ListedDevice[] {
  const newest = newestFiles(files);
  const ids = new Set([self.id, ...roster.map((device) => device.id), ...newest.keys()]);
  const rows = [...ids].map((id): ListedDevice => {
    const isSelf = id === self.id;
    const record = roster.find((device) => device.id === id);
    const file = newest.get(id);
    return {
      id,
      name: record?.name.trim() ?? '',
      isSelf,
      // This device's record can be missing, or from before an update.
      version: isSelf ? self.version : record?.version,
      build: isSelf ? self.build : record?.build,
      day: file ? localDay(file) : (record?.lastSeen ?? null),
      canMute: !!record && !isSelf,
      muted: muted.some((device) => device.id === id),
    };
  });
  return rows.sort(
    (a, b) =>
      Number(b.isSelf) - Number(a.isSelf) || (b.day ?? '').localeCompare(a.day ?? '') || a.id.localeCompare(b.id)
  );
}

/** The muted devices after muting one, or ending it. */
export function withMuted(muted: readonly MutedDevice[], id: string, mute: boolean, now: number): MutedDevice[] {
  const rest = muted.filter((device) => device.id !== id);
  return mute ? [...rest, { id, since: dayOf(now) }] : rest;
}
