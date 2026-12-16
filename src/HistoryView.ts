// The reading history view: the panel in a tab of its own, which can be moved to a sidebar. Needs no Library.
//
// Opened by the command Open reading history, offered while the switch is on, and closed when it goes off. Repaints
// when the totals move, and only when what it shows would change. See docs/design/reading-history.md.

import { ItemView, TFile, type WorkspaceLeaf } from 'obsidian';
import type { HistoryHub } from './history-hub';
import { panelKey, renderHistoryPanel } from './history-panel';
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
  private body: HTMLElement | null = null;
  private shownKey = '';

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
    this.body = this.contentEl.createDiv({ cls: 'orbis-history-panel' });
    this.register(this.plugin.history.onChange(() => this.refresh()));
    this.refresh(true);
  }

  /**
   * Draw the panel again if what it shows has changed. The keyboard stays on the book it was on, since the buttons
   * are drawn new each time.
   */
  refresh(force = false): void {
    const body = this.body;
    if (!body) return;
    const host = {
      hub: this.plugin.history,
      goals: this.plugin.settings.historyGoals,
      openBook: (path: string) => void this.openBook(path),
    };
    const key = panelKey(host);
    if (!force && key === this.shownKey) return;
    this.shownKey = key;
    const active = body.ownerDocument.activeElement;
    const focusKey = active?.instanceOf(HTMLElement) && body.contains(active) ? active.dataset.orbisFocus : undefined;
    renderHistoryPanel(body, host);
    if (focusKey) body.querySelector<HTMLElement>(`[data-orbis-focus="${CSS.escape(focusKey)}"]`)?.focus();
  }

  private async openBook(path: string): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await openBookForReading(this.app, file);
  }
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
