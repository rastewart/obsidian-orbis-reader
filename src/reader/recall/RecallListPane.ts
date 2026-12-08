// The Navigator's Recall list tab: the open book's entries, words and phrases in one section and passages in another.
//
// Drawn here and driven by `RecallController`, which holds the list and redraws the tab when it changes. Sections,
// chapter headers and rows are the Annotations tab's (`saved-sections.ts`), so the two tabs look alike and the panel's
// arrow keys walk both. See docs/design/look-up-recall-list.md, Finding the recall list.

import { setIcon } from 'obsidian';
import { t } from '../../i18n';
import { hiddenIndexes } from '../../recall/hidden-words';
import type { RecallEntry } from '../../recall/recall-entry';
import type { RecallStatus } from '../../recall/schedule';
import type { RecallState } from '../../sync/recall';
import type { TocItemLike } from '../../toc-utils';
import { onActivate } from '../../ui-utils';
import { chapterGrouped, savedSection } from '../saved-sections';
import { rowStatus } from './review-status';

/** What a row shows and does, given by the controller. */
export interface RecallListActions {
  /** How many times the entry appears in the book, or null for a passage and until it has been searched for. */
  timesFound(entry: RecallEntry): number | null;
  /** Where the entry stands in review, or null when it has nothing to ask. */
  status(entry: RecallEntry): RecallStatus | null;
  /** Open the entry view. */
  open(entry: RecallEntry): void;
  /** Open the entry editor, to add what the entry lacks. */
  finish(entry: RecallEntry): void;
  showInBook(entry: RecallEntry): void;
  remove(entry: RecallEntry): void;
  /** How many entries are due for review now. */
  due: number;
  /** Open the review dialog, on its start page. */
  review(): void;
  /** Open the editor for a new entry made from scratch, at the page the reader is on. */
  newEntry(): void;
  /** The book's contents, which name the chapter headers. */
  toc: readonly TocItemLike[];
  /** Is the section under `key` collapsed? Kept by the caller, as the Annotations tab keeps its own. */
  collapsed(key: RecallSectionKey): boolean;
  /** Open or close the section under `key`, and draw the tab again. */
  toggle(key: RecallSectionKey): void;
  /** Are the entries shown in the book's text, on this device? */
  shown: boolean;
  setShown(on: boolean): void;
}

/** The tab's sections, in their order. */
export const RECALL_SECTIONS = ['terms', 'passages', 'cards'] as const;
export type RecallSectionKey = (typeof RECALL_SECTIONS)[number];

/** A section's title. */
export function sectionTitle(key: RecallSectionKey): string {
  if (key === 'terms') return t('recall.section_terms');
  return key === 'passages' ? t('recall.section_passages') : t('recall.section_cards');
}

/** How much of a long entry or line a row shows. */
const ROW_CHARS = 100;

export function clip(text: string): string {
  return text.length > ROW_CHARS ? `${text.slice(0, ROW_CHARS)}…` : text;
}

/**
 * The entries by section: words and phrases, passages, then questions and answers the reader wrote. **Apart, not one
 * list**, since a word is reviewed by its definition, a passage by its question and a question by its answer, and they
 * read differently down a list.
 */
export function bySection(entries: readonly RecallEntry[]): Record<RecallSectionKey, RecallEntry[]> {
  return {
    terms: entries.filter((e) => e.kind === 'term'),
    passages: entries.filter((e) => e.kind === 'passage'),
    cards: entries.filter((e) => e.kind === 'card'),
  };
}

/**
 * The line under an entry: its question for a passage, or how many words are hidden when it has none, or its first
 * definition for a word. When it has none of them, what it lacks, since without it the entry is not reviewed.
 */
export function rowDetail(entry: RecallEntry): { text: string; missing: boolean } {
  if (entry.kind === 'card') {
    const answer = entry.notes?.trim();
    return answer ? { text: answer, missing: false } : { text: t('recall.needs_answer'), missing: true };
  }
  if (entry.kind === 'passage') {
    if (entry.question) return { text: entry.question, missing: false };
    const hidden = hiddenIndexes(entry).length;
    if (hidden) {
      const text = hidden === 1 ? t('recall.hidden_one') : t('recall.hidden_count', { n: String(hidden) });
      return { text, missing: false };
    }
    return { text: t('recall.needs_question'), missing: true };
  }
  const first = entry.senses[0];
  if (first) return { text: first.pos ? `${first.pos} · ${first.text}` : first.text, missing: false };
  if (entry.notes) return { text: entry.notes, missing: false };
  return { text: t('recall.needs_definition'), missing: true };
}

/** Draw the tab into `pane`, replacing what was there. */
export function renderRecallList(pane: HTMLElement, state: RecallState, actions: RecallListActions): void {
  pane.empty();
  // The switch, at the top where the reader looks for it among the entries. The command and the setting are the same
  // switch.
  const show = pane.createEl('label', { cls: 'orbis-recall-show' });
  const box = show.createEl('input', { type: 'checkbox' });
  box.checked = actions.shown;
  box.addEventListener('change', () => actions.setShown(box.checked));
  show.createSpan({ text: t('recall.show_in_book') });

  /** **New entry**, made from scratch at the page the reader is on, at the end of the row above the entries. */
  const newButton = (row: HTMLElement): void => {
    const btn = row.createEl('button', { cls: 'orbis-recall-new', text: t('recall.new_entry') });
    btn.addEventListener('click', () => actions.newEntry());
  };

  // An empty list says how to start one, and offers New entry. Once there is an entry, the sections show, as the
  // Annotations tab's do.
  if (!state.entries.length) {
    pane.createDiv({ cls: 'orbis-saved-empty', text: t('recall.list_empty') });
    newButton(pane.createDiv({ cls: 'orbis-recall-review-row' }));
    return;
  }

  // **Review**, above the entries, with how many are due. Never disabled, since a review can be of every entry or the
  // ones the reader chooses, due or not. The dialog opens on a page to choose which. New entry at the other end.
  const reviewRow = pane.createDiv({ cls: 'orbis-recall-review-row' });
  const reviewBtn = reviewRow.createEl('button', { cls: 'mod-cta', text: t('recall.review') });
  reviewBtn.addEventListener('click', () => actions.review());
  reviewRow.createSpan({
    cls: 'orbis-recall-review-due',
    text: actions.due ? t('recall.review_due', { n: String(actions.due) }) : t('recall.review_none_due'),
  });
  newButton(reviewRow);

  const sections = bySection(state.entries);
  for (const key of RECALL_SECTIONS) {
    const entries = sections[key];
    // Questions and answers only once there is one: most lists are of the book's own words.
    if (key === 'cards' && !entries.length) continue;
    const section = {
      title: sectionTitle(key),
      count: entries.length,
      collapsed: actions.collapsed(key),
      toggle: () => actions.toggle(key),
    };
    savedSection(pane, section, (el) => {
      // In the order they appear in the book, under the chapter each was saved in.
      const placeOf = (e: RecallEntry) => ({
        cfi: e.source.cfiRange,
        chapter: e.source.chapter,
        chapterHref: e.source.chapterHref,
      });
      chapterGrouped(el, entries, actions.toc, placeOf, (container, entry) => renderRow(container, entry, actions));
    });
  }
}

/** What an entry's lines show beyond the entry: how often it appears, where it stands, and what its lacking line does. */
export interface EntryLines {
  /** How many times it appears in the book, or null when that is not known. */
  times: number | null;
  /** Where it stands in review, or null when it has no card. */
  status: RecallStatus | null;
  /** What the entry lacks opens the editor to add it. Without this it only says so. */
  finish?: () => void;
}

/**
 * An entry row's lines: the entry, with how often it appears; where it stands in review; and its definition, question
 * or answer. The Recall list tab's rows and the reading data's (`OrbisDataView.ts`) draw them here, so they read alike.
 */
export function drawEntryLines(main: HTMLElement, entry: RecallEntry, spec: EntryLines): void {
  const label = main.createDiv({ cls: 'orbis-saved-item-label', text: clip(entry.text) });
  // How often it appears, beside it, once the book has been searched. Nothing for none: the entry editor says so.
  const times = spec.times;
  if (times) {
    label.createSpan({
      cls: 'orbis-recall-times',
      text: times === 1 ? t('recall.found_once') : t('recall.found_times', { n: String(times) }),
    });
  }
  // Where it stands in review, on a line of its own so it never wraps into the entry's text: New, or when it is due,
  // in the accent once it is.
  const status = spec.status;
  if (status) {
    const due = status.lastDaysAgo !== null && status.dueIn <= 0;
    main.createDiv({ cls: due ? 'orbis-recall-status is-due' : 'orbis-recall-status', text: rowStatus(status) });
  }
  const detail = rowDetail(entry);
  const line = main.createDiv({
    cls: detail.missing ? 'orbis-recall-missing' : 'orbis-saved-item-excerpt',
    text: clip(detail.text),
  });
  // What the entry lacks opens the editor to add it: the one time a reader is in the list to finish an entry. From the
  // keyboard, Open and then the view's Edit reach the same editor.
  const finish = spec.finish;
  if (detail.missing && finish) {
    // keyboard-audit-disable-next-line -- the row's Open, then the view's Edit, is the keyboard path to the same editor; a second stop per row adds nothing
    line.addEventListener('click', (e) => {
      e.stopPropagation();
      finish();
    });
  }
}

/** One entry's row: its text, how often it appears, and its definition or question, with Open and Delete. */
function renderRow(container: HTMLElement, entry: RecallEntry, actions: RecallListActions): void {
  const row = container.createDiv({ cls: 'orbis-saved-item' });
  const main = row.createDiv({ cls: 'orbis-saved-item-main' });
  drawEntryLines(main, entry, {
    times: actions.timesFound(entry),
    status: actions.status(entry),
    finish: () => actions.finish(entry),
  });

  // The entry view, with Find all and Edit. The row itself goes to where it was saved.
  const open = row.createEl('button', { cls: 'orbis-saved-del orbis-recall-edit' });
  setIcon(open, 'info');
  open.setAttribute('aria-label', t('recall.open_entry_tip'));
  open.addEventListener('click', (e) => {
    e.stopPropagation();
    actions.open(entry);
  });
  const del = row.createEl('button', { cls: 'orbis-saved-del', text: '×' });
  del.setAttribute('aria-label', t('action.delete'));
  del.addEventListener('click', (e) => {
    e.stopPropagation();
    actions.remove(entry);
  });
  // The row goes to where the entry was saved, as every other Navigator tab's rows go to their place. A recall entry
  // may have no mark in the book to open it from, so Open opens it here. No `aria-label` on the row, which Obsidian
  // would show as a tooltip. The row's text names it.
  onActivate(row, () => actions.showInBook(entry));
}
