// The Orbis menu: a short dialog that opens the Library, book sources, reading history or Orbis's settings.
//
// For a phone on Obsidian 1.16, whose bottom bar holds commands and no ribbon menu: one button there reaches what the
// ribbon has. A dialog rather than a menu at the button, since a command isn't told where it was run from. See
// docs/design/library.md, Where it lives.

import { type App, setIcon } from 'obsidian';
import { deviceSetting } from './device-settings';
import { openHistoryView } from './HistoryView';
import { t } from './i18n';
import type { TranslationKey } from './i18n/en';
import { openLibraryView } from './LibraryView';
import type OrbisReaderPlugin from './main';
import { OrbisModal } from './OrbisModal';
import { ORBIS_MENU_ROWS, type OrbisMenuRow, rowsOffered } from './orbis-menu';
import { openSettingsPage } from './settings-nav';

const LABELS: Record<OrbisMenuRow, TranslationKey> = {
  library: 'orbis_menu.library',
  bookSources: 'orbis_menu.book_sources',
  history: 'orbis_menu.reading_history',
  settings: 'orbis_menu.settings',
};

class OrbisMenuModal extends OrbisModal {
  constructor(
    app: App,
    private readonly plugin: OrbisReaderPlugin
  ) {
    super(app);
  }

  protected dialogTitle(): string {
    return t('orbis_menu.title');
  }

  protected renderDialog(): void {
    const { settings } = this.plugin;
    const rows = rowsOffered({
      library: settings.libraryEnabled,
      bookSources: deviceSetting('bookSourcesEnabled'),
      history: settings.historyEnabled === true,
    });
    const list = this.contentEl.createDiv({ cls: 'orbis-menu-rows' });
    const buttons = rows.map((id) => {
      const btn = list.createEl('button', { cls: 'orbis-menu-row' });
      setIcon(btn.createSpan({ cls: 'orbis-menu-row-icon', attr: { 'aria-hidden': 'true' } }), ORBIS_MENU_ROWS[id]);
      btn.createSpan({ text: t(LABELS[id]) });
      btn.addEventListener('click', () => {
        // Closed first, so what opens isn't under this dialog.
        this.close();
        this.go(id);
      });
      return btn;
    });
    // Up and Down move between the rows, as in Obsidian's own menus. Tab does too.
    list.addEventListener('keydown', (e) => {
      const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
      const at = buttons.indexOf(list.ownerDocument.activeElement as HTMLButtonElement);
      if (!step || at < 0) return;
      e.preventDefault();
      buttons[(at + step + buttons.length) % buttons.length].focus();
    });
  }

  private go(id: OrbisMenuRow): void {
    if (id === 'library') void openLibraryView(this.plugin);
    else if (id === 'bookSources') this.plugin.openBookSources();
    else if (id === 'history') void openHistoryView(this.app);
    else openSettingsPage(this.app, this.plugin.manifest.id);
  }
}

export function openOrbisMenu(plugin: OrbisReaderPlugin): void {
  new OrbisMenuModal(plugin.app, plugin).open();
}
