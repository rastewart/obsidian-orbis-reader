// A review of a book's recall list. A start page chooses what to review, **Due today**, **All entries** or the
// entries the reader selects in **Select entries**. Then one card at a time, its front, then its back once turned,
// answered **Forgot**, **Hard**, **Got it** or **Easy**, or skipped. The start page comes back at the end, so another
// review can follow.
//
// A dialog over the book, as the entry view is. Nothing in it leaves for the book: **Show in context** shows the
// paragraph over the card. Closing it keeps what was answered. See docs/design/look-up-recall-list.md, Reviewing when
// the reader likes.

import { Platform, setIcon } from 'obsidian';
import { actionButton, actionRow, pickListHeader } from '../../controls';
import { t } from '../../i18n';
import { type BlankSentence, blankFor, blankParts } from '../../recall/blank-sentences';
import {
  type BlankPart,
  type CardRules,
  cardsFor,
  dueEntries,
  nextCard,
  reviewOrder,
  sentencesFor,
  withoutEntry,
} from '../../recall/cards';
import { type ChoiceOptions, choiceOptions } from '../../recall/choice';
import { hiddenParts } from '../../recall/hidden-words';
import type { RecallCard, RecallEntry, RecallResult, RecallReview, RecallSet } from '../../recall/recall-entry';
import { daysAfter, type RecallStatus, statusOf } from '../../recall/schedule';
import type { TocItemLike } from '../../toc-utils';
import { createOrbisPopup, topmostPopupEl } from '../../ui-utils';
import { chapterGrouped } from '../saved-sections';
import type { EntryContext } from './entry-context';
import type { RecallViewHost } from './RecallEntryView';
import { bySection, RECALL_SECTIONS, sectionTitle } from './RecallListPane';
import { CARD_NAMES, drawDefinitions, field, hintFor, labelEl } from './recall-fields';
import { RECALL_GLYPH } from './recall-glyph';
import { backIn, statusLines } from './review-status';
import { drawSelectEntryRow, selectEntryFocusKey } from './select-entry-row';

/**
 * One card of the review: the entry, which of its cards it shows, where the entry stood as the review began, for
 * **Fill in the blank** the sentence it shows, and for **Choice** its meanings and the one the reader picked.
 */
interface ReviewCard {
  entry: RecallEntry;
  card: RecallCard;
  status: RecallStatus;
  sentence?: BlankSentence;
  choice?: ChoiceOptions;
  picked?: number;
  /** The answer given to it in this review, taken back when the reader goes back to it. */
  given?: RecallReview;
}

export interface RecallReviewDeps {
  /** The book's entries, and every review of them so far. */
  entries: readonly RecallEntry[];
  reviews: readonly RecallReview[];
  /** What decides each entry's cards: the kinds the settings allow, and the sentences **Fill in the blank** may use. */
  rules: CardRules;
  /** The start page's **Shuffle all the cards**, a setting for every book, and keeping it. */
  shuffleAll: boolean;
  setShuffleAll(on: boolean): void;
  /** The book's contents, which name the chapters in the Select entries list. */
  toc: readonly TocItemLike[];
  /** The name a reader would know a dictionary by, from its id. */
  dictionaryLabel(id: string): string;
  /**
   * Keep the answers given. Called at the end of each review, and when the dialog is closed in the middle of one, with
   * the answers not yet kept. Not called when there are none.
   */
  save(answers: RecallReview[]): void;
  /** The ids of the entries last selected in **Select entries** for this book, on this device, and keeping them. */
  lastSelected(): readonly string[];
  setLastSelected(ids: readonly string[]): void;
  /** The book's paragraph around an entry, for **Show in context**. Null when it cannot be read. */
  context(cfi: string): Promise<EntryContext | null>;
  /** The sets the reader saved for this book, in the order they were made, each a choice on the start page. */
  sets: readonly RecallSet[];
  /** An id for a new set. */
  newSetId(): string;
  /** Save a set, made or changed. Gives back the book's sets as they now are. */
  saveSet(set: RecallSet): Promise<readonly RecallSet[]>;
  /** Delete a set, after asking. Gives back the book's sets, or null when the reader said no. Its entries are kept. */
  deleteSet(set: RecallSet): Promise<readonly RecallSet[] | null>;
  /**
   * Open the entry view over the dialog, without **Go to** or **Find all**, which would leave it. `changed` runs after
   * the entry is edited or deleted, from the view or the editor its Edit opens, with the book's entries and sets.
   */
  openEntry(
    entry: RecallEntry,
    changed: (now: { entries: readonly RecallEntry[]; sets: readonly RecallSet[] }) => void
  ): void;
  /** Saving or deleting a set failed. */
  failed(err: unknown): void;
}

/** The answers, in the order of the keys 1 to 4 that give them. */
const RESULTS: readonly RecallResult[] = ['again', 'hard', 'good', 'easy'];

/** What each answer's button says. */
const RESULT_LABELS: Record<RecallResult, Parameters<typeof t>[0]> = {
  again: 'recall.review_again',
  hard: 'recall.review_hard',
  good: 'recall.review_good',
  easy: 'recall.review_easy',
};

/** Text with gaps, as a **Blank** card's sentence or a **Hidden words** card's passage: empty, or filled and marked. */
function drawParts(line: HTMLElement, parts: readonly BlankPart[], filled: boolean): void {
  for (const part of parts) {
    if (!part.gap) line.appendText(part.text);
    else if (filled) line.createSpan({ cls: 'orbis-recall-gap-filled', text: part.text });
    else line.createSpan({ cls: 'orbis-recall-gap', text: '______' });
  }
}

/** A **Blank** card's sentence: the gaps empty on the front, filled and marked on the back. */
function drawSentence(parent: HTMLElement, parts: readonly BlankPart[], filled: boolean): void {
  drawParts(parent.createDiv({ cls: 'orbis-recall-card-sentence' }), parts, filled);
}

/**
 * The key that presses a button, shown after its name, on a computer only, since a phone has no keys to press. Drawn by
 * styles.css from the attribute, so it is not part of the button's name: a screen reader has `aria-keyshortcuts`.
 */
function keyHint(btn: HTMLElement, key: string): void {
  if (!Platform.isMobile) btn.setAttribute('data-orbis-key', key);
}

/** "1 entry" or "4 entries". */
function entriesCount(n: number): string {
  return n === 1 ? t('recall.entries_one') : t('recall.entries_count', { n: String(n) });
}

/** What the Select entries list keeps when it is drawn again after an entry changed: see `paintChoose`. */
interface KeptList {
  checked: ReadonlySet<string>;
  name: string;
  scrollTop: number;
  /** The entry whose view it was, whose ⓘ the keyboard goes back to. */
  id: string;
}

/** Open the review dialog on its start page. Gives back what closes it. */
export function openRecallReview(host: RecallViewHost, deps: RecallReviewDeps): () => void {
  /** The book's saved sets, replaced by what each save or delete gives back. */
  let sets: readonly RecallSet[] = deps.sets;
  /** The book's entries, replaced after one is edited or deleted from Select entries. */
  let entries: readonly RecallEntry[] = deps.entries;
  /** Every review so far, this dialog's answers included, so the start page and each card see them before they save. */
  const reviews: RecallReview[] = [...deps.reviews];
  /** The answers not yet given to `save`. */
  let unsaved: RecallReview[] = [];
  const keep = (): void => {
    if (!unsaved.length) return;
    const answers = unsaved;
    unsaved = [];
    deps.save(answers);
  };
  const { popupEl, close } = createOrbisPopup(host, {
    scrollsInside: true, // the answers sit outside the scroll region, below
    title: t('recall.review_title'),
    icon: RECALL_GLYPH,
    // A stray click would end the review. The × and Escape close it, keeping what was answered.
    dismissOnOutsideClick: false,
    // Large, to read a card by: a landscape card on a computer (styles.css), and the whole of a phone's screen. A tap
    // outside does not close it, so it needs no book showing below, as the entry view does.
    desktopWidth: 'min(900px, 90vw)',
    lockMobileHeights: false,
    mobileFillHeight: true,
    mobileFillAvailable: true,
    mobileWidthPct: 1,
    mobileMaxWidth: 900,
    onClose: keep,
  });
  popupEl.addClass('orbis-recall-review-popup');
  // How far through, and where the entry stands, above the card and outside its scroll, so a long card scrolls under
  // it.
  const top = popupEl.createDiv({ cls: 'orbis-recall-review-top' });
  // Announced as it changes, so a screen reader reads the front, then the back once it is turned.
  const box = popupEl.createDiv({ cls: 'orbis-popup-scroll orbis-recall-review', attr: { 'aria-live': 'polite' } });
  const footer = actionRow(popupEl, { placement: 'footer', wrap: true });
  const label = (id: string): string => deps.dictionaryLabel(id);
  const { rules } = deps;
  let shuffleAll = deps.shuffleAll;
  /** The entries that can be reviewed, those with a card to show. */
  const reviewableNow = (): RecallEntry[] => entries.filter((e) => cardsFor(e, rules).length > 0);
  let reviewable = reviewableNow();

  /** The review under way: its cards, how far through, whether the card is turned, and how many were answered. */
  let cards: ReviewCard[] = [];
  let index = 0;
  let turned = false;
  let answered = 0;
  /** Is a card showing, rather than the start page or the Select entries list? Only then do the keys answer. */
  let reviewing = false;

  const clear = (): void => {
    top.empty();
    box.empty();
    footer.empty();
  };

  const focusLater = (el: HTMLElement): void => {
    // Deferred, as the dialog takes focus itself as it opens.
    window.setTimeout(() => el.focus(), 0);
  };

  /**
   * Focus `el` once this dialog is on top again: after the entry editor over it has closed, whose own hand-back finds
   * the button that opened it gone, and which hands the keyboard elsewhere a moment after it closes. Every 50 ms, for
   * two seconds at most, until this dialog is on top, then again for a quarter of a second while the keyboard is
   * outside it, or on the dialog itself, where that hand-back leaves it. Timers, not animation frames, which a window
   * in the background does not run.
   */
  const focusOnTop = (el: HTMLElement): void => {
    let tries = 40;
    let onTop = 0;
    const claim = (): void => {
      if (!el.isConnected) return;
      if (topmostPopupEl() !== popupEl) {
        if (--tries > 0) window.setTimeout(claim, 50);
        return;
      }
      const now = el.ownerDocument.activeElement;
      if (now === popupEl || !popupEl.contains(now)) el.focus();
      if (++onTop < 6) window.setTimeout(claim, 50);
    };
    window.setTimeout(claim, 0);
  };

  /**
   * Review `entries`, each with the next of its cards, most due first with those due the same day shuffled, or all of
   * them shuffled with **Shuffle all the cards**. The order is fixed for the review, so Back and Skip find their cards.
   */
  const begin = (entries: readonly RecallEntry[]): void => {
    const now = Date.now();
    cards = reviewOrder(entries, reviews, rules, shuffleAll).flatMap((entry): ReviewCard[] => {
      const card = nextCard(entry, reviews, rules);
      if (!card) return [];
      const status = statusOf(entry.id, reviews, now);
      if (card === 'choice') {
        // Three wrong meanings that read alike to the right one, or to each other, leave too few: the Definition card.
        const choice = choiceOptions(entry, rules.entries ?? [], reviews);
        return [choice ? { entry, card, status, choice } : { entry, card: 'meaning', status }];
      }
      if (card !== 'blank') return [{ entry, card, status }];
      const sentence = blankFor(entry, reviews, sentencesFor(entry, rules));
      return sentence ? [{ entry, card, status, sentence }] : [];
    });
    index = 0;
    turned = false;
    answered = 0;
    reviewing = true;
    paintCard();
  };

  /** One of the start page's choices: its name, and how many entries it reviews when it says. */
  const choice = (parent: HTMLElement, name: string, detail: string, onClick: () => void): HTMLButtonElement => {
    const btn = parent.createEl('button', { cls: 'orbis-recall-choice', attr: { type: 'button' } });
    btn.createSpan({ cls: 'orbis-recall-choice-name', text: name });
    if (detail) btn.createSpan({ cls: 'orbis-recall-choice-detail', text: detail });
    btn.addEventListener('click', onClick);
    return btn;
  };

  /** A saved set's pencil or trash beside it, the icon buttons of the plugin's other lists, named for the set. */
  const setAction = (row: HTMLElement, icon: string, label: string, onClick: () => void): void => {
    const btn = row.createEl('button', { cls: 'orbis-recall-set-act', attr: { type: 'button', 'aria-label': label } });
    setIcon(btn, icon);
    btn.addEventListener('click', onClick);
  };

  /** Delete a set, after the shared confirm, from its trash on the start page. */
  let deleting = false;
  const deleteSet = (set: RecallSet): void => {
    if (deleting) return;
    deleting = true;
    deps
      .deleteSet(set)
      .then((next) => {
        if (!next) return;
        sets = next;
        paintStart();
      })
      .catch((err: unknown) => deps.failed(err))
      .finally(() => {
        deleting = false;
      });
  };

  /**
   * The start page: **Due today**, **All entries** and **Select entries**, which are always there and so keep their
   * places, then **Saved sets**. `finished` is set when it comes back at the end of a review, which it then says, with
   * how many were answered. `selectSet` is a set just saved, which is selected so that Enter starts it.
   */
  const paintStart = (finished = false, selectSet?: string): void => {
    reviewing = false;
    clear();
    const page = box.createDiv({ cls: 'orbis-recall-start' });
    if (finished) {
      const end = page.createDiv({ cls: 'orbis-recall-start-finished' });
      end.createDiv({ cls: 'orbis-recall-start-finished-title', text: t('recall.review_finished') });
      if (answered) {
        end.createDiv({
          text: answered === 1 ? t('recall.review_done_one') : t('recall.review_done', { n: String(answered) }),
        });
      }
    }
    const choices = page.createDiv({ cls: 'orbis-recall-choices' });
    const buttons: HTMLButtonElement[] = [];
    // Due today only when something is. The line in its place says so, so the page keeps its shape.
    const due = dueEntries(entries, reviews, Date.now(), rules);
    if (due.length) buttons.push(choice(choices, t('recall.start_due'), entriesCount(due.length), () => begin(due)));
    else choices.createDiv({ cls: 'orbis-recall-choice-none', text: t('recall.review_none_due') });
    const all = () => begin(reviewable);
    buttons.push(choice(choices, t('recall.start_all'), entriesCount(reviewable.length), all));
    buttons.push(choice(choices, t('recall.start_select'), '', () => paintChoose()));
    // Saved sets, by name, each counting its entries that can be reviewed now, as All entries counts, with a pencil
    // and a trash beside it. One with none left stays listed, so it can still be edited or deleted, but cannot be
    // started. With none saved, the line under the heading says how one is made.
    const group = page.createDiv({ cls: 'orbis-recall-sets' });
    group.createEl('h3', { cls: 'orbis-recall-sets-heading', text: t('recall.sets_heading') });
    if (!sets.length) group.createDiv({ cls: 'orbis-recall-sets-none', text: t('recall.sets_none') });
    const byName = [...sets].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    let selectAt = 0;
    for (const set of byName) {
      const members = setMembers(set);
      const row = group.createDiv({ cls: 'orbis-recall-set-row' });
      const start = choice(row, set.name, entriesCount(members.length), () => begin(members));
      if (members.length) {
        if (set.id === selectSet) selectAt = buttons.length;
        buttons.push(start);
      } else start.disabled = true;
      setAction(row, 'pencil', t('recall.set_edit_label', { name: set.name }), () => paintChoose({ set }));
      setAction(row, 'trash', t('recall.set_delete_label', { name: set.name }), () => deleteSet(set));
    }
    startChoices = buttons;
    // Tab moves the selection too, so Enter always starts the choice that is ringed.
    buttons.forEach((b, i) => b.addEventListener('focus', () => markChoice(i)));
    selectChoice(selectAt);
    // **Shuffle all the cards**, at the left of the footer, which the start page has no buttons in. There it stays in
    // sight however many saved sets push the page into scrolling, and it changes whichever choice is started.
    const option = footer.createEl('label', { cls: 'orbis-recall-start-option orbis-action-aside' });
    const toggle = option.createEl('input', { type: 'checkbox' });
    toggle.checked = shuffleAll;
    option.createSpan({ text: t('recall.shuffle_all') });
    toggle.addEventListener('change', () => {
      shuffleAll = toggle.checked;
      deps.setShuffleAll(shuffleAll);
    });
  };

  /** The start page's choices, which the up and down arrows move between, and the one selected, which Enter starts. */
  let startChoices: HTMLButtonElement[] = [];
  let startAt = 0;
  const markChoice = (i: number): void => {
    startAt = Math.max(0, Math.min(startChoices.length - 1, i));
    startChoices.forEach((b, n) => b.toggleClass('is-selected', n === startAt));
  };
  const selectChoice = (i: number): void => {
    markChoice(i);
    const chosen = startChoices[startAt];
    if (chosen) focusLater(chosen);
  };

  /** The entries of a set that can be reviewed now, in the list's order. */
  const setMembers = (set: RecallSet): RecallEntry[] => {
    const ids = new Set(set.entryIds);
    return reviewable.filter((e) => ids.has(e.id));
  };

  /**
   * **Select entries**: the entries in the tab's sections and chapter order, each with a checkbox, where it stands and
   * the kind of card it shows next. It opens with the entries last selected checked, and **Start** keeps the ones
   * checked for next time. **Save as set** turns it into the set editor, keeping what is checked.
   *
   * With `editing`, the set editor: a **Name** above the list, and **Save**, which keeps the set. For a set already
   * saved, reached by its pencil on the start page, its entries are checked and its name is filled in. For a new one,
   * from Save as set, `checked` is what was checked. A set is deleted from its trash on the start page, as the
   * plugin's other lists delete, not from in here.
   *
   * Each row has **Open entry**, the entry view without **Go to** or **Find all**. `kept` is the list as it was, when
   * it is drawn again after an entry was edited or deleted there.
   */
  const paintChoose = (editing?: { set?: RecallSet; checked?: ReadonlySet<string> }, kept?: KeptList): void => {
    reviewing = false;
    clear();
    const ids = new Set(reviewable.map((e) => e.id));
    const startWith =
      (kept && [...kept.checked]) ??
      editing?.set?.entryIds ??
      (editing?.checked ? [...editing.checked] : deps.lastSelected());
    const checked = new Set(startWith.filter((id) => ids.has(id)));
    let nameInput: HTMLInputElement | null = null;
    let nameHint: HTMLElement | null = null;
    if (editing) {
      const nameRow = top.createDiv({ cls: 'orbis-recall-set-name' });
      const labelFor = labelEl(nameRow, 'orbis-recall-label', t('recall.set_name'));
      const input = nameRow.createEl('input', { type: 'text' });
      input.value = kept?.name ?? editing.set?.name ?? '';
      labelFor(input);
      nameHint = hintFor(nameRow, input);
      input.addEventListener('input', () => nameHint?.setText(''));
      input.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        saveSet();
      });
      nameInput = input;
    }
    // The list in the box the plugin's other lists you check are in, with their header: its name and how many are
    // checked, and Select all, Clear and Invert. The header stays at the top as the list scrolls.
    const list = box.createDiv({ cls: 'orbis-list-box orbis-recall-choose-list' });
    const setAll = (on: (id: string, was: boolean) => boolean): void => {
      for (const { input, id } of boxes) {
        input.checked = on(id, input.checked);
        if (input.checked) checked.add(id);
        else checked.delete(id);
      }
      update();
    };
    const header = pickListHeader(list, {
      label: t('recall.select_list'),
      count: () => ({ selected: checked.size, total: ids.size }),
      onSelectAll: () => setAll(() => true),
      onClear: () => setAll(() => false),
      onInvert: () => setAll((_id, was) => !was),
    });
    const boxes: { input: HTMLInputElement; id: string }[] = [];
    const sections = bySection(reviewable);
    for (const key of RECALL_SECTIONS) {
      if (!sections[key].length) continue;
      const section = list.createDiv({ cls: 'orbis-recall-choose-section' });
      section.createDiv({ cls: 'orbis-recall-choose-title', text: sectionTitle(key) });
      const placeOf = (e: RecallEntry) => ({
        cfi: e.source.cfiRange,
        chapter: e.source.chapter,
        chapterHref: e.source.chapterHref,
      });
      chapterGrouped(section, sections[key], deps.toc, placeOf, (container, entry) => {
        const input = drawSelectEntryRow(container, entry, reviews, rules, {
          checked: checked.has(entry.id),
          onCheck: (on) => {
            if (on) checked.add(entry.id);
            else checked.delete(entry.id);
            update();
          },
          onOpen: () => deps.openEntry(entry, (now) => changed(now, entry.id)),
        });
        boxes.push({ input, id: entry.id });
      });
    }
    /**
     * After an entry is edited or deleted from its view: the list again, with what is checked, the name typed and where
     * it was scrolled to, and the keyboard back on the entry's ⓘ. Not when the reader has left the list.
     */
    const changed = (now: { entries: readonly RecallEntry[]; sets: readonly RecallSet[] }, id: string): void => {
      entries = now.entries;
      sets = now.sets;
      reviewable = reviewableNow();
      if (!list.isConnected) return;
      // The set as saved now, which no longer holds an entry deleted.
      const set = editing?.set && (sets.find((s) => s.id === editing.set?.id) ?? editing.set);
      const name = nameInput?.value ?? '';
      paintChoose(editing && { ...editing, set }, { checked: new Set(checked), name, scrollTop: box.scrollTop, id });
    };
    let busy = false;
    /** Keep the set, its name and the entries checked, and go back to the start page. */
    function saveSet(): void {
      if (!editing || !nameInput || busy || checked.size === 0) return;
      const name = nameInput.value.replace(/\s+/g, ' ').trim();
      const others = sets.filter((s) => s.id !== editing.set?.id);
      const problem = !name
        ? t('recall.set_name_needed')
        : others.some((s) => s.name.toLowerCase() === name.toLowerCase())
          ? t('recall.set_name_taken')
          : '';
      if (problem) {
        nameHint?.setText(problem);
        nameInput.focus();
        return;
      }
      // Entries in the set that cannot be reviewed now, so not listed, stay in it.
      const unlisted = (editing.set?.entryIds ?? []).filter((id) => !ids.has(id) && entries.some((e) => e.id === id));
      const set: RecallSet = {
        id: editing.set?.id ?? deps.newSetId(),
        name,
        entryIds: [...unlisted, ...reviewable.filter((e) => checked.has(e.id)).map((e) => e.id)],
        createdAt: editing.set?.createdAt ?? Date.now(),
      };
      busy = true;
      deps
        .saveSet(set)
        .then((next) => {
          sets = next;
          paintStart(false, set.id);
        })
        .catch((err: unknown) => deps.failed(err))
        .finally(() => {
          busy = false;
        });
    }

    actionButton(footer, { label: t('action.back'), onClick: () => paintStart() });
    const keepButton = editing
      ? actionButton(footer, { label: t('action.save'), cta: true, onClick: saveSet })
      : actionButton(footer, {
          label: t('recall.set_save_as'),
          onClick: () => paintChoose({ checked: new Set(checked) }),
        });
    // Start in Select entries only. The set editor changes a set, and its set is started from the start page, where
    // Save leaves it selected. Start there reviewed the entries without saving a set just named.
    const start = editing
      ? null
      : actionButton(footer, {
          label: t('recall.select_start'),
          cta: true,
          onClick: () => {
            deps.setLastSelected([...checked]);
            begin(reviewable.filter((e) => checked.has(e.id)));
          },
        });
    function update(): void {
      header.sync();
      if (start) start.disabled = checked.size === 0;
      keepButton.disabled = checked.size === 0;
    }
    update();
    // Drawn again after a change: where it was, with the keyboard on the entry's ⓘ, or the first entry when it was
    // deleted.
    if (kept) {
      box.scrollTop = kept.scrollTop;
      const again = list.querySelector<HTMLElement>(`[data-orbis-focus="${CSS.escape(selectEntryFocusKey(kept.id))}"]`);
      focusOnTop(again ?? boxes[0]?.input ?? keepButton);
      return;
    }
    // A new set's name, ready to type, on a computer. Otherwise the first entry, as Select entries has it.
    if (nameInput && !editing?.set && !Platform.isMobile) focusLater(nameInput);
    else focusLater(boxes[0]?.input ?? start ?? keepButton);
  };

  /** The sentence of a **Fill in the blank** card, cut where its gap is. */
  const blankOfCard = ({ sentence }: ReviewCard): BlankPart[] =>
    (sentence && blankParts(sentence.sentence, sentence.words)) || [];

  const front = (parent: HTMLElement, current: ReviewCard): void => {
    const { entry, card } = current;
    if (card === 'reverse') drawDefinitions(parent, entry, label, (text) => withoutEntry(text, entry));
    else if (card === 'blank') drawSentence(parent, blankOfCard(current), false);
    else if (card === 'hidden') drawSentence(parent, hiddenParts(entry) ?? [], false);
    else if (card === 'choice') {
      parent.createDiv({ cls: 'orbis-recall-card-big', text: entry.text });
      drawOptions(parent, current);
    } else if (card === 'question')
      parent.createDiv({ cls: 'orbis-recall-own orbis-recall-card-big', text: entry.question });
    else if (card === 'answer') parent.createDiv({ cls: 'orbis-recall-own orbis-recall-card-big', text: entry.text });
    else parent.createDiv({ cls: 'orbis-recall-card-big', text: entry.text });
  };

  /**
   * A **Choice** card's meanings, numbered by the keys that pick them on a computer. Before it is turned, picking one
   * turns it. Once turned, the right one is marked, and the one picked if it was wrong. Whether it was right is said
   * above the meanings, where it is in sight without scrolling past them.
   */
  const drawOptions = (parent: HTMLElement, current: ReviewCard): void => {
    const choice = current.choice;
    if (!choice) return;
    if (turned) {
      const right = current.picked === choice.right;
      parent.createDiv({
        cls: right ? 'orbis-recall-choice-said is-right' : 'orbis-recall-choice-said is-wrong',
        text: right ? t('recall.choice_correct') : t('recall.choice_wrong'),
      });
    }
    const list = parent.createDiv({ cls: 'orbis-recall-options' });
    choice.options.forEach((text, i) => {
      const btn = list.createEl('button', { cls: 'orbis-recall-option', text, attr: { type: 'button' } });
      if (!turned) {
        btn.setAttribute('aria-keyshortcuts', String(i + 1));
        keyHint(btn, String(i + 1));
        btn.addEventListener('click', () => pick(i));
        if (i === 0) focusLater(btn);
        return;
      }
      btn.disabled = true;
      if (i === choice.right) btn.addClass('is-right');
      else if (i === current.picked) btn.addClass('is-wrong');
    });
  };

  const back = (parent: HTMLElement, current: ReviewCard): void => {
    const { entry, card } = current;
    if (card === 'meaning' || card === 'choice') {
      drawDefinitions(parent, entry, label);
    } else if (card === 'blank') {
      drawSentence(parent, blankOfCard(current), true);
      drawDefinitions(parent, entry, label);
    } else if (card === 'answer') {
      parent.createDiv({ cls: 'orbis-recall-own', text: entry.notes ?? '' });
    } else if (entry.kind === 'passage') {
      // In the page's colors, with the bar the book shows beside it, as the entry view shows a passage. On a Hidden
      // words card, the words hidden on the front are marked.
      const quote = parent.createDiv({ cls: 'orbis-note-view-quote orbis-recall-quote' });
      const parts = card === 'hidden' ? hiddenParts(entry) : null;
      if (parts) drawParts(quote, parts, true);
      else quote.setText(entry.text);
      const { bg, fg, filter } = host.readerColors();
      quote.style.background = bg;
      quote.style.color = fg;
      quote.style.filter = filter;
      if (entry.notes)
        field(parent, t('recall.field_context')).wrap.createDiv({ cls: 'orbis-recall-own', text: entry.notes });
    } else {
      parent.createDiv({ cls: 'orbis-recall-card-big', text: entry.text });
    }
  };

  /**
   * **Back**: to the card before, its front again, at the start of the row, apart from the buttons that move on. Not on
   * the first card.
   */
  const backButton = (parent: HTMLElement): HTMLButtonElement => {
    const btn = parent.createEl('button', {
      cls: 'orbis-recall-back',
      text: t('action.back'),
      attr: { type: 'button', 'aria-keyshortcuts': 'B' },
    });
    keyHint(btn, 'B');
    btn.disabled = index === 0;
    btn.addEventListener('click', goBack);
    return btn;
  };

  /**
   * On to the next card with nothing recorded, so the entry's schedule does not change. **Next** before the card is
   * turned, as nothing has been skipped yet, and with Back it reads as moving through the cards. **Skip** once it is,
   * beside the answers, where it says the card is not answered. N and S both press it on either side, so a key the
   * reader is used to keeps working, and each name shows its own.
   */
  const skipButton = (parent: HTMLElement): HTMLButtonElement => {
    const key = turned ? 'S' : 'N';
    const btn = parent.createEl('button', {
      cls: 'orbis-recall-skip',
      text: turned ? t('recall.review_skip') : t('recall.review_next'),
      attr: { type: 'button', 'aria-keyshortcuts': turned ? 'S N' : 'N S' },
    });
    keyHint(btn, key);
    btn.addEventListener('click', next);
    return btn;
  };

  function paintCard(): void {
    clear();
    const current = cards[index];
    if (!current) {
      keep();
      paintStart(true);
      return;
    }
    // How far through, with End review beside it, and what kind of card it is under them. On the right, when the entry
    // was last reviewed and how often it comes back, a line each.
    const where = top.createDiv();
    const progress = where.createDiv({ cls: 'orbis-recall-review-progress' });
    progress.createSpan({ text: t('recall.review_progress', { n: String(index + 1), total: String(cards.length) }) });
    // **End review**: back to the start page, keeping what was answered, as the end of the last card does.
    const end = progress.createEl('button', {
      cls: 'orbis-recall-link',
      text: t('recall.review_end'),
      attr: { type: 'button' },
    });
    end.addEventListener('click', () => {
      keep();
      paintStart(true);
    });
    where.createDiv({ cls: 'orbis-recall-review-kind', text: t(CARD_NAMES[current.card]) });
    const status = top.createDiv({ cls: 'orbis-recall-review-status' });
    for (const line of statusLines(current.status)) status.createDiv({ text: line });
    // The card in the middle of the space, the front and then the back below it once turned. Each scrolls on its own,
    // the back sized to what it holds, so a long front never hides the answer (styles.css, .orbis-recall-card).
    const card = box.createDiv({ cls: 'orbis-recall-card' }).createDiv({ cls: 'orbis-recall-card-inner' });
    front(card.createDiv({ cls: 'orbis-recall-card-front' }), current);
    if (turned) back(card.createDiv({ cls: 'orbis-recall-card-back' }), current);

    // Show in context under the card once it is turned, a Choice card by its pick. Before then it gave most cards'
    // answers away: the word marked for Fill in the blank and Word from definition, the passage for Passage recall and
    // Hidden words. Over the card, so the review goes on when it is closed.
    if (turned) {
      const showContext = card.createEl('button', {
        cls: 'orbis-recall-link orbis-recall-show-in-book',
        text: t('recall.review_show_context'),
        attr: { type: 'button' },
      });
      showContext.addEventListener('click', () => openContext(current));
    }

    // Skip the rightmost, after Show answer, and after the answers once the card is turned. A Choice card is turned by
    // picking a meaning, so it has Skip alone.
    if (!turned) backButton(footer).addClass('orbis-action-aside');
    if (!turned && current.card === 'choice') {
      skipButton(footer);
      return;
    }
    if (!turned) {
      const turn = actionButton(footer, { label: t('recall.review_show_answer'), cta: true, onClick: turnCard });
      turn.setAttribute('aria-keyshortcuts', 'Space');
      keyHint(turn, t('recall.key_space'));
      skipButton(footer);
      focusLater(turn);
      return;
    }
    /**
     * The answers, from Forgot on the left to Easy on the right, and under each when it brings the entry back, so each
     * reads as a choice of when to see the card again. A row of four, with **Next review** before them and **Skip**
     * after, or two and two on a phone, each time under its button, and Skip below (styles.css).
     */
    const grid = footer.createDiv({ cls: 'orbis-recall-answers' });
    backButton(grid);
    grid.createDiv({ cls: 'orbis-recall-answers-label', text: t('recall.next_review') });
    // **Got it** is the usual answer, in the accent and focused. After a Choice card picked wrong, **Forgot** is.
    const usual: RecallResult =
      current.card === 'choice' && current.picked !== current.choice?.right ? 'again' : 'good';
    RESULTS.forEach((result, i) => {
      const cell = grid.createDiv({ cls: 'orbis-recall-answer-cell' });
      const btn = cell.createEl('button', {
        cls: 'orbis-recall-answer',
        text: t(RESULT_LABELS[result]),
        attr: { type: 'button' },
      });
      if (result === usual) btn.addClass('mod-cta');
      // Read with the button, as *Got it, In 2 days*, by a screen reader.
      const when = cell.createDiv({ cls: 'orbis-recall-answer-when', attr: { id: `orbis-recall-when-${i}` } });
      when.setText(backIn(daysAfter(current.status.box, result)));
      btn.setAttribute('aria-describedby', when.id);
      btn.setAttribute('aria-keyshortcuts', String(i + 1));
      keyHint(btn, String(i + 1));
      btn.addEventListener('click', () => answer(result));
      if (result === usual) focusLater(btn);
    });
    skipButton(grid);
  }

  function turnCard(): void {
    turned = true;
    paintCard();
  }

  /** A **Choice** card's meaning picked: the card turns, marking it. */
  function pick(i: number): void {
    const current = cards[index];
    if (!current || turned) return;
    current.picked = i;
    turnCard();
  }

  function next(): void {
    index++;
    turned = false;
    paintCard();
  }

  /**
   * Back to the card before, its front again. An answer given to it is taken back, so it can be answered again: nothing
   * is saved until the review ends, so it is only ever this review's.
   */
  function goBack(): void {
    const before = cards[index - 1];
    if (!before) return;
    const given = before.given;
    if (given) {
      reviews.splice(reviews.indexOf(given), 1);
      unsaved.splice(unsaved.indexOf(given), 1);
      answered--;
      before.given = undefined;
    }
    before.picked = undefined;
    index--;
    turned = false;
    paintCard();
  }

  function answer(result: RecallResult): void {
    const current = cards[index];
    if (!current) return;
    const given: RecallReview = { entryId: current.entry.id, at: Date.now(), card: current.card, result };
    reviews.push(given);
    unsaved.push(given);
    current.given = given;
    answered++;
    next();
  }

  // Space turns the card, 1 to 4 answer, N or S moves on and B goes back, as the buttons say. Kept from the reader
  // behind, which has keys of its own.
  popupEl.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // Checked with `instanceOf`, which works in a popout window, where `instanceof` is false for every element.
    const target = e.target as Node | null;
    // On the start page, the up and down arrows move between the choices, stopping at the ends, and Enter starts the
    // one selected. Kept from the reader behind, which turns pages with the arrows.
    if (!reviewing && startChoices[0]?.isConnected) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        selectChoice(startAt + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Enter' && !target?.instanceOf(HTMLInputElement)) {
        e.preventDefault();
        e.stopPropagation();
        startChoices[startAt]?.click();
      }
      return;
    }
    if (!reviewing || !cards[index]) return;
    const choosing = !turned && cards[index].card === 'choice';
    if (choosing && /^[1-4]$/.test(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      pick(Number(e.key) - 1);
    } else if (e.key === ' ' && !turned) {
      // A focused button takes Space itself, and Show answer is the one focused. A Choice card is turned by a pick.
      if (target?.instanceOf(HTMLButtonElement) || choosing) return;
      e.preventDefault();
      e.stopPropagation();
      turnCard();
    } else if (turned && /^[1-4]$/.test(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      answer(RESULTS[Number(e.key) - 1]);
    } else if (['s', 'S', 'n', 'N'].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      next();
    } else if (e.key === 'b' || e.key === 'B') {
      e.preventDefault();
      e.stopPropagation();
      goBack();
    }
  });

  /**
   * **Show in context**: the book's paragraph around the entry, its words marked, in the page's colors, in a dialog
   * over the card. Closing it goes back to the card. Nothing in it goes to the book, which would end the review. For
   * **Fill in the blank**, around the sentence on the card, which may not be the one the entry was saved from.
   */
  const openContext = ({ entry, sentence }: ReviewCard): void => {
    const at = sentence ?? { cfi: entry.source.cfiRange, sentence: entry.source.sentence };
    const { popupEl: pop, close: closeContext } = createOrbisPopup(host, {
      title: t('recall.context_title'),
      icon: RECALL_GLYPH,
      desktopWidth: '600px',
      dismissOnOutsideClick: true,
    });
    pop.addClass('orbis-recall-context-popup');
    // The chapter the entry was saved in names the paragraph only when it is the paragraph shown.
    if (entry.source.chapter && at.cfi === entry.source.cfiRange)
      pop.createDiv({ cls: 'orbis-recall-context-chapter', text: entry.source.chapter });
    const text = pop.createDiv({ cls: 'orbis-link-preview-text orbis-recall-context' });
    const { bg, fg, filter } = host.readerColors();
    text.style.background = bg;
    text.style.color = fg;
    text.style.filter = filter;
    const btns = actionRow(pop, { placement: 'footer', wrap: true });
    focusLater(actionButton(btns, { label: t('action.close'), cta: true, onClick: () => closeContext() }));
    // The sentence until the paragraph is read, and in its place if it cannot be.
    const fill = (around: EntryContext | null): void => {
      text.empty();
      if (!around) {
        text.setText(at.sentence || entry.text);
        return;
      }
      text.appendText(around.before);
      text.createSpan({ cls: 'orbis-recall-gap-filled', text: around.words });
      text.appendText(around.after);
    };
    fill(null);
    void deps.context(at.cfi).then((around) => {
      if (around && pop.isConnected) fill(around);
    });
  };

  paintStart();
  return close;
}
