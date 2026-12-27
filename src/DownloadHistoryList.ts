// The download history on the book sources page: every book downloaded, below the list of feeds, and what can be done
// with the ones that are checked.
//
// The rules are `sources/download-history.ts`. This draws them, asks before anything goes, and hands downloading again
// back to the page, whose queue and report it uses. See docs/design/book-sources.md, Download history.

import { type App, setIcon, TFile } from 'obsidian';
import { clearDownload, removeDownload, tracesKept } from './book-removal';
import { askToConfirm } from './ConfirmModal';
import { actionButton, actionRow } from './controls';
import { getOrCreateDeviceId } from './device-store';
import { devicesBeforeHistory } from './device-versions';
import { dateWithYear } from './history-format';
import { t } from './i18n';
import { orderWords } from './library/field-order';
import { multiDeviceEnabled } from './multi-device';
import { localDate } from './reading-history';
import type { OrbisPluginSettings } from './settings';
import type { DownloadGroup } from './sources/batch';
import {
  DOWNLOAD_SORTS,
  type DownloadAction,
  type DownloadFilter,
  type DownloadRecord,
  type DownloadRow,
  type DownloadSort,
  downloadFeeds,
  downloadList,
  downloadRow,
  fits,
  shownDownloads,
} from './sources/download-history';
import { readDownloads } from './sources/download-store';

/** What the list needs from the page it is on. */
interface HistoryHost {
  app: App;
  settings(): OrbisPluginSettings;
  log(msg: string): void;
  openBook(path: string): void;
  /** Download these books, with the page's own progress and report. */
  download(groups: DownloadGroup[]): void;
  /** The checked books changed, so the buttons did. */
  checkedChanged(): void;
  /** An action ended: say what went wrong, if anything, and draw the page again. */
  done(problem: string | null): void;
}

const SORT_LABELS = {
  date: 'sources.history_sort_date',
  title: 'sources.history_sort_title',
  author: 'sources.history_sort_author',
  source: 'sources.history_sort_source',
} as const satisfies Record<DownloadSort, string>;

export class DownloadHistoryList {
  private records: DownloadRecord[] = [];
  /** The checked books, by path. */
  private checked = new Set<string>();
  /** What the reader searched for, the feed they chose and the order, kept while the page is open. */
  private readonly filter: DownloadFilter = { query: '', feedId: '', sort: 'date', desc: true };
  /** Where the box is scrolled to, kept through a redraw. */
  private top = 0;
  /** An action is under way, so its buttons don't start a second. */
  private acting = false;

  constructor(private readonly host: HistoryHost) {}

  /** Read the history again. The other devices' downloads are listed while this device uses the vault with them. */
  async load(): Promise<void> {
    this.records = downloadList(await readDownloads(this.host.app, this.host.settings(), multiDeviceEnabled()));
    const paths = new Set(this.records.map((record) => record.path));
    for (const path of this.checked) if (!paths.has(path)) this.checked.delete(path);
  }

  /** Whether a book at this path is listed. */
  lists(path: string): boolean {
    return this.records.some((record) => record.path === path);
  }

  private rows(): DownloadRow[] {
    const { app } = this.host;
    const sources = this.host.settings().bookSources;
    return this.records.map((record) =>
      downloadRow(record, app.vault.getAbstractFileByPath(record.path) instanceof TFile, sources)
    );
  }

  /** The checked books an action is for. **Only the ones showing**, so nothing happens to a book out of sight. */
  private chosen(action: DownloadAction): DownloadRow[] {
    return shownDownloads(this.rows(), this.filter).filter(
      (row) => this.checked.has(row.record.path) && fits(row, action)
    );
  }

  /** Draw the list, or nothing before the first download. */
  render(parent: HTMLElement): void {
    if (!this.records.length) return;
    parent.createDiv({
      cls: 'orbis-library-title orbis-downloads-heading',
      text: t('sources.history_heading'),
      attr: { role: 'heading', 'aria-level': '3' },
    });
    parent.createDiv({ cls: 'orbis-rules-hint', text: t('sources.history_hint') });
    const controls = parent.createDiv({ cls: 'orbis-downloads-controls' });
    const box = parent.createDiv({ cls: 'orbis-downloads orbis-list-box' });
    this.renderControls(controls, () => {
      this.top = 0;
      this.renderRows(box);
      this.host.checkedChanged();
    });
    this.renderRows(box);
    box.addEventListener('scroll', () => {
      this.top = box.scrollTop;
    });
  }

  private renderRows(box: HTMLElement): void {
    box.empty();
    const rows = shownDownloads(this.rows(), this.filter);
    if (rows.length) {
      const list = box.createEl('ul', { cls: 'orbis-downloads-list' });
      for (const row of rows) this.renderRow(list, row);
    } else {
      box.createDiv({ cls: 'orbis-downloads-none', text: t('sources.history_none') });
    }
    box.scrollTop = this.top;
  }

  /** Search, the feed and the order. `changed` draws the rows alone, so the box being typed in stays. */
  private renderControls(parent: HTMLElement, changed: () => void): void {
    const { filter } = this;
    const feeds = downloadFeeds(this.rows());
    if (!feeds.some((feed) => feed.id === filter.feedId)) filter.feedId = '';
    // One book needs no finding. A search that is on keeps its box, or there would be no way to clear it.
    if (this.records.length < 2 && !filter.query) return;
    const search = parent.createEl('input', {
      cls: 'orbis-downloads-search',
      attr: {
        type: 'search',
        placeholder: t('sources.history_search'),
        'aria-label': t('sources.history_search'),
        'data-orbis-focus': 'downloads-search',
      },
    });
    search.value = filter.query;
    search.addEventListener('input', () => {
      filter.query = search.value;
      changed();
    });
    if (feeds.length > 1) {
      const options: [string, string][] = feeds.map(({ id, name }) => [id, name]);
      pick(
        parent,
        'sources.history_source',
        [['', t('sources.history_all_sources')], ...options],
        filter.feedId,
        (id) => {
          filter.feedId = id;
          changed();
        }
      );
    }
    const sorts = DOWNLOAD_SORTS.map((sort): [DownloadSort, string] => [sort, t(SORT_LABELS[sort])]);
    const order = parent.createDiv({ cls: 'orbis-downloads-order' });
    pick(order, 'sources.history_sort', sorts, filter.sort, (sort) => {
      filter.sort = sort;
      // The way round that each is first wanted.
      filter.desc = sort === 'date';
      paintDirection();
      changed();
    });
    const direction = order.createEl('button', {
      cls: 'clickable-icon orbis-sort-direction',
      attr: { 'data-orbis-focus': 'downloads-direction' },
    });
    const paintDirection = (): void => {
      setIcon(direction, filter.desc ? 'arrow-down-wide-narrow' : 'arrow-up-narrow-wide');
      const words = orderWords({ shape: filter.sort === 'date' ? 'dates' : 'text', listed: null });
      const label = t('library_page.sort_direction', { order: t(filter.desc ? words.backward : words.forward) });
      direction.setAttribute('aria-label', label);
    };
    paintDirection();
    direction.addEventListener('click', () => {
      filter.desc = !filter.desc;
      paintDirection();
      changed();
    });
  }

  private renderRow(list: HTMLElement, row: DownloadRow): void {
    const { title, authors, path, downloaded } = row.record;
    const el = list.createEl('li', { cls: 'orbis-downloads-row' });
    const hit = el.createEl('label', { cls: 'orbis-checklist-hit' });
    const check = hit.createEl('input', {
      cls: 'orbis-checklist-check',
      attr: { type: 'checkbox', 'aria-label': title },
    });
    check.checked = this.checked.has(path);
    check.dataset.orbisFocus = `download:${path}`;
    check.addEventListener('change', () => {
      if (check.checked) this.checked.add(path);
      else this.checked.delete(path);
      this.host.checkedChanged();
    });
    const cells = hit.createDiv({ cls: 'orbis-downloads-cells' });
    const book = cells.createDiv({ cls: 'orbis-downloads-book' });
    book.createDiv({ cls: 'orbis-widget-name', text: title });
    if (authors.length) book.createDiv({ cls: 'orbis-widget-meta', text: authors.join(', ') });
    cells.createDiv({ cls: 'orbis-widget-meta', text: row.feed });
    cells.createDiv({ cls: 'orbis-widget-meta', text: downloaded ? dateWithYear(localDate(downloaded)) : '' });
    cells.createDiv({ cls: 'orbis-widget-meta', text: stateText(row) });
    // There with or without its button, so the columns line up from row to row.
    const open = el.createDiv({ cls: 'orbis-downloads-open' });
    if (row.state !== 'here') return;
    actionButton(open, {
      label: t('sources.open'),
      tooltip: t('sources.open_book', { title }),
      key: `open:${path}`,
      onClick: () => this.host.openBook(path),
    });
  }

  /** The buttons for the checked books, each only when it is for at least one of them. `footer` makes their row. */
  renderActions(footer: () => HTMLElement): void {
    const actions = [
      { action: 'remove', label: 'sources.remove_download_n', run: (rows: DownloadRow[]) => this.remove(rows) },
      { action: 'clear', label: 'sources.clear_download_n', run: (rows: DownloadRow[]) => this.clear(rows) },
      { action: 'again', label: 'sources.download_again_n', run: (rows: DownloadRow[]) => this.again(rows) },
    ] as const;
    const offered = actions.map((a) => ({ ...a, rows: this.chosen(a.action) })).filter((a) => a.rows.length);
    if (!offered.length) return;
    const row = actionRow(footer(), { wrap: true });
    for (const { action, label, rows, run } of offered) {
      actionButton(row, {
        label: t(label, { count: String(rows.length) }),
        key: `downloads:${action}`,
        onClick: () => void this.act(() => run(rows)),
      });
    }
  }

  private async act(run: () => Promise<void>): Promise<void> {
    if (this.acting) return;
    this.acting = true;
    try {
      await run();
    } finally {
      this.acting = false;
    }
  }

  private async remove(rows: DownloadRow[]): Promise<void> {
    const many = rows.length > 1;
    const { app } = this.host;
    const { syncDevices, mutedDevices } = this.host.settings();
    const older = devicesBeforeHistory(syncDevices ?? [], getOrCreateDeviceId(app), Date.now(), mutedDevices);
    const sure = await askToConfirm(app, {
      title: many
        ? t('sources.remove_download_many', { count: String(rows.length) })
        : t('sources.remove_download_one'),
      message: [
        multiDeviceEnabled()
          ? t(many ? 'sources.remove_download_synced' : 'sources.remove_download_synced_one')
          : t(many ? 'sources.remove_download_from' : 'sources.remove_download_from_one'),
        t(many ? 'sources.remove_download_keeps' : 'sources.remove_download_keeps_one', {
          button: t('sources.download_again'),
        }),
        ...(older.length ? [t('sources.remove_download_older', { devices: older.join(', ') })] : []),
      ],
      confirmText: t('sources.remove_download'),
    });
    if (sure) await this.each(rows, (path) => removeDownload(this.host.app, this.host.settings(), path));
  }

  private async clear(rows: DownloadRow[]): Promise<void> {
    const { app } = this.host;
    const kept = await Promise.all(rows.map(({ record }) => tracesKept(app, this.host.settings(), record.path)));
    const goes = rows.filter((_, i) => kept[i].data || kept[i].note);
    if (goes.length) {
      const sure = await askToConfirm(app, {
        title: t('sources.clear_download_title'),
        message: [
          ...dataWarning(
            rows.filter((_, i) => kept[i].data),
            rows.length
          ),
          ...(kept.some(({ note }) => note)
            ? [t(rows.length === 1 ? 'sources.clear_download_note_one' : 'sources.clear_download_notes')]
            : []),
          ...this.syncWarning(goes),
        ],
        confirmText: t('sources.clear_download'),
      });
      if (!sure) return;
    }
    const log = (msg: string, extra?: unknown): void =>
      this.host.log(`history: ${msg}${extra ? ` ${JSON.stringify(extra)}` : ''}`);
    await this.each(rows, (path) => clearDownload(app, this.host.settings(), path, log));
  }

  private async again(rows: DownloadRow[]): Promise<void> {
    if (this.syncWarning(rows).length) {
      const sure = await askToConfirm(this.host.app, {
        title: t('sources.download_again_title'),
        message: t('sources.download_again_copies'),
        confirmText: t('sources.download_again'),
        destructive: false,
      });
      if (!sure) return;
    }
    const groups = new Map<string, DownloadGroup>();
    for (const { record, again } of rows) {
      if (typeof again === 'string') continue;
      const group = groups.get(again.source.id) ?? { source: again.source, books: [] };
      groups.set(again.source.id, group);
      const { title, authors, ext, size, path } = record;
      group.books.push({ title, authors, url: again.url, ext, label: '', size, path });
    }
    for (const { record } of rows) this.checked.delete(record.path);
    this.host.download([...groups.values()]);
  }

  /** Said when sync may only be late with a book: it isn't here, and nothing says it was removed. */
  private syncWarning(rows: DownloadRow[]): string[] {
    return multiDeviceEnabled() && rows.some((row) => row.state === 'missing') ? [t('sources.sync_may_bring')] : [];
  }

  /** Do something to each book, one at a time, and say which ones it failed for. */
  private async each(rows: DownloadRow[], run: (path: string) => Promise<boolean>): Promise<void> {
    const failed: string[] = [];
    for (const { record } of rows) {
      try {
        await run(record.path);
        this.checked.delete(record.path);
      } catch (e) {
        this.host.log(`history: ${record.path}: ${e instanceof Error ? e.message : String(e)}`);
        failed.push(record.title);
      }
    }
    await this.load();
    this.host.done(failed.length ? t('sources.history_failed', { titles: failed.join(', ') }) : null);
  }
}

/** A dropdown with no label beside it, named for a screen reader. */
function pick<T extends string>(
  parent: HTMLElement,
  name: 'sources.history_source' | 'sources.history_sort',
  options: readonly [T, string][],
  value: T,
  choose: (value: T) => void
): void {
  const select = parent.createEl('select', {
    cls: 'dropdown',
    attr: { 'aria-label': t(name), 'data-orbis-focus': name },
  });
  for (const [id, text] of options) select.createEl('option', { value: id, text });
  select.value = value;
  select.addEventListener('change', () => choose(select.value as T));
}

/** Whose reading data **Remove from history** removes. Of several books, it says which, or how many. */
function dataWarning(withData: readonly DownloadRow[], selected: number): string[] {
  if (!withData.length) return [];
  const synced = multiDeviceEnabled();
  if (selected === 1) return [t(synced ? 'sources.clear_download_data_synced' : 'sources.clear_download_data')];
  const books =
    withData.length === 1
      ? `“${withData[0].record.title}”`
      : t('sources.clear_download_books', { count: String(withData.length) });
  return [t(synced ? 'sources.clear_download_data_of_synced' : 'sources.clear_download_data_of', { books })];
}

/** Where the book is, and why it can't be downloaded again when it can't. */
function stateText({ state, again }: DownloadRow): string {
  if (state === 'here') return t('sources.state_here');
  const missing = multiDeviceEnabled() ? t('sources.state_not_found') : t('sources.state_missing');
  const where = state === 'removed' ? t('sources.state_removed') : missing;
  if (typeof again !== 'string') return where;
  return `${where}. ${t(again === 'no-feed' ? 'sources.again_no_feed' : 'sources.again_no_address')}`;
}
