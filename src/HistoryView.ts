// The reading history view: the panel in a tab of its own, which can be moved to a sidebar. Needs no Library.
//
// Opened by the command Open reading history, offered while the switch is on, and closed when it goes off. Repaints
// when the totals move, and only when what it shows would change. See docs/design/reading-history.md.

import { ItemView, TFile, type WorkspaceLeaf } from 'obsidian';
import type { HistoryHub } from './history-hub';
import { livePanel } from './history-panel';
import { t } from './i18n';
import { openBookForReading } from './OrbisReaderView';
import type { GoalEntry } from './reading-history';
import { VIEW_TYPE_ORBIS_HISTORY } from './view-types';

/** What the view needs from the plugin. */
interface HistoryViewPlugin {
  history: HistoryHub;
  settings: { historyGoals: GoalEntry[] };
}

export class HistoryView extends ItemView {
  private refreshPanel: ((force?: boolean) => void) | null = null;

  constructor(
    leaf: WorkspaceLeaf,
    private readonly plugin: HistoryViewPlugin
  ) {
    super(leaf);
  }

  getViewType(): string {
    return VIEW_TYPE_ORBIS_HISTORY;
  }

  getDisplayText(): string {
    return t('history.view_title');
  }

  getIcon(): string {
    return 'calendar-clock';
  }

  async onOpen(): Promise<void> {
    this.contentEl.empty();
    const plugin = this.plugin;
    this.refreshPanel = livePanel(this.contentEl.createDiv({ cls: 'orbis-history-panel' }), {
      hub: plugin.history,
      // A getter, since the settings object is replaced when they load again.
      get goals() {
        return plugin.settings.historyGoals;
      },
      openBook: (path: string) => void openHistoryBook(this.app, path),
    });
    this.register(plugin.history.onChange(() => this.refresh()));
    this.refresh(true);
  }

  /** Draw the panel again if what it shows has changed. */
  refresh(force = false): void {
    this.refreshPanel?.(force);
  }
}

/** Open a book from the panel's recent list. */
export async function openHistoryBook(app: import('obsidian').App, path: string): Promise<void> {
  const file = app.vault.getAbstractFileByPath(path);
  if (file instanceof TFile) await openBookForReading(app, file);
}

/** Open the reading history view, or bring the open one forward. */
export async function openHistoryView(app: import('obsidian').App): Promise<void> {
  const existing = app.workspace.getLeavesOfType(VIEW_TYPE_ORBIS_HISTORY);
  if (existing.length > 0) {
    await app.workspace.revealLeaf(existing[0]);
    return;
  }
  const leaf = app.workspace.getLeaf(true);
  await leaf.setViewState({ type: VIEW_TYPE_ORBIS_HISTORY, active: true });
  await app.workspace.revealLeaf(leaf);
}
