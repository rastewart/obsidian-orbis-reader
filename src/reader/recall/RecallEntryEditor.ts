// The entry editor is where a recall list entry's words, definitions, question and context are changed, after one press
// saved it.
//
// A dialog made with `createOrbisPopup`, as the note editor and the pronunciation editor are. Save or Cancel, and
// nothing that goes into the book: Go to and Find all are the entry view's, so leaving never decides what happens to
// what was typed. See docs/design/look-up-recall-list.md, The entry editor.

import { Platform } from 'obsidian';
import { actionButton, actionRow } from '../../controls';
import { t } from '../../i18n';
import { addedSentences, asBlankFrom } from '../../recall/blank-sentences';
import { type CardRules, choiceShortBy, choosableCards, entryCards } from '../../recall/cards';
import { hiddenIndexes, passageWords } from '../../recall/hidden-words';
import type { BlankFrom, RecallCard, RecallEntry, RecallSense } from '../../recall/recall-entry';
import { CHOOSABLE_CARDS } from '../../recall/recall-settings';
import { createOrbisPopup, type OrbisPopupHost } from '../../ui-utils';
import { cfiSortKey } from '../cfi-sort';
import { byDictionary, CARD_NAMES, field, hintFor, labelEl, savedFrom } from './recall-fields';
import { RECALL_GLYPH } from './recall-glyph';

export interface RecallEditorDeps {
  /** The name a reader would know a dictionary by, from its id. */
  dictionaryLabel(id: string): string;
  /** Senses the dictionaries on this device have that the entry does not keep. Empty when it has none of them. */
  moreSenses(): Promise<RecallSense[]>;
  /** Does this device have any dictionary? Without one, an entry with no senses was never asked about. */
  anyDictionary(): Promise<boolean>;
  save(entry: RecallEntry): Promise<void>;
  /** Which kinds of card the settings allow, which are the ones the entry can be given, and Blank's sentences. */
  rules: CardRules;
  /** The Recall list settings' **Sentences for Fill in the blank**, which an entry follows unless it says otherwise. */
  blankFrom: BlankFrom;
  /** The chapter `cfi` is in, as Saved from names it. Empty when it cannot be told. */
  chapterAt(cfi: string): string;
  /** Ask whether to delete the entry, as the Recall list tab's × asks, and delete it if so. `deleted` runs after. */
  remove(deleted: () => void): void;
  failed(err: unknown): void;
}

/** One sense as the editor holds it: kept or not. */
export interface SenseRow {
  sense: RecallSense;
  checked: boolean;
}

/** Keys that move the caret stay in the field: the dialog sits over the reader, which acts on them otherwise. */
export function keepCaretKeys(field: HTMLElement): void {
  field.addEventListener('keydown', (e: KeyboardEvent) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      e.stopPropagation();
    }
  });
}

/** A text box several lines tall, whose caret keys stay in it. */
export function textBox(parent: HTMLElement, value: string, rows: number): HTMLTextAreaElement {
  const box = parent.createEl('textarea', { cls: 'orbis-recall-text' });
  box.value = value;
  box.rows = rows;
  keepCaretKeys(box);
  return box;
}

/** The senses, grouped by the dictionary that gave them, each with its checkbox. */
export function renderSenses(
  box: HTMLElement,
  rows: readonly SenseRow[],
  label: (id: string) => string,
  changed: () => void
): void {
  box.empty();
  for (const [id, list] of byDictionary(rows)) {
    box.createDiv({ cls: 'orbis-recall-dictionary', text: label(id) });
    for (const row of list) {
      const line = box.createEl('label', { cls: 'orbis-recall-sense' });
      const cb = line.createEl('input', { type: 'checkbox' });
      cb.checked = row.checked;
      cb.addEventListener('change', () => {
        row.checked = cb.checked;
        changed();
      });
      const text = line.createSpan();
      if (row.sense.pos) text.createSpan({ cls: 'orbis-lookup-pos', text: row.sense.pos });
      text.createSpan({ text: row.sense.text });
    }
  }
}

/**
 * Open the editor for `entry`. Saving or deleting closes it. `notes` are the texts of the reader's notes on the entry's
 * own text, shown under **From your note**.
 */
export function openRecallEntryEditor(
  host: OrbisPopupHost,
  deps: RecallEditorDeps,
  entry: RecallEntry,
  notes: readonly string[] = []
): void {
  const { popupEl, close } = createOrbisPopup(host, {
    scrollsInside: true, // the buttons sit outside the scroll region, below
    title: t('recall.editor_title'),
    icon: RECALL_GLYPH,
    dismissOnOutsideClick: false,
    // Wide on a computer, as the export dialogs are, and as wide as the view it replaces: a long dictionary entry, each
    // sense beside its checkbox, made a tall, narrow column at 480px.
    desktopWidth: 'min(680px, 90vw)',
    // The whole screen on a phone, as the other dialogs with many fields take it, with a definite height so the
    // footer sits at the bottom rather than under the last field.
    mobileFillHeight: true,
    mobileFillAvailable: true,
  });
  // The fields scroll. The buttons below them stay where they are.
  const box = popupEl.createDiv({ cls: 'orbis-popup-scroll orbis-recall-editor' });
  const passage = entry.kind === 'passage';
  const isCard = entry.kind === 'card';
  // What review does with the entry, said once at the top, so each field explains itself.
  const intro = passage ? 'recall.intro_passage' : isCard ? 'recall.intro_card' : 'recall.intro_term';
  box.createDiv({ cls: 'orbis-recall-intro', text: t(intro) });

  // **From your note**, read-only, above the fields it is copied into. Not saved with the entry and not linked to the
  // note, so there is no second copy of it to drift. See docs/design/look-up-recall-list.md, Showing entries in the
  // book.
  if (notes.length) {
    const from = field(box, t(notes.length > 1 ? 'recall.from_notes' : 'recall.from_note')).wrap;
    for (const note of notes) from.createDiv({ cls: 'orbis-recall-from-note', text: note });
  }

  // The front of the card comes first, then the back. A passage's front is its question. A word is its own front.
  let questionInput: HTMLTextAreaElement | null = null;
  /** A passage's text, which can be trimmed. Null for a word or phrase, whose text is fixed. */
  let textInput: HTMLTextAreaElement | null = null;
  let contextInput: HTMLTextAreaElement;
  const rows: SenseRow[] = entry.senses.map((sense) => ({ sense, checked: true }));
  /** A passage's hidden words, by their place among its words. */
  const hidden = new Set(passage ? hiddenIndexes(entry) : []);
  /** Says again whether a passage's question is needed, which it is not once words are hidden. */
  let questionNeeded = (): void => {};

  /**
   * A question, for a passage, or for a word that has one from before words stopped being given one. A text box two
   * lines tall, so a long question wraps and can run to more than one line.
   */
  const addQuestion = (): HTMLTextAreaElement => {
    const q = field(box, t('recall.field_question'));
    const input = textBox(q.wrap, entry.question ?? '', 2);
    q.labelFor(input);
    if (passage) {
      // A passage gives no prompt of its own, so without a question it is kept but not reviewed.
      const hint = hintFor(q.wrap, input);
      const paint = (): void => {
        const needed = !input.value.trim() && !hidden.size;
        hint.setText(needed ? t('recall.question_needed') : '');
        hint.toggle(needed);
      };
      input.addEventListener('input', paint);
      questionNeeded = paint;
      paint();
    }
    return input;
  };

  /**
   * **Words to hide**, under the passage: its words, each a toggle, for a **Hidden words** card. A tap hides a word or
   * shows it again. From the keyboard, Tab reaches the words as one stop, the arrow keys move between them, and Space
   * or Enter hides or shows one. Changing the passage's text clears them, as they are kept by place, and says so.
   */
  function wordsToHide(text: HTMLTextAreaElement): void {
    const wrap = field(box, t('recall.field_hide')).wrap;
    wrap.createDiv({ cls: 'orbis-recall-hint', text: t('recall.hide_hint') });
    const group = wrap.createDiv({
      cls: 'orbis-recall-hide-words',
      attr: { role: 'group', 'aria-label': t('recall.field_hide') },
    });
    const cleared = wrap.createDiv({ cls: 'orbis-recall-hint', text: t('recall.hide_cleared') });
    cleared.toggle(false);
    let at = 0;
    const words: HTMLElement[] = [];
    const paint = (): void => {
      group.empty();
      words.length = 0;
      passageWords(text.value).forEach((word, i) => {
        if (i) group.appendText(' ');
        const el = group.createSpan({
          cls: hidden.has(i) ? 'orbis-recall-hide-word is-hidden' : 'orbis-recall-hide-word',
          text: word,
          attr: { role: 'button', tabindex: i === at ? '0' : '-1', 'aria-pressed': String(hidden.has(i)) },
        });
        // keyboard-audit-disable-next-line -- role="button" with a roving tabindex; the group's keydown below gives the arrows, Space and Enter
        el.addEventListener('click', () => toggle(i));
        words.push(el);
      });
    };
    const toggle = (i: number): void => {
      if (hidden.has(i)) hidden.delete(i);
      else hidden.add(i);
      at = i;
      paint();
      words[i]?.focus();
      questionNeeded();
    };
    group.addEventListener('keydown', (e) => {
      const last = words.length - 1;
      const moves: Record<string, number> = {
        ArrowRight: at + 1,
        ArrowDown: at + 1,
        ArrowLeft: at - 1,
        ArrowUp: at - 1,
        Home: 0,
        End: last,
      };
      if (e.key in moves) {
        e.preventDefault();
        e.stopPropagation();
        words[at]?.setAttribute('tabindex', '-1');
        at = Math.max(0, Math.min(last, moves[e.key]));
        words[at]?.setAttribute('tabindex', '0');
        words[at]?.focus();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        toggle(at);
      }
    });
    text.addEventListener('input', () => {
      if (hidden.size) {
        hidden.clear();
        cleared.toggle(true);
        questionNeeded();
      }
      at = 0;
      paint();
    });
    paint();
  }

  if (passage) {
    questionInput = addQuestion();
    const p = field(box, t('recall.field_passage'));
    textInput = textBox(p.wrap, entry.text, 4);
    p.labelFor(textInput);
    wordsToHide(textInput);
    const c = field(box, t('recall.field_context'));
    contextInput = textBox(c.wrap, entry.notes ?? '', 3);
    contextInput.placeholder = t('recall.context_placeholder');
    c.labelFor(contextInput);
  } else if (isCard) {
    // A question and answer the reader wrote: the question is the front, the answer the back.
    const q = field(box, t('recall.field_question'));
    textInput = textBox(q.wrap, entry.text, 2);
    q.labelFor(textInput);
    const a = field(box, t('recall.field_answer'));
    contextInput = textBox(a.wrap, entry.notes ?? '', 4);
    a.labelFor(contextInput);
  } else {
    // Shown, not edited. A word a dictionary knows is kept in its dictionary form, which its definitions and its
    // search follow, so changing the text would leave the card saying one word and meaning another. A selection that
    // took the wrong words is deleted and selected again, which gets the place and definitions right as well.
    field(box, t('recall.field_entry')).wrap.createDiv({ cls: 'orbis-recall-entry-text', text: entry.text });

    // The dictionaries' definitions, each checked to keep, then the reader's own. Both are the back of the card.
    const def = field(box, t('recall.field_definition')).wrap;
    const sensesBox = def.createDiv({ cls: 'orbis-recall-senses' });
    const ownLabel = labelEl(def, 'orbis-recall-dictionary', t('recall.own_definition'));
    contextInput = textBox(def, entry.notes ?? '', 3);
    ownLabel(contextInput);
    const own = contextInput;
    // Says so when the entry has nothing to review: no definition checked and none written.
    const hint = hintFor(def, own);
    let noSenses = t('recall.no_senses');
    const showHint = (): void => {
      const empty = !rows.some((r) => r.checked) && !own.value.trim();
      hint.setText(empty ? t(rows.length ? 'recall.no_definition_checked' : 'recall.no_definition') : '');
      hint.toggle(empty);
    };
    const paint = (): void => {
      sensesBox.empty();
      const label = (id: string): string => deps.dictionaryLabel(id);
      if (rows.length) renderSenses(sensesBox, rows, label, showHint);
      else sensesBox.createDiv({ cls: 'orbis-recall-hint', text: noSenses });
      showHint();
    };
    own.addEventListener('input', showHint);
    paint();
    // The dictionaries' other definitions are offered again, unchecked, when this device has them.
    void deps
      .moreSenses()
      .then(async (more) => {
        if (more.length) {
          rows.push(...more.map((sense) => ({ sense, checked: false })));
        } else if (!rows.length && !(await deps.anyDictionary())) {
          noSenses = t('recall.no_dictionaries');
        } else {
          return;
        }
        paint();
      })
      .catch(() => {
        /* the saved definitions are still shown */
      });
  }

  /**
   * **Cards**: which kinds of card this entry takes turns with, of those the settings allow. Shown when there are two or
   * more to choose between. The last one checked stays on, since an entry with none is not reviewed.
   */
  const shown = choosableCards(entry, deps.rules);
  const chosen = entryCards(entry);
  const cardsChecked = new Set(shown.filter((c) => !chosen || chosen.includes(c)));
  if (!cardsChecked.size) for (const c of shown) cardsChecked.add(c);
  // Multiple choice, allowed by the settings but short of the book's other words with a definition, which give it its
  // wrong answers: shown disabled, with how many more it needs, so its absence is explained.
  const choiceShort = deps.rules.allowed('choice') ? choiceShortBy(entry, deps.rules) : 0;
  if (shown.length + (choiceShort ? 1 : 0) > 1) {
    const wrap = field(box, t('recall.field_cards')).wrap;
    const inputs = new Map<RecallCard, HTMLInputElement>();
    const lastHint = wrap.createDiv({ cls: 'orbis-recall-hint' });
    const lock = (): void => {
      const one = cardsChecked.size === 1;
      for (const [card, input] of inputs) input.disabled = one && cardsChecked.has(card);
      lastHint.setText(one ? t('recall.cards_last') : '');
      lastHint.toggle(one);
    };
    for (const card of shown) {
      const line = wrap.createEl('label', { cls: 'orbis-recall-sense' });
      const cb = line.createEl('input', { type: 'checkbox' });
      cb.checked = cardsChecked.has(card);
      cb.addEventListener('change', () => {
        if (cb.checked) cardsChecked.add(card);
        else cardsChecked.delete(card);
        lock();
      });
      inputs.set(card, cb);
      line.createSpan({ text: t(CARD_NAMES[card]) });
    }
    if (choiceShort) {
      const line = wrap.createEl('label', { cls: 'orbis-recall-sense is-disabled' });
      const cb = line.createEl('input', { type: 'checkbox' });
      // Unchecked while it cannot be had: checked and disabled read as on but locked. It is checked once it can be, as
      // an entry that takes every kind does.
      cb.checked = false;
      cb.disabled = true;
      line.createSpan({ text: t(CARD_NAMES.choice) });
      hintFor(wrap, cb).setText(
        choiceShort === 1 ? t('recall.choice_needs_one') : t('recall.choice_needs', { n: String(choiceShort) })
      );
    }
    wrap.appendChild(lastHint);
    lock();
  }
  /**
   * The kinds of card to save with the entry, or null to take every kind the settings allow. Kinds the settings have
   * turned off, which the editor does not show, stay as they were, so turning one back on finds the entry's choice.
   */
  const cardsToSave = (): RecallCard[] | null => {
    const hidden = (chosen ?? []).filter((c) => !shown.includes(c));
    if (!chosen && shown.every((c) => cardsChecked.has(c))) return null;
    return CHOOSABLE_CARDS.filter((c) => cardsChecked.has(c) || hidden.includes(c));
  };

  // Where it was saved, and the sentence, which a definition or a question is often written from.
  savedFrom(box, entry);

  /**
   * **Other sentences for Fill in the blank**, for a word or phrase whose card the settings allow. The sentences the
   * reader added, each with × to take it off, under Saved from and quoted as its sentence is, since they are the book's
   * sentences too. They are added from the entry view, opened from Look-up on the same word elsewhere in the book. With
   * none, a line says how. Then **Sentences for Fill in the blank**, as a book's reading record has it: **Follow the
   * vault setting** first, then the two choices, with what the setting is now on the line under it.
   */
  const sentences = addedSentences(entry);
  // A value this version cannot read follows the setting, as an absent one does.
  let blankFrom: BlankFrom | undefined =
    entry.blankFrom === 'chosen' || entry.blankFrom === 'furthest' ? entry.blankFrom : undefined;
  if (!passage && !isCard && deps.rules.allowed('blank')) {
    const wrap = field(box, t('recall.field_sentences')).wrap;
    const list = wrap.createDiv();
    // In the order they are in the book, each chapter named once above its sentences, as Saved from names its own.
    const paintSentences = (): void => {
      list.empty();
      if (!sentences.length) list.createDiv({ cls: 'orbis-recall-hint', text: t('recall.sentences_none') });
      const inBook = sentences
        .map((added) => ({ added, key: cfiSortKey(added.cfi), chapter: deps.chapterAt(added.cfi) }))
        .sort((a, b) => a.key.localeCompare(b.key));
      let named: string | null = null;
      for (const { added, chapter } of inBook) {
        if (chapter && chapter !== named) {
          list
            .createDiv({ cls: 'orbis-recall-source-row orbis-recall-sentence-chapter' })
            .createSpan({ text: chapter });
        }
        named = chapter;
        const row = list.createDiv({ cls: 'orbis-recall-sentence-row' });
        row.createDiv({ cls: 'orbis-recall-sentence', text: added.sentence });
        const remove = row.createEl('button', { cls: 'orbis-recall-sentence-remove', text: '×' });
        remove.setAttribute('aria-label', t('recall.remove_sentence'));
        remove.addEventListener('click', () => {
          sentences.splice(sentences.indexOf(added), 1);
          paintSentences();
        });
      }
    };
    paintSentences();
    const from = field(box, t('recall.blank_from'));
    const select = from.wrap.createEl('select', { cls: 'dropdown orbis-recall-blank-from' });
    from.labelFor(select);
    const options: [string, Parameters<typeof t>[0]][] = [
      ['follow', 'recall.blank_from_follow'],
      ['chosen', 'recall.blank_from_chosen'],
      ['furthest', 'recall.blank_from_furthest'],
    ];
    for (const [value, label] of options) select.createEl('option', { value, text: t(label) });
    select.value = blankFrom ?? 'follow';
    hintFor(from.wrap, select).setText(
      t(deps.blankFrom === 'chosen' ? 'recall.blank_from_vault_chosen' : 'recall.blank_from_vault_furthest')
    );
    // Following the setting is the field's absence, not a third value kept in it, so a later change there reaches it.
    select.addEventListener('change', () => {
      blankFrom = select.value === 'follow' ? undefined : asBlankFrom(select.value, deps.blankFrom);
    });
  }

  // A word saved with a question before words stopped being given one keeps it, here where it can be changed.
  if (!passage && entry.question) questionInput = addQuestion();

  let busy = false;
  /** Run `task`, then close. A task that fails leaves the dialog open, with what was typed. */
  const run = (task: () => Promise<void>): void => {
    if (busy) return;
    busy = true;
    void task()
      .then(() => {
        close();
      })
      .catch((err: unknown) => deps.failed(err))
      .finally(() => {
        busy = false;
      });
  };

  /** The entry as the fields have it. Null when a passage's text has been emptied, which has nothing to save. */
  const edited = (): RecallEntry | null => {
    const text = textInput ? textInput.value.trim().replace(/\s+/g, ' ') : entry.text;
    if (!text) {
      textInput?.focus();
      return null;
    }
    const question = questionInput?.value.trim() ?? '';
    const notes = contextInput.value.trim();
    const cards = cardsToSave();
    const { question: _q, notes: _n, cards: _c, sentences: _s, hidden: _h, blankFrom: _b, ...rest } = entry;
    return {
      ...rest,
      text,
      ...(question ? { question } : {}),
      ...(notes ? { notes } : {}),
      ...(cards ? { cards } : {}),
      ...(sentences.length ? { sentences } : {}),
      ...(blankFrom === undefined ? {} : { blankFrom }),
      ...(hidden.size ? { hidden: [...hidden].sort((a, b) => a - b) } : {}),
      // Only the definitions checked are kept. One unchecked is offered again from the dictionaries next time.
      senses: rows.filter((r) => r.checked).map((r) => r.sense),
    };
  };

  const save = (): void => {
    const next = edited();
    if (next) run(() => deps.save(next));
  };

  // Delete at the start of the row, in the destructive style, as the note view has it: apart from Cancel and Save, so
  // it is not pressed for one of them. It asks through the shared confirm, as the Recall list tab's × does, so the
  // question is the same wherever it is asked.
  const btns = actionRow(popupEl, { placement: 'footer', wrap: true });
  actionButton(btns, {
    label: t('action.delete'),
    destructive: true,
    onClick: () => deps.remove(() => close()),
  }).addClass('orbis-action-aside');
  btns.createEl('button', { text: t('action.cancel') }).addEventListener('click', () => close());
  btns.createEl('button', { cls: 'mod-cta', text: t('action.save') }).addEventListener('click', save);

  // Not on a phone, where the keyboard would come up over the lower half of a dialog that fills the screen. The
  // reader taps the field they want. On a computer, the field the entry most needs: a passage's question, or a
  // word's own definition when no dictionary gave one.
  if (!Platform.isMobile) {
    const first = passage ? questionInput : isCard ? textInput : rows.length ? null : contextInput;
    if (first) window.setTimeout(() => first.focus(), 50);
  }
}
