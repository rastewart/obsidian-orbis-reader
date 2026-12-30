// The Scrolled mode button on the toolbar and in the ⋯ menu, and *Toggle scrolled mode*: they go between Paged mode and
// Scrolled mode, which is otherwise a list on the Layout tab of the display style bar.
//
// It's highlighted in Scrolled mode, not named after the other mode: a button whose name changes says what it does and
// not what is on.

import { Notice } from 'obsidian';
import { t } from '../i18n';
import { setSvgIcon } from '../ui-utils';
import type { ReaderContext } from './ReaderContext';
import { SCROLLED_MODE_GLYPH } from './toolbar-icons';

export class ScrolledModeButton {
  private button: HTMLButtonElement | null = null;

  /** `save` keeps the mode, for every book on this device, and has the open ones follow. */
  constructor(
    private readonly ctx: Pick<ReaderContext, 'flow' | 'foliateView'>,
    private readonly save: (flow: 'paginated' | 'scrolled') => void
  ) {}

  get toolbarButton(): HTMLButtonElement | null {
    return this.button;
  }

  buildToolbarButton(container: HTMLElement): void {
    this.button = container.createEl('button', { cls: 'orbis-ctrl-btn' });
    this.button.setAttribute('aria-label', t('display_menu.scrolled_mode'));
    setSvgIcon(this.button, SCROLLED_MODE_GLYPH);
    this.button.addEventListener('click', () => this.toggle());
    this.refresh();
  }

  /** A fixed-layout book, such as a comic, has pages only. */
  private hasMode(): boolean {
    const renderer = this.ctx.foliateView?.renderer;
    return !renderer || renderer.scrolled !== undefined;
  }

  toggle(): void {
    if (!this.hasMode()) {
      new Notice(t('reader.no_scrolled_mode'));
      return;
    }
    this.save(this.ctx.flow === 'scrolled' ? 'paginated' : 'scrolled');
  }

  /** The mode was set, or the book opened. */
  refresh(): void {
    this.button?.toggleClass('is-active', this.ctx.flow === 'scrolled' && this.hasMode());
  }
}
