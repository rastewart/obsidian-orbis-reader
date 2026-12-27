// Which of the vault's devices have another version of Orbis, and the notice that says so.
//
// **An older version can undo what a newer one does in the vault.** It doesn't know the newer one's files, so it can
// delete what the newer one keeps: a version before 0.1.13 takes a removed download for a deleted book, and trashes its
// notes and marks on every device. Nothing can be done from here but to say which device to update.
//
// Each device's record says what it has, so this needs configuration sharing. See `sync/devices.ts` and
// docs/design/multi-device-sync.md §A device should be able to name another device.

import { Notice } from 'obsidian';
import { BUILD_ID } from './build-info';
import { readDeviceValue, writeDeviceValue } from './device-store';
import { t } from './i18n';
import { compareInstalled } from './release-notes';
import { type DeviceInfo, dayOf, type MutedDevice, nameOf } from './sync/devices';
import { syncEnabled } from './sync/enabled';

/** A device not used for this many days isn't mentioned, or one that was put away would be for good. */
const IN_USE_DAYS = 14;

/** How a device differs from this one: an older or newer version, or another build of the same version. */
type Difference = 'older' | 'newer' | 'build';

interface DifferingDevice {
  id: string;
  how: Difference;
  /** The two versions, or the two builds, so the same difference is said once and a new one again. */
  key: string;
}

const inUse = (device: DeviceInfo, now: number): boolean =>
  Date.parse(device.lastSeen) >= Date.parse(dayOf(now)) - IN_USE_DAYS * 86_400_000;

/**
 * The devices in use that have another version than this one, by each one's last record.
 *
 * **No version is an older one**, from before 0.1.13, when records began to say. Builds are compared only within a
 * version, where they tell that two test builds differ and not which is newer. Every copy of a release is one build.
 */
export function differingDevices(
  roster: readonly DeviceInfo[],
  self: { id: string; version: string; build: string },
  now: number,
  muted: readonly MutedDevice[] = []
): DifferingDevice[] {
  return roster.flatMap((device): DifferingDevice[] => {
    if (device.id === self.id || !inUse(device, now) || muted.some(({ id }) => id === device.id)) return [];
    const order = device.version ? compareInstalled(device.version, self.version) : -1;
    if (order) {
      const key = `${device.id} ${device.version ?? ''} ${self.version}`;
      return [{ id: device.id, how: order < 0 ? 'older' : 'newer', key }];
    }
    const builds = [device.build, self.build];
    if (device.build === self.build || builds.some((build) => !build || build === 'dev')) return [];
    return [{ id: device.id, how: 'build', key: `${device.id} ${builds.join(' ')}` }];
  });
}

/**
 * The devices in use that would delete a removed download's data: those from before `removed` was in the history.
 *
 * A muted one is left out until it is used on a later day than it was muted. It was muted as a device that is gone, and
 * one that is back can still delete the data.
 */
export function devicesBeforeHistory(
  roster: readonly DeviceInfo[],
  selfId: string,
  now: number,
  muted: readonly MutedDevice[] = []
): string[] {
  if (!syncEnabled()) return [];
  const gone = (device: DeviceInfo) => muted.some(({ id, since }) => id === device.id && device.lastSeen <= since);
  return roster
    .filter((device) => device.id !== selfId && !device.version && inUse(device, now) && !gone(device))
    .map((device) => nameOf(roster, device.id));
}

const WORDS = {
  older: ['device_versions.older', 'device_versions.older'],
  newer: ['device_versions.newer', 'device_versions.newer'],
  build: ['device_versions.build_one', 'device_versions.build'],
} as const;

const SAID_KEY = 'orbis-version-notices';

/** A scan reads what has synced so far, and a device's own update may still be on its way. */
const SYNC_MS = 60_000;
/** After an update, its notice has just asked for the other devices to be updated. */
const AFTER_UPDATE_MS = 60 * 60_000;

interface VersionHost {
  roster: () => readonly DeviceInfo[];
  muted: () => readonly MutedDevice[];
  selfId: () => string;
  version: string;
}

/** Says which devices to update, once for each difference. */
export class DeviceVersionWatch {
  private timer: number | null = null;
  private notBefore = 0;

  constructor(private readonly host: VersionHost) {}

  /** The update notice has just said to update the other devices. */
  reminded(): void {
    this.notBefore = Date.now() + AFTER_UPDATE_MS;
  }

  /** The records were read. Looks again a little later, and only says what is still so. */
  scanned(): void {
    if (this.timer !== null || !this.unsaid().fresh.length) return;
    this.timer = window.setTimeout(
      () => {
        this.timer = null;
        if (Date.now() < this.notBefore) this.scanned();
        else this.say();
      },
      Math.max(SYNC_MS, this.notBefore - Date.now())
    );
  }

  stop(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
  }

  private unsaid(): { all: DifferingDevice[]; fresh: DifferingDevice[] } {
    if (!syncEnabled()) return { all: [], fresh: [] };
    const self = { id: this.host.selfId(), version: this.host.version, build: BUILD_ID };
    const all = differingDevices(this.host.roster(), self, Date.now(), this.host.muted());
    const said = (readDeviceValue(SAID_KEY) ?? '').split('\n');
    return { all, fresh: all.filter((device) => !said.includes(device.key)) };
  }

  private say(): void {
    const { all, fresh } = this.unsaid();
    if (!fresh.length) return;
    writeDeviceValue(SAID_KEY, all.map((device) => device.key).join('\n'));
    for (const how of ['newer', 'older', 'build'] as const) {
      const devices = fresh.filter((device) => device.how === how).map(({ id }) => nameOf(this.host.roster(), id));
      if (!devices.length) continue;
      const words = WORDS[how][devices.length === 1 ? 0 : 1];
      // It stays until it is selected, as the update notice does.
      new Notice(t(words, { devices: devices.join(', '), version: this.host.version }), 0);
    }
  }
}
