// The entry view shows a recall list entry as it reads, with Go to and Find all to go into the book, and Edit and
// Delete.
//
// What a tap on an entry in the book opens, and what an entry already in the list opens from Look-up, the Recall
// button and the Recall list tab. Read-only, as the note view is, so a click outside closes it: there is nothing in it
// to lose. Changes are made in the entry editor, which Edit opens. See docs/design/look-up-recall-list.md, The entry
// view.

import { Notice } from 'obsidian';
import { actionButton, actionRow } from '../../controls';
import { t } from '../../i18n';
import { hiddenParts } from '../../recall/hidden-words';
import type { RecallEntry } from '../../recall/recall-entry';
import { createOrbisPopup, type OrbisPopupHost } from '../../ui-utils';
import { isDeleteKey } from '../bar-keys';
import { drawDefinitions, field, savedFrom } from './recall-fields';
import { RECALL_GLYPH } from './recall-glyph';

export interface RecallViewHost extends OrbisPopupHost {
  /** The page's colors, which a passage is shown in, so it reads as a piece of the book. */
  readerColors(): { bg: string; fg: string; filter: string };
}

export interface RecallViewDeps {
  /** The name a reader would know a dictionary by, from its id. */
  dictionaryLabel(id: string): string;
  /** Open the entry editor. The view has closed by then. */
  edit(): void;
  /** Ask whether to delete the entry, as the Recall list tab's × asks, and delete it if so. `deleted` runs after. */
  remove(deleted: () => void): void;
  /**
   * Go to where it was saved. Absent, with **Find all**, when the view is opened from the review dialog, which nothing
   * in leaves for the book.
   */
  showInBook?: (cfi: string) => void;
  /**
   * How many times the entry appears in the book. Null for a passage, which is not searched for. The count is null
   * until the book has been searched for it.
   */
  inBook(): { count: number | null } | null;
  /** Call `changed` whenever the book's search finds more. Gives back what stops it. */
  watchInBook(changed: () => void): () => void;
  /** Show every place it appears as book search's results, at the first. Absent as **Go to** is. */
  findAll?: () => void;
  /**
   * The sentence the reader selected the entry in, somewhere other than where it was saved, offered to **Fill in the
   * blank** with its **Add** button. Null when there is none to offer.
   */
  addSentence: { sentence: string; add(): Promise<void> } | null;
  /** The view has closed, however it was closed. */
  closed(): void;
}

/**
 * What the entry lacks before it can be reviewed, in the accent color as the Recall list tab says it. Selecting it
 * opens the editor, as it does there. Edit is the keyboard's way to the same place.
 */
function missing(parent: HTMLElement, text: string, edit: () => void): void {
  const line = parent.createDiv({ cls: 'orbis-recall-missing', text });
  // keyboard-audit-disable-next-line -- the dialog's Edit button is the keyboard path to the same editor
  line.addEventListener('click', edit);
}

/** Open the view of `entry`. Gives back what closes it. */
export function openRecallEntryView(host: RecallViewHost, deps: RecallViewDeps, entry: RecallEntry): () => void {
  let unwatch = (): void => {};
  const { popupEl, close } = createOrbisPopup(host, {
    scrollsInside: true, // the buttons sit outside the scroll region, below
    title: t('recall.view_title'),
    icon: RECALL_GLYPH,
    dismissOnOutsideClick: true,
    // The editor's width on a computer, so Edit puts the editor in the same place, and a long dictionary entry is not a
    // tall, narrow column here either.
    desktopWidth: 'min(680px, 90vw)',
    // No text field, so no keyboard to leave room for. Most of the height, and most of a tablet's width, as the note
    // view has them. It ends above the bottom fifth of the screen, however long the entry, so a tap on the book below
    // always closes it.
    mobileFillHeight: true,
    mobileMaxHeightPct: 0.8,
    mobileWidthPct: 0.92,
    mobileMaxWidth: 640,
    onClose: () => {
      unwatch();
      deps.closed();
    },
  });
  const box = popupEl.createDiv({ cls: 'orbis-popup-scroll orbis-recall-editor' });
  const passage = entry.kind === 'passage';
  /** Close, then go: Edit, Go to and Find all all leave the view. */
  const leave = (go: () => void): void => {
    close();
    go();
  };
  const edit = (): void => leave(() => deps.edit());

  /** A field whose text is the reader's own, kept as they wrote it, line breaks and all. */
  const ownText = (label: string, text: string): void => {
    field(box, label).wrap.createDiv({ cls: 'orbis-recall-own', text });
  };

  if (passage) {
    // The front of the card, then the back: the question, then the passage it asks for.
    const parts = hiddenParts(entry);
    // No question field for a passage reviewed by its hidden words alone.
    if (entry.question || !parts) {
      const q = field(box, t('recall.field_question')).wrap;
      if (entry.question) q.createDiv({ cls: 'orbis-recall-own', text: entry.question });
      else missing(q, t('recall.needs_question'), edit);
    }
    // In the page's colors, with the bar the book shows beside it, so it reads as the piece of the book it is. The
    // words hidden on a Hidden words card are marked.
    const quote = field(box, t('recall.field_passage')).wrap.createDiv({
      cls: 'orbis-note-view-quote orbis-recall-quote',
    });
    for (const part of parts ?? [{ text: entry.text, gap: false }]) {
      if (part.gap) quote.createSpan({ cls: 'orbis-recall-gap-filled', text: part.text });
      else quote.appendText(part.text);
    }
    const { bg, fg, filter } = host.readerColors();
    quote.style.background = bg;
    quote.style.color = fg;
    quote.style.filter = filter;
    if (entry.notes) ownText(t('recall.field_context'), entry.notes);
  } else if (entry.kind === 'card') {
    // A question and answer the reader wrote: the front, then the back.
    ownText(t('recall.field_question'), entry.text);
    const answer = field(box, t('recall.field_answer')).wrap;
    if (entry.notes) answer.createDiv({ cls: 'orbis-recall-own', text: entry.notes });
    else missing(answer, t('recall.needs_answer'), edit);
  } else {
    box.createDiv({ cls: 'orbis-recall-entry-text', text: entry.text });
    // The definitions kept, under the dictionary each came from, then the reader's own. They scroll together on their
    // own, so a long dictionary entry (Webster's runs to a page for a common word) leaves Saved from and Go to in sight
    // below it. On a phone, the count and Find all can still be a short scroll below.
    const def = field(box, t('recall.field_definition')).wrap.createDiv({ cls: 'orbis-recall-view-defs' });
    drawDefinitions(def, entry, (id) => deps.dictionaryLabel(id));
    if (!entry.senses.length && !entry.notes) missing(def, t('recall.needs_definition'), edit);
    // A word saved with a question before words stopped being given one.
    if (entry.question) ownText(t('recall.field_question'), entry.question);
  }

  const { showInBook, findAll } = deps;
  savedFrom(box, entry, showInBook && (() => leave(() => showInBook(entry.source.cfiRange))));

  // Every place it appears, as one sentence. A word not searched for yet says so, and the count replaces it once the
  // search ends.
  if (deps.inBook()) {
    const row = box.createDiv({ cls: 'orbis-recall-field' }).createDiv({ cls: 'orbis-recall-source-row' });
    // Drawn again only when the count changes, so a focused Find all is not taken away.
    let shown: number | null | undefined;
    const paintInBook = (): void => {
      const count = deps.inBook()?.count ?? null;
      if (count === shown) return;
      shown = count;
      row.empty();
      const line =
        count === null
          ? t('recall.in_book_searching')
          : count === 0
            ? t('recall.in_book_none')
            : count === 1
              ? t('recall.in_book_once')
              : t('recall.in_book_times', { n: String(count) });
      row.createSpan({ text: line });
      // One place is the sentence above, so stepping through places starts at two.
      if (findAll && count !== null && count > 1) {
        row.createEl('button', { text: t('recall.find_all') }).addEventListener('click', () => {
          leave(() => findAll());
        });
      }
    };
    paintInBook();
    unwatch = deps.watchInBook(paintInBook);
  }

  // **This sentence**: the sentence the reader selected the word in, here, for Fill in the blank to use too. Quoted as
  // Saved from's sentence is, since both are the book's. **Add** under it, since the heading says what is added. A
  // screen reader hears the button without the heading, so its name is *Add this sentence*. Once added, **Added** takes
  // the button's place, in the accent color, as Look-up's Recall entry is once added, so it is not read as more of the
  // sentence.
  const offered = deps.addSentence;
  if (offered) {
    const wrap = field(box, t('recall.field_this_sentence')).wrap;
    wrap.createDiv({ cls: 'orbis-recall-sentence', text: offered.sentence });
    const row = wrap.createDiv({ cls: 'orbis-recall-source-row' });
    const add = row.createEl('button', { text: t('action.add') });
    add.setAttribute('aria-label', t('recall.add_sentence_label'));
    add.addEventListener('click', () => {
      add.disabled = true;
      offered.add().then(
        () => {
          row.empty();
          row.createSpan({ cls: 'orbis-recall-added', text: t('recall.sentence_added') });
        },
        () => {
          add.disabled = false;
          new Notice(t('recall.save_failed'));
        }
      );
    });
  }

  // Delete at the start of the row, apart from Edit, as the editor has it. Delete or Backspace is the same button,
  // as in the note view: there is no text field here for either key to edit.
  const btns = actionRow(popupEl, { placement: 'footer', wrap: true });
  actionButton(btns, {
    label: t('action.delete'),
    destructive: true,
    onClick: () => deps.remove(() => close()),
  }).addClass('orbis-action-aside');
  const editBtn = btns.createEl('button', { cls: 'mod-cta', text: t('recall.edit') });
  editBtn.addEventListener('click', edit);
  popupEl.addEventListener('keydown', (e) => {
    if (!isDeleteKey(e)) return;
    e.preventDefault();
    deps.remove(() => close());
  });
  // Edit takes focus, so Enter edits, as the note view's pencil does. Deferred, since the dialog takes focus itself as
  // it opens.
  window.setTimeout(() => editBtn.focus(), 0);
  return close;
}
