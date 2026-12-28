// Which devices have another version of Orbis, and when that is said.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { forgetDeviceSettings, setDeviceSetting } from '../device-settings';
import { DeviceVersionWatch, devicesBeforeHistory, differingDevices } from '../device-versions';
import type { DeviceInfo, MutedDevice } from '../sync/devices';

const notices: string[] = [];
const hidden: string[] = [];
/** Whether a notice shown is still on screen, or was selected. */
let onScreen = true;
vi.mock('obsidian', async (original) => ({
  ...(await original<typeof import('obsidian')>()),
  Notice: class {
    constructor(private readonly text: string) {
      notices.push(text);
    }
    readonly containerEl = {
      get isConnected() {
        return onScreen;
      },
    };
    hide() {
      hidden.push(this.text);
    }
  },
}));
vi.mock('../build-info', () => ({ BUILD_ID: 'aaa' }));

const NOW = Date.parse('2026-12-26T12:00:00Z');
const self = { id: 'mac', version: '0.1.13', build: 'aaa' };
const device = (id: string, over: Partial<DeviceInfo> = {}): DeviceInfo => ({
  id,
  name: id.toUpperCase(),
  lastSeen: '2026-12-26',
  version: '0.1.13',
  build: 'aaa',
  ...over,
});
const how = (over: Partial<DeviceInfo>, mine = self) =>
  differingDevices([device('mac'), device('pc', over)], mine, NOW).map((d) => d.how);

describe('differingDevices', () => {
  it('compares versions, with a beta before its release', () => {
    expect(how({})).toEqual([]);
    expect(how({ version: '0.1.9' })).toEqual(['older']);
    expect(how({ version: '0.2.0' })).toEqual(['newer']);
    expect(how({ version: '0.1.13-beta.2' })).toEqual(['older']);
    expect(how({ version: '0.1.13-beta.10' }, { ...self, version: '0.1.13-beta.9' })).toEqual(['newer']);
  });

  it('takes no version for an older one', () => {
    expect(how({ version: undefined, build: undefined })).toEqual(['older']);
  });

  it('compares builds only within a version, and not a development build', () => {
    expect(how({ build: 'bbb' })).toEqual(['build']);
    expect(how({ build: 'dev' })).toEqual([]);
  });

  it('leaves out a device not used for 14 days', () => {
    expect(how({ version: '0.1.9', lastSeen: '2026-12-12' })).toEqual(['older']);
    expect(how({ version: '0.1.9', lastSeen: '2026-12-11' })).toEqual([]);
  });
});

describe('DeviceVersionWatch', () => {
  let roster: DeviceInfo[];
  let muted: MutedDevice[];
  const watch = () =>
    new DeviceVersionWatch({ roster: () => roster, muted: () => muted, selfId: () => 'mac', version: '0.1.13' });

  beforeEach(() => {
    window.localStorage.clear();
    window.localStorage.setItem('orbis-multi-device', 'true');
    window.localStorage.setItem('orbis-sync-enabled', 'true');
    forgetDeviceSettings();
    notices.length = 0;
    hidden.length = 0;
    onScreen = true;
    vi.useFakeTimers({ now: NOW });
    roster = [device('mac'), device('pc', { version: undefined })];
    muted = [];
    return () => vi.useRealTimers();
  });

  const DAY = 24 * 60 * 60_000;
  /** What a scan leads to, in a plugin that has just loaded. */
  const said = (w = watch()) => {
    const before = notices.length;
    w.scanned();
    vi.advanceTimersByTime(60_000);
    return notices.slice(before);
  };

  it('names the older device a minute after a scan, once a day until it is updated', () => {
    const w = watch();
    w.scanned();
    w.scanned();
    expect(notices).toEqual([]);
    vi.advanceTimersByTime(60_000);
    expect(notices).toEqual(['Update Orbis Reader on PC to get the latest features and fixes.']);
    expect(said()).toEqual([]);
    vi.advanceTimersByTime(DAY);
    expect(said()).toEqual(['Update Orbis Reader on PC to get the latest features and fixes.']);
    roster = [device('mac'), device('pc')];
    vi.advanceTimersByTime(DAY);
    expect(said()).toEqual([]);
  });

  it('names a device that differs later the same day, and only that one', () => {
    said();
    roster.push(device('pad', { version: '0.1.12' }));
    expect(said()).toEqual(['Update Orbis Reader on PAD to get the latest features and fixes.']);
  });

  it('names the devices of a notice still on screen again, and not of one that was selected', () => {
    const w = watch();
    said(w);
    roster.push(device('pad', { version: '0.1.12' }));
    expect(said(w)).toEqual(['Update Orbis Reader on PC and PAD to get the latest features and fixes.']);
    onScreen = false;
    roster.push(device('phone', { version: '0.1.12' }));
    expect(said(w)).toEqual(['Update Orbis Reader on PHONE to get the latest features and fixes.']);
  });

  it('names three older devices as a sentence does', () => {
    roster.push(device('pad', { version: '0.1.12' }), device('phone', { version: '0.1.12' }));
    expect(said()).toEqual(['Update Orbis Reader on PC, PAD and PHONE to get the latest features and fixes.']);
  });

  it('names the devices with a different build', () => {
    roster = [device('mac'), device('pc', { build: 'bbb' }), device('pad', { build: 'ccc' })];
    expect(said()).toEqual([
      'These devices have a different build of Orbis Reader 0.1.13: PC and PAD. Install the same build on every device.',
    ]);
  });

  it("puts a day's notice in the place of one still on screen", () => {
    const w = watch();
    said(w);
    expect(hidden).toEqual([]);
    vi.advanceTimersByTime(DAY);
    expect(said(w)).toHaveLength(1);
    expect(hidden).toHaveLength(1);
  });

  it('says once a day that this device is the older one, however many are newer', () => {
    roster = [device('mac'), device('pc', { version: '0.2.0' })];
    expect(said()).toHaveLength(1);
    roster.push(device('pad', { version: '0.2.1' }));
    expect(said()).toEqual([]);
  });

  it('has a switch for this device and one for the others', () => {
    roster = [device('mac'), device('pc', { version: '0.1.12' }), device('pad', { version: '0.2.0' })];
    setDeviceSetting('remindUpdateThisDevice', false);
    expect(said()).toEqual(['Update Orbis Reader on PC to get the latest features and fixes.']);
    setDeviceSetting('remindUpdateThisDevice', true);
    setDeviceSetting('remindUpdateOtherDevices', false);
    vi.advanceTimersByTime(DAY);
    expect(said()).toEqual(['Update Orbis Reader on this device to get the latest features and fixes.']);
  });

  it('takes notices kept by an earlier version, with no day, as not said', () => {
    window.localStorage.setItem('orbis-version-notices', 'pc  0.1.13');
    expect(said()).toHaveLength(1);
  });

  it('still says that this device is older than a muted one', () => {
    muted = [{ id: 'pc', since: '2026-12-26' }];
    roster = [device('mac'), device('pc', { version: '0.2.0' })];
    expect(said()).toEqual(['Update Orbis Reader on this device to get the latest features and fixes.']);
  });

  it('says nothing of a device whose update arrives within the minute', () => {
    watch().scanned();
    roster = [device('mac'), device('pc')];
    vi.advanceTimersByTime(60_000);
    expect(notices).toEqual([]);
  });

  it('waits an hour after the update notice, even when a scan came first', () => {
    const w = watch();
    w.scanned();
    w.reminded();
    vi.advanceTimersByTime(59 * 60_000);
    expect(notices).toEqual([]);
    vi.advanceTimersByTime(2 * 60_000);
    expect(notices).toHaveLength(1);
  });

  it('says when this device is the older one', () => {
    roster = [device('mac'), device('pc', { version: '0.2.0' })];
    watch().scanned();
    vi.advanceTimersByTime(60_000);
    expect(notices[0]).toContain('Update Orbis Reader on this device');
  });

  it('says nothing while configuration is not shared', () => {
    window.localStorage.removeItem('orbis-sync-enabled');
    watch().scanned();
    vi.advanceTimersByTime(60_000);
    expect(notices).toEqual([]);
    expect(devicesBeforeHistory(roster, 'mac', NOW)).toEqual([]);
  });

  it('says nothing of a muted device, and still names the others', () => {
    muted = [{ id: 'pc', since: '2026-12-26' }];
    roster.push(device('pad', { version: '0.1.12' }));
    watch().scanned();
    vi.advanceTimersByTime(60_000);
    expect(notices).toEqual(['Update Orbis Reader on PAD to get the latest features and fixes.']);
  });

  it("leaves a muted device out of a removed download's dialog until it is used again", () => {
    muted = [{ id: 'pc', since: '2026-12-26' }];
    expect(devicesBeforeHistory(roster, 'mac', NOW, muted)).toEqual([]);
    muted = [{ id: 'pc', since: '2026-12-25' }];
    expect(devicesBeforeHistory(roster, 'mac', NOW, muted)).toEqual(['PC']);
  });

  it("names the devices that would delete a removed download's data", () => {
    roster.push(device('pad', { version: '0.1.12' }));
    expect(devicesBeforeHistory(roster, 'mac', NOW)).toEqual(['PC']);
  });
});
