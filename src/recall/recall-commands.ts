// The recall list's commands. See docs/design/look-up-recall-list.md, Commands.

import { Notice } from 'obsidian';
import { t } from '../i18n';
import type OrbisReaderPlugin from '../main';
import { recallShown, setRecallShown } from '../reader/recall/RecallMarks';

export function registerRecallCommands(plugin: OrbisReaderPlugin): void {
  /**
   * The open book, while the recall list is turned on. Every command here asks this, so none is offered while it is
   * off: a command cannot be removed once added, so each hides itself, as the Library's do.
   */
  const bookView = () => (plugin.settings.recallEnabled === true ? plugin.getActiveView() : null);

  /**
   * **Add or edit recall entry for selection** does what the Look-up dialog's button does, from the keyboard and
   * without the dialog. It adds the selection, or opens its entry when it is already in the list, and opens the editor
   * when no dictionary has it. The id is the command's first name, kept so a hotkey set for it still works.
   *
   * Offered whenever a book is open, as the other selection commands are (`palette-commands.ts`). Opening the palette
   * takes the keyboard out of the book, and a command hidden then would be hidden exactly when its notice is the
   * useful answer.
   */
  plugin.addCommand({
    id: 'orbis-add-selection-to-recall-list',
    name: t('command_palette.add_or_edit_recall_entry'),
    checkCallback: (checking) => {
      const view = bookView();
      if (!view) return false;
      if (!checking && !view.addSelectionToRecall()) new Notice(t('notices.select_a_passage_first'));
      return true;
    },
  });

  // **New recall entry**: an entry made from scratch, at the page the reader is on, as the Recall list tab's New entry
  // makes. Offered whenever a book is open.
  plugin.addCommand({
    id: 'orbis-new-recall-entry',
    name: t('command_palette.new_recall_entry'),
    checkCallback: (checking) => {
      const view = bookView();
      if (!view) return false;
      if (!checking) view.recallList.newEntry();
      return true;
    },
  });

  // The switch the Recall list tab's checkbox and the Reading behavior page flip. For every book on this device.
  plugin.addCommand({
    id: 'orbis-toggle-recall-entries',
    name: t('command_palette.toggle_recall_entries'),
    checkCallback: (checking) => {
      if (!bookView()) return false;
      if (!checking) setRecallShown(plugin.app, !recallShown(plugin.app));
      return true;
    },
  });

  // Offered when the open book has an entry with a card, due or not, as a review can be of every entry or the ones the
  // reader chooses. It opens on the same start page as the Recall list tab's Review button.
  plugin.addCommand({
    id: 'orbis-review-book-recall-list',
    name: t('command_palette.review_book_recall_list'),
    checkCallback: (checking) => {
      const view = bookView();
      if (!view || !view.recallList.canReview()) return false;
      if (!checking) void view.recallList.review();
      return true;
    },
  });

  // **Export recall list**: the book's entries as a note for the Spaced Repetition plugin. Offered when the open book
  // has an entry, as Save annotations as PDF is when it has marks.
  plugin.addCommand({
    id: 'orbis-export-recall-list',
    name: t('command_palette.export_recall_list'),
    checkCallback: (checking) => {
      const view = bookView();
      if (!view || !view.recallList.hasEntries()) return false;
      if (!checking) void view.recallList.exportList();
      return true;
    },
  });

  // As each of the Navigator's other tabs has a command of its own.
  plugin.addCommand({
    id: 'orbis-open-recall-list-tab',
    name: t('command_palette.open_recall_list_tab'),
    checkCallback: (checking) => {
      const view = bookView();
      if (!view) return false;
      if (!checking) view.openPanel('recall');
      return true;
    },
  });
}
