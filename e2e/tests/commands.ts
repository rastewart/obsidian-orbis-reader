// Every command the palette offers with a book open runs without an error.
//
// A command that opens a dialog has it closed, as a person would. A toggle runs twice, so it leaves things as it
// found them. Run last: a command can change a setting, and the other tests start from the defaults.

import { bookInFront, openBook, orbisCommands, runCommand, setDeviceValue, setPluginSetting } from '../in-page';
import { dismissDialogs, type E2eTest, expect } from '../runner';

const BOOK = 'fixtures/annotation-workhorse.epub';

/** Commands left out, and why. Each reaches past the test window, or undoes the setup the others rely on. */
const SKIP: Record<string, string> = {
  'orbis-reader:orbis-toggle-full-screen-audio-player': 'starts reading the book aloud',
  'orbis-reader:orbis-play-or-pause-listening': 'starts reading the book aloud',
  'orbis-reader:orbis-download-test-fixtures': 'downloads over the network',
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The icon each command carries, by the end of its id. */
function commandIcons(ids: string[]): (string | undefined)[] {
  const app = (window as unknown as { app: { commands: { commands: Record<string, { icon?: string }> } } }).app;
  return ids.map((id) => app.commands.commands[`orbis-reader:${id}`]?.icon);
}

/** Opens the Orbis menu and answers its rows and whether each has its icon drawn. Selects the one named, if any. */
async function orbisMenu(select?: string): Promise<{ rows: string[]; icons: number; focused: string }> {
  const app = (window as unknown as { app: { commands: { executeCommandById(id: string): boolean } } }).app;
  app.commands.executeCommandById('orbis-reader:orbis-open-menu');
  await new Promise((r) => setTimeout(r, 600));
  const rows = [...document.querySelectorAll<HTMLElement>('.orbis-menu-row')];
  const shown = {
    rows: rows.map((row) => row.textContent ?? ''),
    icons: rows.filter((row) => row.querySelector('svg')).length,
    focused: document.activeElement?.textContent ?? '',
  };
  if (select) rows.find((row) => row.textContent === select)?.click();
  await new Promise((r) => setTimeout(r, 800));
  return shown;
}

/** Whether a view of this type is in front, and whether the menu has gone. */
function inFront(type: string): boolean {
  const app = (window as unknown as { app: { workspace: { activeLeaf?: { view: { getViewType(): string } } } } }).app;
  return app.workspace.activeLeaf?.view.getViewType() === type && !document.querySelector('.orbis-menu-row');
}

/** Whether Obsidian's settings are open at Orbis's tab. Closes them. */
function orbisSettingsOpen(): boolean {
  const { setting } = (window as unknown as { app: { setting: { activeTab?: { id: string }; close(): void } } }).app;
  const open = setting.activeTab?.id === 'orbis-reader';
  setting.close();
  return open;
}

export const commandTests: E2eTest[] = [
  {
    name: 'the Orbis menu lists what is turned on and opens it, with the settings always there',
    timeoutMs: 60_000,
    async run({ page }) {
      await page.run(setPluginSetting, 'libraryEnabled', false);
      await page.run(setPluginSetting, 'historyEnabled', false);
      await page.run(setDeviceValue, 'bookSourcesEnabled', false);
      const off = await page.run(orbisMenu, 'Orbis settings');
      expect(off.rows.join() === 'Orbis settings', `with everything off: ${JSON.stringify(off)}`);
      expect(await page.run(orbisSettingsOpen), 'Orbis settings did not open the settings');

      await page.run(setPluginSetting, 'librarySetupDone', true);
      await page.run(setPluginSetting, 'libraryEnabled', true);
      await page.run(setPluginSetting, 'historyEnabled', true);
      await page.run(setDeviceValue, 'bookSourcesEnabled', true);
      const all = await page.run(orbisMenu, 'Library');
      const want = 'Library,Book sources,Reading history,Orbis settings';
      expect(all.rows.join() === want && all.icons === 4, `with everything on: ${JSON.stringify(all)}`);
      expect(all.focused === 'Library', `the keyboard starts on "${all.focused}"`);
      expect(await page.run(inFront, 'orbis-library'), 'Library did not open the Library');
      await page.run(orbisMenu, 'Book sources');
      expect(await page.run(inFront, 'orbis-sources'), 'Book sources did not open the book sources page');
      await page.run(orbisMenu, 'Reading history');
      expect(await page.run(inFront, 'orbis-history'), 'Reading history did not open the reading history view');
      await page.run(setDeviceValue, 'bookSourcesEnabled', false);
    },
  },
  {
    // A phone's bottom bar draws a command with no icon as a question mark.
    name: 'the commands that stand in for a ribbon button have its icon',
    async run({ page }) {
      const ids = [
        'orbis-open-menu',
        'orbis-open-the-library',
        'orbis-browse-book-sources',
        'orbis-open-reading-history',
      ];
      const icons = await page.run(commandIcons, ids);
      expect(
        icons.join() === 'orbis-menu,library,download-cloud,calendar-clock',
        `the icons are ${JSON.stringify(icons)}`
      );
    },
  },
  {
    name: 'every command runs without an error',
    timeoutMs: 300_000,
    async run({ page }) {
      await page.run(openBook, BOOK, 30_000);
      await dismissDialogs(page);
      const commands = await page.run(orbisCommands);
      expect(commands.length > 40, `the palette offers only ${commands.length} Orbis commands with a book open`);
      const failed: string[] = [];
      for (const command of commands) {
        if (SKIP[command.id]) continue;
        const times = /toggle/i.test(command.id) ? 2 : 1;
        for (let i = 0; i < times; i++) {
          await page.run(runCommand, command.id);
          // Long enough for what a command starts without waiting on (a save, a dialog's contents) to report.
          await sleep(500);
          await dismissDialogs(page);
        }
        const errors = page.takeErrors();
        if (errors.length) failed.push(`${command.name}: ${errors.map((e) => e.text.split('\n')[0]).join(' / ')}`);
        // A command can open another view in front of the book, and the next one is offered with the book in front.
        await page.run(bookInFront, BOOK);
      }
      expect(!failed.length, `${failed.length} command(s) reported an error\n  ${failed.join('\n  ')}`);
    },
  },
];
