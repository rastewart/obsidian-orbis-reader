// Reading history's place in the plugin: the hub that adds the rollups up, the reading history view and its command.
// Kept here so the plugin's own file only creates it and passes the switch on. See docs/design/reading-history.md.

import type { Plugin } from 'obsidian';
import { HistoryView, openHistoryView } from './HistoryView';
import { HistoryHub } from './history-hub';
import { t } from './i18n';
import type { GoalEntry } from './reading-history';
import { VIEW_TYPE_ORBIS_HISTORY } from './view-types';

/** What reading history needs from the plugin. */
interface HistoryPlugin extends Plugin {
  history: HistoryHub;
  settings: { historyEnabled?: boolean; historyGoals: GoalEntry[]; historyGoalNotices?: boolean };
}

/**
 * Create the hub, register the view and the command. `pendingSec` gives the open books' time not yet written. The
 * command is gated on the switch, since a command can't be removed once added.
 */
export function registerHistory(plugin: HistoryPlugin, pendingSec: (date: string) => number): HistoryHub {
  const hub = new HistoryHub({
    app: plugin.app,
    // A getter, since the settings object is replaced when they load again.
    get settings() {
      return plugin.settings;
    },
    pendingSec,
    onVault: (name, fn) => plugin.registerEvent(plugin.app.vault.on(name as 'modify', fn)),
  });
  plugin.register(() => hub.dispose());
  plugin.registerView(VIEW_TYPE_ORBIS_HISTORY, (leaf) => new HistoryView(leaf, plugin));
  plugin.addCommand({
    id: 'orbis-open-reading-history',
    name: t('command_palette.open_reading_history'),
    checkCallback: (checking) => {
      if (plugin.settings.historyEnabled !== true) return false;
      if (!checking) void openHistoryView(plugin.app);
      return true;
    },
  });
  // The hub itself, not `plugin.history`: with the layout already ready this runs before the hub is returned.
  plugin.app.workspace.onLayoutReady(() => {
    hub.start();
    applyHistorySwitch(plugin, hub);
  });
  return hub;
}

/** The switch changed, or settings arrived: read the totals or forget them, and close the view when it is off. */
export function applyHistorySwitch(plugin: HistoryPlugin, hub = plugin.history): void {
  const on = plugin.settings.historyEnabled === true;
  hub.setEnabled(on);
  if (!on) for (const leaf of plugin.app.workspace.getLeavesOfType(VIEW_TYPE_ORBIS_HISTORY)) leaf.detach();
}
