// The recall list's commands. See docs/design/look-up-recall-list.md, Commands.

import { Notice } from 'obsidian';
import { t } from '../i18n';
import type OrbisReaderPlugin from '../main';

export function registerRecallCommands(plugin: OrbisReaderPlugin): void {
  /**
   * **Add selection to recall list** does what the Look-up dialog's button does, from the keyboard and without the
   * dialog.
   *
   * Offered whenever a book is open, as the other selection commands are (`palette-commands.ts`). Opening the palette
   * takes the keyboard out of the book, and a command hidden then would be hidden exactly when its notice is the
   * useful answer.
   */
  plugin.addCommand({
    id: 'orbis-add-selection-to-recall-list',
    name: t('command_palette.add_selection_to_recall_list'),
    checkCallback: (checking) => {
      const view = plugin.getActiveView();
      if (!view) return false;
      if (!checking && !view.addSelectionToRecall()) new Notice(t('notices.select_a_passage_first'));
      return true;
    },
  });

  // As each of the Navigator's other tabs has a command of its own.
  plugin.addCommand({
    id: 'orbis-open-recall-list-tab',
    name: t('command_palette.open_recall_list_tab'),
    checkCallback: (checking) => {
      const view = plugin.getActiveView();
      if (!view) return false;
      if (!checking) view.openPanel('recall');
      return true;
    },
  });
}
