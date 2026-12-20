// Reading streaks and goals' items on a book's ⋯ menu: a group of its own under Show reading data, while it is on.
//
// Only what acts on the book open in that pane. Opening the reading history view is not here: it covers all your
// reading, not this book, so its way in is the ribbon, as the Library's is. See docs/design/reading-history.md,
// Where it shows.

import type { App, Menu, TFile } from 'obsidian';
import { type EndPointChoice, openFinishBy } from './FinishByModal';
import type { HistoryHub } from './history-hub';
import { t } from './i18n';
import { markBookFinished } from './mark-finished';

/** What the menu's items need from the plugin. */
interface MenuPlugin {
  app: App;
  history: HistoryHub;
  settings: { historyEnabled?: boolean; historyGoalNotices?: boolean; libraryEnabled?: boolean };
}

/**
 * Add **Set a finish-by date…** and **Mark as finished** for `book`, after a separator, while Reading streaks and goals
 * is on. `entries` is the book's contents, for the end point.
 *
 * **Mark as finished only while the Library is off.** With it on, **Set reading status… → Read** does the same and
 * records the date too, and two items for one thing is one too many. Both wear the view's mark, `calendar-clock`: the
 * icon names the system, as the exports' and conversions' do.
 */
export function addHistoryMenuItems(
  menu: Menu,
  plugin: MenuPlugin,
  book: TFile,
  entries: readonly EndPointChoice[]
): void {
  if (plugin.settings.historyEnabled !== true) return;
  menu.addSeparator();
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.set_finish_by'))
      .setIcon('calendar-clock')
      .onClick(() => void openFinishBy(plugin.app, plugin.history, book, entries))
  );
  if (plugin.settings.libraryEnabled) return;
  menu.addItem((item) =>
    item
      .setTitle(t('pane_menu.mark_finished'))
      .setIcon('calendar-clock')
      .onClick(() => void markBookFinished(plugin, book))
  );
}
