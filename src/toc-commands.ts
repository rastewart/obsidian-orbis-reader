// The two commands for a book's table of contents. See docs/design/build-table-of-contents.md.

import { t } from './i18n';
import type OrbisReaderPlugin from './main';

export function addTocCommands(plugin: OrbisReaderPlugin): void {
  plugin.addCommand({
    id: 'orbis-build-table-of-contents',
    name: t('command_palette.build_table_of_contents'),
    checkCallback: (checking) => {
      const toc = plugin.getActiveView()?.bookContents;
      if (!toc?.canBuild) return false;
      if (!checking) void toc.build();
      return true;
    },
  });

  plugin.addCommand({
    id: 'orbis-restore-original-table-of-contents',
    name: t('contents_tab.restore'),
    checkCallback: (checking) => {
      const toc = plugin.getActiveView()?.bookContents;
      if (!toc?.canRestore) return false;
      if (!checking) void toc.restore();
      return true;
    },
  });
}
