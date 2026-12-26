// The Mark as finished dialog, from a book's reading data: a date, and either the whole book or the chapters checked.
// One date for all of them. The two are separate records, so marking the book marks no chapter, and marking every
// chapter doesn't finish the book. See docs/design/reading-streaks-and-goals.md, Marking from the reading data.

import { type App, Setting } from 'obsidian';
import { type ChapterCount, countedNear } from './chapters-read';
import type { ChapterChoice } from './closed-chapters';
import {
  actionButton,
  actionRow,
  asDateField,
  choiceGroup,
  type PickListHeader,
  pickList,
  pickListHeader,
  pickRow,
} from './controls';
import { fullDateLabel } from './finish-by';
import { t } from './i18n';
import { OrbisModal } from './OrbisModal';
import { localDate } from './reading-history';

/** What was marked: the date, and the chapters by their `href`, or null for the whole book. */
type OnMark = (date: string, chapters: string[] | null) => void;

/** How and when a chapter counted: read, by itself, or marked by hand. */
const countNote = (count: ChapterCount): string =>
  t(count.marked ? 'mark_finished.marked_on' : 'mark_finished.read_on', { date: fullDateLabel(count.date) });

export class MarkFinishedModal extends OrbisModal {
  private readonly today = localDate(Date.now());
  private date = this.today;
  private what: 'book' | 'chapters' = 'book';
  private readonly checked = new Set<string>();
  private listEl: HTMLElement | null = null;
  /** The checkbox of each chapter shown, by its `href`. */
  private readonly boxes = new Map<string, HTMLInputElement>();
  private header: PickListHeader | null = null;
  private save: HTMLButtonElement | null = null;

  constructor(
    app: App,
    private readonly chapters: readonly ChapterChoice[],
    /** Every time each chapter counted, so one that counted close to the date can't be marked twice. */
    private readonly counts: ReadonlyMap<string, readonly ChapterCount[]>,
    private readonly onMark: OnMark
  ) {
    super(app, { compact: true });
  }

  protected dialogTitle(): string {
    return t('history.mark_finished');
  }

  protected renderDialog(): void {
    const { contentEl } = this;
    new Setting(contentEl)
      .setName(t('mark_finished.date'))
      .setDesc(t('mark_finished.date_desc'))
      .addText((text) => {
        asDateField(text);
        text.inputEl.max = this.today;
        text.setValue(this.date);
        text.onChange((v) => {
          this.date = v;
          this.drawList();
        });
      });
    choiceGroup(contentEl, {
      name: 'orbis-mark-finished-what',
      options: [
        { value: 'book', label: t('mark_finished.whole_book'), desc: t('mark_finished.whole_book_desc') },
        { value: 'chapters', label: t('mark_finished.chapters'), desc: t('mark_finished.chapters_desc') },
      ],
      value: this.what,
      onPick: (value) => {
        this.what = value;
        this.drawList();
      },
    });
    this.listEl = contentEl.createDiv();
    const row = actionRow(this.footer());
    actionButton(row, { label: t('action.cancel'), onClick: () => this.close() });
    this.save = actionButton(row, {
      label: t('action.save'),
      cta: true,
      onClick: () => {
        if (!this.valid()) return;
        this.close();
        this.onMark(this.date, this.what === 'book' ? null : this.selected());
      },
    });
    this.drawList();
  }

  /** The chapters, while they're what is being marked. One that counted within 7 days of the date says when. */
  private drawList(): void {
    const el = this.listEl;
    if (!el) return;
    const top = el.querySelector('.orbis-checklist')?.scrollTop ?? 0;
    el.empty();
    this.header = null;
    this.boxes.clear();
    if (this.what === 'chapters') {
      if (this.chapters.length) this.drawChapters(el, top);
      else el.createEl('p', { cls: 'setting-item-description', text: t('mark_finished.no_chapters') });
    }
    this.sync();
  }

  private drawChapters(el: HTMLElement, top: number): void {
    // In place, not drawn again, or the button selected would go and take the keyboard's place with it.
    const setAll = (on: boolean) => {
      for (const [href, box] of this.boxes) {
        box.checked = on && !box.disabled;
        if (box.checked) this.checked.add(href);
        else this.checked.delete(href);
      }
      this.sync();
    };
    this.header = pickListHeader(el, {
      label: t('mark_finished.chapters'),
      count: () => ({ selected: this.selected().length, total: this.chapters.length }),
      onSelectAll: () => setAll(true),
      onClear: () => setAll(false),
    });
    const list = pickList(el, { plain: true });
    for (const c of this.chapters) {
      const near = this.near(c.href);
      const { check } = pickRow(list, {
        label: c.label,
        note: near ? countNote(near) : undefined,
        checked: !near && this.checked.has(c.href),
        disabled: near !== null,
        onChange: (on) => {
          if (on) this.checked.add(c.href);
          else this.checked.delete(c.href);
          this.sync();
        },
      });
      this.boxes.set(c.href, check);
    }
    list.scrollTop = top;
  }

  private near(href: string): ChapterCount | null {
    return this.dated() ? countedNear(this.counts.get(href), this.date) : null;
  }

  /** The chapters checked that can count on the date, in the book's order. */
  private selected(): string[] {
    return this.chapters.map((c) => c.href).filter((href) => this.checked.has(href) && !this.near(href));
  }

  /** A date up to today, as the date field gives it. */
  private dated(): boolean {
    return /^\d{4}-\d{2}-\d{2}$/.test(this.date) && this.date <= this.today;
  }

  private valid(): boolean {
    return this.dated() && (this.what === 'book' || this.selected().length > 0);
  }

  private sync(): void {
    this.header?.sync();
    if (this.save) this.save.disabled = !this.valid();
  }
}
