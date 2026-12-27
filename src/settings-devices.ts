// The Devices settings page's list of the devices in the vault. See docs/design/multi-device-sync.md, The device list.

import type { App, SettingDefinitionItem, SettingGroupItem } from 'obsidian';
import { BUILD_ID } from './build-info';
import { type ListedDevice, listDevices, withMuted } from './device-list';
import { shownDeviceName } from './device-name';
import { getOrCreateDeviceId } from './device-store';
import { fullDateLabel } from './finish-by';
import { t } from './i18n';
import { multiDeviceEnabled } from './multi-device';
import type { OrbisPluginSettings } from './settings';
import { leadRow } from './settings-rows';

interface DeviceListHost {
  app: App;
  /** The version of Orbis on this device. */
  version: string;
  settings: () => OrbisPluginSettings;
  saveSettings: () => Promise<void>;
  redraw: () => void;
}

/** What is known of a device, on one line, with its id below when the row is named for something else. */
function details(device: ListedDevice): DocumentFragment {
  const parts = [
    device.version
      ? t(device.build ? 'devices_page.version_build' : 'devices_page.version', {
          version: device.version,
          build: device.build ?? '',
        })
      : t('devices_page.version_unknown'),
  ];
  if (device.day) {
    parts.push(t('devices_page.last_active', { date: fullDateLabel(device.day) }));
  }
  if (device.muted) parts.push(t('devices_page.muted'));
  return createFragment((frag) => {
    frag.appendText(parts.join(' · '));
    if (!device.name && !device.isSelf) return;
    frag.createEl('br');
    frag.appendText(t('devices_page.id_line', { id: device.id }));
  });
}

/** One device's row, with a button that mutes its alerts when they can name it. */
function deviceRow(host: DeviceListHost, device: ListedDevice, selfId: string): SettingGroupItem {
  const name = shownDeviceName(device.name, device.id, selfId);
  return {
    name: device.isSelf && device.name ? t('devices_page.this_device', { name }) : name,
    desc: details(device),
    render: (setting) => {
      if (!device.canMute) return;
      setting.addButton((button) => {
        button.setButtonText(t(device.muted ? 'devices_page.unmute' : 'devices_page.mute'));
        const label = t(device.muted ? 'devices_page.unmute_label' : 'devices_page.mute_label', { name });
        button.buttonEl.setAttribute('aria-label', label);
        // The label changes with the press, so the keyboard finds the button again by this.
        button.buttonEl.dataset.orbisFocus = `mute:${device.id}`;
        button.onClick(async () => {
          const settings = host.settings();
          settings.mutedDevices = withMuted(settings.mutedDevices ?? [], device.id, !device.muted, Date.now());
          await host.saveSettings();
          host.redraw();
        });
      });
    },
  };
}

/** Every device that has written to the vault. */
export function deviceListGroup(host: DeviceListHost): SettingDefinitionItem {
  return {
    type: 'group',
    heading: t('devices_page.list_heading'),
    visible: () => multiDeviceEnabled(),
    /**
     * **Read again each time the page is drawn.** Obsidian keeps a page's definitions from when the plugin loads, before
     * another device's files have arrived, and only `visible` is asked again.
     */
    get items() {
      if (!multiDeviceEnabled()) return [];
      const { syncDevices, mutedDevices } = host.settings();
      const selfId = getOrCreateDeviceId(host.app);
      const self = { id: selfId, version: host.version, build: BUILD_ID };
      const devices = listDevices(syncDevices ?? [], mutedDevices ?? [], host.app.vault.getFiles(), self);
      return [leadRow(t('devices_page.list_desc')), ...devices.map((device) => deviceRow(host, device, selfId))];
    },
  };
}
