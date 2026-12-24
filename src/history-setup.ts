// Reading history's place in the plugin: the hub that adds the rollups up, the reading history view, its commands,
// rest days among them, and the reading lists' notice.
// Kept here so the plugin's own file only creates it and passes the switch on. See
// docs/design/reading-streaks-and-goals.md.

import { Notice, type Plugin, type TFile } from 'obsidian';
import { type EndPointChoice, openFinishBy } from './FinishByModal';
import { HistoryView, openHistoryView } from './HistoryView';
import { HistoryHub } from './history-hub';
import { listsMarkedRead } from './history-lists';
import { t } from './i18n';
import { onMarkedRead } from './library/status';
import { markBookFinished, markedReadInLibrary } from './mark-finished';
import { openRestDays } from './RestDaysModal';
import type { ActiveChapter } from './reader/ReadingHistory';
import { type GoalEntry, localDate } from './reading-history';
import { RIBBON_ICONS } from './ribbon';
import type { LibraryCollection } from './settings';
import { VIEW_TYPE_ORBIS_HISTORY } from './view-types';

/** What reading history needs from the plugin. */
interface HistoryPlugin extends Plugin {
  history: HistoryHub;
  settings: {
    historyEnabled?: boolean;
    historyGoals: GoalEntry[];
    historyGoalNotices?: boolean;
    syncFolder?: string;
    libraryEnabled?: boolean;
    libraryCollections: LibraryCollection[];
  };
}

/** The book open in the active reader, with its contents for the end point. */
interface ActiveBook {
  file: TFile;
  entries: EndPointChoice[];
  chapter: ActiveChapter | null;
}

/** What the notice says after **Mark chapter as read**. */
const CHAPTER_MARK_TEXT = {
  marked: 'history.chapter_marked',
  unmarked: 'history.chapter_unmarked',
  counted: 'history.chapter_counted',
} as const;

/**
 * Create the hub, register the view and the commands. `pendingSec` gives the open books' time not yet written, and
 * `activeBook` the book a finish-by date is set for. The commands are gated on the switch, since a command can't be
 * removed once added.
 */
export function registerHistory(
  plugin: HistoryPlugin,
  pendingSec: (date: string) => number,
  activeBook: () => ActiveBook | null
): HistoryHub {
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
    icon: RIBBON_ICONS.history,
    checkCallback: (checking) => {
      if (plugin.settings.historyEnabled !== true) return false;
      if (!checking) void openHistoryView(plugin.app);
      return true;
    },
  });
  plugin.addCommand({
    id: 'orbis-set-finish-by',
    name: t('command_palette.set_finish_by'),
    checkCallback: (checking) => {
      const book = plugin.settings.historyEnabled === true ? activeBook() : null;
      if (!book) return false;
      if (!checking) void openFinishBy(plugin.app, hub, book.file, book.entries);
      return true;
    },
  });
  plugin.addCommand({
    id: 'orbis-mark-finished',
    name: t('command_palette.mark_finished'),
    checkCallback: (checking) => {
      const book = plugin.settings.historyEnabled === true ? activeBook() : null;
      if (!book) return false;
      if (!checking) void markBookFinished(plugin, book.file, hub);
      return true;
    },
  });
  plugin.addCommand({
    id: 'orbis-mark-chapter-read',
    name: t('command_palette.mark_chapter_read'),
    checkCallback: (checking) => {
      const chapter = plugin.settings.historyEnabled === true ? activeBook()?.chapter : null;
      if (!chapter) return false;
      if (!checking) {
        void chapter.mark().then((done) => {
          if (done) new Notice(t(CHAPTER_MARK_TEXT[done], { chapter: chapter.label }));
        });
      }
      return true;
    },
  });
  plugin.addCommand({
    id: 'orbis-mark-rest-today',
    name: t('command_palette.toggle_rest_today'),
    // Changes only the mark: a weekday chosen under Daily streak rest days stays a rest day with the mark gone. The id
    // is from when it only marked, kept for the hotkeys set on it.
    checkCallback: (checking) => {
      if (plugin.settings.historyEnabled !== true || !hub.ready) return false;
      if (!checking) {
        const today = localDate(Date.now());
        const mark = !hub.restDays().has(today);
        const said = mark ? 'rest_days.today_marked' : 'rest_days.today_unmarked';
        void hub.markRestDays([today], mark).then(() => new Notice(t(said)));
      }
      return true;
    },
  });
  plugin.addCommand({
    id: 'orbis-mark-rest-days',
    name: t('command_palette.mark_rest_days'),
    checkCallback: (checking) => {
      if (plugin.settings.historyEnabled !== true) return false;
      if (!checking) openRestDays(plugin.app, hub);
      return true;
    },
  });
  plugin.register(
    onMarkedRead((notePath, date) => {
      markedReadInLibrary(plugin, hub, notePath, date);
      listsMarkedRead(plugin.app, plugin.settings, notePath, date);
    })
  );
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
