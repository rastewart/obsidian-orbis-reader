// Another device's marks arriving by sync, simulated as the Sync test plan's first run does: a device file written
// under another device's id. The open book shows the mark without being opened again, on the text it was made on.

import {
  closeSettings,
  copyVaultFile,
  deviceRows,
  heldAnnotations,
  heldSetting,
  markParagraphs,
  openBook,
  openDevicesPage,
  pressDeviceButton,
  setDisplay,
  setPluginSetting,
  settingSwitch,
  vaultFiles,
  vaultText,
  writeVaultFile,
} from '../in-page';
import { dismissDialogs, type E2eTest, expect, until } from '../runner';

const DATA = 'fixtures/resilience/!orbis-data';

export const syncTests: E2eTest[] = [
  {
    name: "another device's mark appears in the open book",
    async run({ page }) {
      // The other device's mark is made in a copy of the same book, and its file then given to this one.
      for (const name of ['Sync Theirs', 'Sync Mine'])
        await page.run(copyVaultFile, 'fixtures/annotation-workhorse.epub', `fixtures/resilience/${name}.epub`, null);
      await page.run(openBook, 'fixtures/resilience/Sync Theirs.epub', 30_000);
      await dismissDialogs(page);
      await page.run(markParagraphs, [1], 300);
      const theirs = await until(
        () => page.run(vaultFiles).then((f) => f.find((p) => p.startsWith(`${DATA}/Sync Theirs.epub.marks.`))),
        (p) => !!p,
        10_000,
        'the mark was not written to a device file'
      );
      const marks = await until(
        () => page.run(vaultText, theirs ?? ''),
        (t) => !!t && t.includes('cfiRange'),
        10_000,
        'the device file does not hold the mark'
      );

      await page.run(openBook, 'fixtures/resilience/Sync Mine.epub', 30_000);
      await dismissDialogs(page);
      expect((await page.run(heldAnnotations)).length === 0, 'the book had marks before any arrived');
      await page.run(writeVaultFile, `${DATA}/Sync Mine.epub.marks.othertest1.json`, marks ?? '');
      const held = await until(
        () => page.run(heldAnnotations),
        (h) => h.length === 1,
        15_000,
        "the other device's mark did not appear in the open book"
      );
      expect(held[0].shown === held[0].stored, `the arriving mark covers "${held[0].shown}", not "${held[0].stored}"`);
    },
  },
  {
    name: 'the Devices page lists the devices in the vault, and mutes one',
    async run({ page }) {
      const today = new Date().toISOString().slice(0, 10);
      await page.run(setDisplay, 'orbis-multi-device', 'true');
      await page.run(setPluginSetting, 'syncDevices', [
        { id: 'oldphone0001', name: 'Old phone', lastSeen: today },
        { id: 'laptop000001', name: 'Laptop', lastSeen: today, version: '0.1.13', build: 'abc' },
      ]);
      // A device with no record, known only by a file it wrote.
      await page.run(writeVaultFile, 'fixtures/Listed.epub.location.othertest1.json', '{}');
      try {
        await page.run(openDevicesPage);
        const rows = await until(
          () => page.run(deviceRows),
          (r) => r.length >= 4,
          10_000,
          'the Devices page does not list the devices'
        );
        const row = (name: string, from = rows) => from.find((r) => r.name === name);
        expect(/this device/i.test(rows[0].name) && !rows[0].button, `the first row is ${JSON.stringify(rows[0])}`);
        expect(
          !!row('Laptop')?.desc.startsWith('Version 0.1.13, build abc · Last active'),
          JSON.stringify(row('Laptop'))
        );
        expect(!!row('Old phone')?.desc.startsWith('Version unknown'), JSON.stringify(row('Old phone')));
        const unnamed = row('othertest1');
        expect(!!unnamed?.desc.includes('Last active') && !unnamed.button, JSON.stringify(unnamed));

        await page.run(pressDeviceButton, 'Old phone');
        const after = await until(
          () => page.run(deviceRows),
          (r) => row('Old phone', r)?.button === 'Unmute alerts',
          10_000,
          'Mute alerts did not change to Unmute alerts'
        );
        expect(
          !!row('Old phone', after)?.desc.includes('Update alerts muted'),
          JSON.stringify(row('Old phone', after))
        );
        const held = await page.run(heldSetting, 'mutedDevices');
        expect(JSON.stringify(held.value).includes('oldphone0001'), `muted: ${JSON.stringify(held.value)}`);
        expect(held.focus === 'Unmute alerts for Old phone', `the keyboard is on ${held.focus}`);
      } finally {
        await page.run(closeSettings);
        await page.run(setPluginSetting, 'syncDevices', []);
        await page.run(setPluginSetting, 'mutedDevices', []);
        await page.run(setDisplay, 'orbis-multi-device', '');
      }
    },
  },
  {
    name: 'the update reminders have a switch each, shown while configuration is shared',
    async run({ page }) {
      const [here, others] = ['Remind me to update this device', 'Remind me to update other devices'];
      const shown = (name: string) => page.run(settingSwitch, name);
      await page.run(setDisplay, 'orbis-multi-device', 'true');
      try {
        await page.run(setDisplay, 'orbis-sync-enabled', 'false');
        await page.run(openDevicesPage);
        await until(
          () => shown('Share Orbis Reader configuration in the vault'),
          (on) => on === false,
          10_000,
          'the Devices page did not open'
        );
        expect((await shown(here)) === null, 'the reminders show while configuration is not shared');
        await page.run(closeSettings);

        await page.run(setDisplay, 'orbis-sync-enabled', 'true');
        await page.run(openDevicesPage);
        await until(
          () => shown(here),
          (on) => on === true,
          10_000,
          'the reminder for this device is not there and on'
        );
        await page.run(settingSwitch, here, true);
        await page.run(closeSettings);
        await page.run(openDevicesPage);
        await until(
          () => shown(here),
          (on) => on === false,
          10_000,
          'the reminder for this device did not stay off'
        );
        expect((await shown(others)) === true, 'turning off one reminder turned off the other');
        await page.run(settingSwitch, here, true);
      } finally {
        await page.run(closeSettings);
        await page.run(setDisplay, 'orbis-sync-enabled', '');
        await page.run(setDisplay, 'orbis-multi-device', '');
      }
    },
  },
];
