// The two commands for a book's table of contents. See docs/design/table-of-contents-repair.md.

import { t } from './i18n';
import type OrbisReaderPlugin from './main';

export function addTocCommands(plugin: OrbisReaderPlugin): void {
  plugin.addCommand({
    id: 'orbis-fix-table-of-contents',
    name: t('command_palette.fix_table_of_contents'),
    checkCallback: (checking) => {
      const toc = plugin.getActiveView()?.bookContents;
      if (!toc?.canFix) return false;
      if (!checking) void toc.fix();
      return true;
    },
  });

  plugin.addCommand({
    id: 'orbis-restore-original-table-of-contents',
    name: t('command_palette.restore_original_table_of_contents'),
    checkCallback: (checking) => {
      const toc = plugin.getActiveView()?.bookContents;
      if (!toc?.canRestore) return false;
      if (!checking) void toc.restore();
      return true;
    },
  });
}
