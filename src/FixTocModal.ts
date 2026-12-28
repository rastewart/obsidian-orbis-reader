// The Fix table of contents dialog: the chapters found in the book's text, to check before they're used. See
// docs/design/table-of-contents-repair.md.

import type { App } from 'obsidian';
import { actionButton, actionRow, type PickListHeader, pickList, pickListHeader, pickRow } from './controls';
import type { FoundEntry } from './find-toc';
import { t } from './i18n';
import { OrbisModal } from './OrbisModal';
import { setBusy } from './ui-utils';

/** What was found, for the reader to check. */
interface TocToCheck {
  entries: readonly FoundEntry[];
  /** How many entries the book's own table of contents has. */
  own: number;
  /** How many names in the book's own table of contents weren't found. */
  unplaced: number;
  /** How far into the book an entry is, from 0 to 1. */
  placeOf(entry: FoundEntry): number;
}

export class FixTocModal extends OrbisModal {
  private readonly kept = new Set<FoundEntry>();
  private readonly boxes = new Map<FoundEntry, HTMLInputElement>();
  private header: PickListHeader | null = null;
  private fix: HTMLButtonElement | null = null;
  private cancel: HTMLButtonElement | null = null;
  private fixing = false;

  /** `onFix` closes the dialog once the book has its new table of contents. If it can't, it says false. */
  constructor(
    app: App,
    private readonly found: TocToCheck,
    private readonly onFix: (kept: ReadonlySet<FoundEntry>) => Promise<boolean>
  ) {
    super(app, { fullScreenOnMobile: true });
  }

  protected dialogTitle(): string {
    return t('fix_toc.title');
  }

  protected renderDialog(): void {
    const { contentEl } = this;
    this.modalEl.addClass('orbis-fix-toc');
    const intro = contentEl.createEl('p', { cls: 'setting-item-description' });
    const { own, unplaced } = this.found;
    if (unplaced) {
      contentEl.createEl('p', {
        cls: 'setting-item-description',
        text: t(unplaced === 1 ? 'fix_toc.unplaced_one' : 'fix_toc.unplaced', { n: String(unplaced) }),
      });
    }
    this.header = pickListHeader(contentEl, {
      label: t('fix_toc.entries'),
      count: () => ({ selected: this.kept.size, total: this.boxes.size }),
      onSelectAll: () => this.setAll(true),
      onClear: () => this.setAll(false),
    });
    this.drawRows(pickList(contentEl, { plain: true }), this.found.entries, 0);
    intro.setText(t(own ? 'fix_toc.found_and_own' : 'fix_toc.found', { n: String(this.boxes.size), own: String(own) }));
    const row = actionRow(this.footer());
    this.cancel = actionButton(row, { label: t('action.cancel'), onClick: () => this.close() });
    this.fix = actionButton(row, { label: t('fix_toc.fix'), cta: true, onClick: () => void this.run() });
    this.sync();
  }

  private async run(): Promise<void> {
    if (!this.kept.size || this.fixing) return;
    this.setFixing(true);
    let fixed = false;
    try {
      fixed = await this.onFix(this.kept);
    } finally {
      if (!fixed) this.setFixing(false);
    }
  }

  private setFixing(on: boolean): void {
    this.fixing = on;
    if (this.cancel) this.cancel.disabled = on;
    if (!this.fix) return;
    this.fix.setText(t(on ? 'fix_toc.fixing' : 'fix_toc.fix'));
    setBusy(this.fix, on); // not disabled, which would take the keyboard off it
  }

  private drawRows(list: HTMLElement, entries: readonly FoundEntry[], depth: number): void {
    for (const entry of entries) {
      this.kept.add(entry);
      const { hit, check } = pickRow(list, {
        label: entry.label,
        note: t('fix_toc.place', { pct: String(Math.floor(this.found.placeOf(entry) * 100)) }),
        checked: true,
        onChange: (on) => {
          if (on) this.kept.add(entry);
          else this.kept.delete(entry);
          this.sync();
        },
      });
      hit.setCssProps({ '--orbis-fix-toc-indent': `${depth * 16}px` });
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
    if (this.fix) this.fix.disabled = !this.kept.size;
  }
}
