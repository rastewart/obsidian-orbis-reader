// The Build table of contents dialog: the chapters found in the book's text, to check before they're used. See
// docs/design/build-table-of-contents.md.

import type { App } from 'obsidian';
import type { FoundEntry } from './build-toc';
import { actionButton, actionRow, type PickListHeader, pickList, pickListHeader, pickRow } from './controls';
import { t } from './i18n';
import { OrbisModal } from './OrbisModal';

/** What was found, for the reader to check. */
interface TocToCheck {
  entries: readonly FoundEntry[];
  /** How many names in the book's own table of contents weren't found. */
  unplaced: number;
  /** How far into the book an entry is, from 0 to 1. */
  placeOf(entry: FoundEntry): number;
}

export class BuildTocModal extends OrbisModal {
  private readonly kept = new Set<FoundEntry>();
  private readonly boxes = new Map<FoundEntry, HTMLInputElement>();
  private header: PickListHeader | null = null;
  private build: HTMLButtonElement | null = null;

  constructor(
    app: App,
    private readonly found: TocToCheck,
    private readonly onBuild: (kept: ReadonlySet<FoundEntry>) => void
  ) {
    super(app, { fullScreenOnMobile: true });
  }

  protected dialogTitle(): string {
    return t('build_toc.title');
  }

  protected renderDialog(): void {
    const { contentEl } = this;
    this.modalEl.addClass('orbis-build-toc');
    const intro = contentEl.createEl('p', { cls: 'setting-item-description' });
    const { unplaced } = this.found;
    this.header = pickListHeader(contentEl, {
      label: t('build_toc.chapters'),
      count: () => ({ selected: this.kept.size, total: this.boxes.size }),
      onSelectAll: () => this.setAll(true),
      onClear: () => this.setAll(false),
    });
    this.drawRows(pickList(contentEl, { plain: true }), this.found.entries, 0);
    intro.setText(t('build_toc.found', { n: String(this.boxes.size) }));
    if (unplaced) {
      contentEl.createEl('p', {
        cls: 'setting-item-description',
        text: t(unplaced === 1 ? 'build_toc.unplaced_one' : 'build_toc.unplaced', { n: String(unplaced) }),
      });
    }
    const row = actionRow(this.footer());
    actionButton(row, { label: t('action.cancel'), onClick: () => this.close() });
    this.build = actionButton(row, {
      label: t('build_toc.build'),
      cta: true,
      onClick: () => {
        if (!this.kept.size) return;
        this.close();
        this.onBuild(this.kept);
      },
    });
    this.sync();
  }

  private drawRows(list: HTMLElement, entries: readonly FoundEntry[], depth: number): void {
    for (const entry of entries) {
      this.kept.add(entry);
      const { hit, check } = pickRow(list, {
        label: entry.label,
        note: t('build_toc.place', { pct: String(Math.floor(this.found.placeOf(entry) * 100)) }),
        checked: true,
        onChange: (on) => {
          if (on) this.kept.add(entry);
          else this.kept.delete(entry);
          this.sync();
        },
      });
      hit.setCssProps({ '--orbis-build-toc-indent': `${depth * 16}px` });
      this.boxes.set(entry, check);
      this.drawRows(list, entry.subitems, depth + 1);
    }
  }

  private setAll(on: boolean): void {
    for (const [entry, box] of this.boxes) {
      box.checked = on;
      if (on) this.kept.add(entry);
      else this.kept.delete(entry);
    }
    this.sync();
  }

  private sync(): void {
    this.header?.sync();
    if (this.build) this.build.disabled = !this.kept.size;
  }
}
