// The Go to bar: a page number, a location, a percentage or a CFI, typed and gone to.
//
// Built once into the overlay container (alongside the search bar), shown and hidden by `open` / `close`. Two rows: a
// "Go to:" label, the **Page** / **Location** dropdown (a book with page numbers only), the field, Go and close; and a
// hint line under them, which says what the number is or shows an error on bad input. The parsing is pure
// (`parseGoToInput`); the page half is in docs/design/page-numbers.md.

import { Notice } from 'obsidian';
import { deviceSetting } from '../device-settings';
import { pageNumberOf, parseGoToInput } from '../goto-parser';
import { t } from '../i18n';
import { setSvgIcon } from '../ui-utils';
import type { BookPages } from './BookPages';
import { pageDestination } from './page-index';
import type { ReaderContext } from './ReaderContext';
import { SecondaryBar, type SecondaryBarRegistry } from './SecondaryBar';
import { GO_TO_GLYPH } from './toolbar-icons';

/** What the bar asks of the reader. */
export interface GoToHost {
  readonly bookPages: BookPages;
  getTotalLocs(): number | null;
  closePanel(): void;
  /** Go to relocates the book, and the audio player follows: precisely to a CFI, to the page top otherwise. */
  markUserNavigation(targetCfi?: string): void;
  navigateToCfi(cfi: string): boolean;
  goToFraction(frac: number): boolean;
  navigateToLoc(loc: number): boolean;
  goToDestination(destination: string | number): void;
  focusReader(): void;
}

export class GoToBar {
  private bar: SecondaryBar | null = null;
  /** Its button on the main toolbar, hidden until the reader turns it on. `ToolbarOverflow` puts it in its place. */
  toolbarButton: HTMLElement | null = null;
  private input: HTMLInputElement | null = null;
  private hint: HTMLElement | null = null;
  /** **Page** or **Location**, shown only for a book with page numbers — see `open`. */
  private kind: HTMLSelectElement | null = null;

  constructor(
    private readonly ctx: ReaderContext,
    private readonly registry: SecondaryBarRegistry,
    private readonly host: GoToHost
  ) {}

  build(container: HTMLElement, toolbar: HTMLElement): void {
    const button = toolbar.createEl('button', { cls: 'orbis-ctrl-btn', attr: { 'data-orbis-opens': 'go-to' } });
    button.setAttribute('aria-label', t('go_to.go_to_location'));
    setSvgIcon(button, GO_TO_GLYPH);
    button.addEventListener('click', () => (this.isOpen() ? this.close() : this.open()));
    this.toolbarButton = button;

    this.bar = new SecondaryBar(this.ctx, this.registry, {
      cls: 'orbis-goto-bar',
      onOpen: () => button.addClass('is-active'),
      onClose: () => {
        button.removeClass('is-active');
        if (this.input) this.input.value = '';
        this.resetHint();
      },
    });
    const bar = this.bar.build(container);

    const row = bar.createDiv({ cls: 'orbis-goto-bar-row' });
    row.createSpan({ cls: 'orbis-goto-bar-label', text: t('go_to.go_to_label') });
    // What the number is, in a book with page numbers: a page of the printed edition, or a location. Written out, as
    // the Stats tab writes them: the bar has the room. See docs/design/page-numbers.md.
    const kind = row.createEl('select', { cls: 'dropdown orbis-goto-bar-kind' });
    kind.createEl('option', { value: 'page', text: t('go_to.page') });
    kind.createEl('option', { value: 'location', text: t('go_to.location') });
    kind.setAttribute('aria-label', t('go_to.kind'));
    kind.toggle(false);
    kind.addEventListener('change', () => {
      this.resetHint();
      this.input?.focus();
    });
    this.kind = kind;
    const input = row.createEl('input', { type: 'text', cls: 'orbis-goto-bar-input' });
    input.placeholder = t('go_to.location_or_pct');
    this.input = input;
    this.bar.registerInput(input); // mobile keyboard-lock
    const goBtn = row.createEl('button', { cls: 'orbis-search-go', text: t('go_to.go') });
    const closeBtn = row.createEl('button', { cls: 'orbis-ctrl-btn orbis-sb-close', text: '×' });
    closeBtn.setAttribute('aria-label', t('action.cancel'));

    this.hint = bar.createEl('p', {
      cls: 'orbis-goto-bar-hint',
      text: t('go_to.location_disclaimer'),
    });

    input.addEventListener('input', () => this.resetHint());
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        this.submit();
      } else if (e.key === 'Escape') {
        this.close();
      }
    });
    goBtn.addEventListener('click', () => this.submit());
    closeBtn.addEventListener('click', () => this.close());
  }

  isOpen(): boolean {
    return this.bar?.isOpen() ?? false;
  }

  open(): void {
    if (!this.bar) return;
    this.host.closePanel();
    this.bar.open(); // closes the other secondary bars via the registry
    // The dropdown, for a book with page numbers only, opening on the setting's choice: Page for Both.
    if (this.kind) {
      this.kind.toggle(this.host.bookPages.has);
      this.kind.value = deviceSetting('pageNumbersOrLocations') === 'locations' ? 'location' : 'page';
    }
    this.resetHint();
    if (this.input) {
      this.input.value = '';
      // Plain focus (no preventScroll) — with preventScroll the reader host went
      // blank/black when the Android keyboard opened.
      window.setTimeout(() => this.input?.focus(), 50);
    }
  }

  close(): void {
    this.bar?.close();
  }

  dispose(): void {
    this.bar?.dispose();
    this.bar = null;
    this.toolbarButton = null;
    this.input = null;
    this.hint = null;
    this.kind = null;
  }

  /** Whether the number in the bar is a page number: the book has them, and **Page** is chosen. */
  private goingToPage(): boolean {
    return this.host.bookPages.has && this.kind?.value === 'page';
  }

  /**
   * The hint under the field, and the field's example. A page goes exactly where it begins, so the disclaimer about
   * locations shows with **Location** only; with **Page**, the hint says which pages the book has.
   */
  private resetHint(): void {
    if (!this.hint) return;
    const pages = this.host.bookPages.list;
    if (this.goingToPage() && pages.length) {
      this.hint.textContent = t('go_to.page_range', { first: pages[0].label, last: pages[pages.length - 1].label });
      if (this.input) this.input.placeholder = t('go_to.page_or_pct');
    } else {
      this.hint.textContent = t('go_to.location_disclaimer');
      if (this.input) this.input.placeholder = t('go_to.location_or_pct');
    }
    this.hint.removeClass('is-error');
  }

  private showError(message: string): void {
    if (!this.hint) return;
    this.hint.textContent = message;
    this.hint.addClass('is-error');
  }

  private submit(): void {
    if (!this.input) return;
    const totalLocs = this.host.getTotalLocs();
    const pages = this.goingToPage() ? this.host.bookPages.list : null;
    const result = parseGoToInput(
      this.input.value,
      totalLocs,
      pages?.map((p) => p.label)
    );
    if (!result.valid) {
      if (result.error === 'empty') return;
      if (result.error === 'pct_out_of_range') this.showError(t('go_to.pct_out_of_range'));
      else if (result.error === 'no_such_page' && pages?.length)
        this.showError(
          t('go_to.no_such_page', {
            page: pageNumberOf(this.input.value),
            first: pages[0].label,
            last: pages[pages.length - 1].label,
          })
        );
      else this.showError(t('go_to.enter_valid_location', { total: String(totalLocs ?? '...') }));
      return;
    }
    if (result.page !== undefined && pages) {
      // Exactly where the page begins: its CFI, or the file it opens.
      const destination = pageDestination(pages[result.page].cfi);
      this.host.markUserNavigation(typeof destination === 'string' ? destination : undefined);
      this.host.goToDestination(destination);
    } else {
      const target = result.target;
      // Go To relocates the book → the audio player follows. A CFI target is precise (seek the
      // player to that sentence); a loc/% is coarse → page top.
      this.host.markUserNavigation(target.startsWith('epubcfi(') ? target : undefined);
      if (target.startsWith('epubcfi(')) {
        this.host.navigateToCfi(target);
      } else if (target.endsWith('%')) {
        const pct = parseInt(target.slice(0, -1).trim(), 10);
        this.host.goToFraction(pct / 100);
      } else if (!this.host.navigateToLoc(parseInt(target, 10))) {
        new Notice(t('notices.locations_not_ready'));
        return;
      }
    }
    this.close();
    // Same reason as the panels: the bar is a way of getting somewhere, so the keyboard belongs on the book once
    // it has. Only on success — a rejected location leaves the field focused so it can be corrected.
    this.host.focusReader();
  }
}
