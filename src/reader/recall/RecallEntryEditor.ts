// The entry editor is where a recall list entry's words, definitions, question and context are changed, after one press
// saved it.
//
// A dialog made with `createOrbisPopup`, as the note editor and the pronunciation editor are. See
// docs/design/look-up-recall-list.md, The entry editor.

import { Platform } from 'obsidian';
import { actionButton, actionRow } from '../../controls';
import { t } from '../../i18n';
import type { RecallEntry, RecallSense } from '../../recall/recall-entry';
import { createOrbisPopup, type OrbisPopupHost } from '../../ui-utils';
import { RECALL_GLYPH } from './recall-glyph';

export interface RecallEditorDeps {
  /** The name a reader would know a dictionary by, from its id. */
  dictionaryLabel(id: string): string;
  /** Senses the dictionaries on this device have that the entry does not keep. Empty when it has none of them. */
  moreSenses(): Promise<RecallSense[]>;
  /** Does this device have any dictionary? Without one, an entry with no senses was never asked about. */
  anyDictionary(): Promise<boolean>;
  save(entry: RecallEntry): Promise<void>;
  /** Ask whether to delete the entry, as the Recall list tab's × asks, and delete it if so. `deleted` runs after. */
  remove(deleted: () => void): void;
  showInBook(cfi: string): void;
  /**
   * How many times the entry appears in the book. Null for a passage, which is not searched for. The count is null
   * until the book has been searched for it.
   */
  inBook(): { count: number | null } | null;
  /** Call `changed` whenever the book's search finds more. Gives back what stops it. */
  watchInBook(changed: () => void): () => void;
  /** Show every place it appears as book search's results, at the first. */
  findAll(): void;
  failed(err: unknown): void;
}

/** One sense as the editor holds it: kept or not. */
interface SenseRow {
  sense: RecallSense;
  checked: boolean;
}

/** Keys that move the caret stay in the field: the dialog sits over the reader, which acts on them otherwise. */
function keepCaretKeys(field: HTMLElement): void {
  field.addEventListener('keydown', (e: KeyboardEvent) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown'].includes(e.key)) {
      e.stopPropagation();
    }
  });
}

/** Ids for the labels, unique across editors opened in one session. */
let nextLabelId = 0;

/**
 * A label, and the function that names a control by it through `aria-labelledby`. An `aria-label` would say the same
 * to a screen reader, but Obsidian shows one as a tooltip on hover, repeating the label over the dialog.
 */
function labelEl(parent: HTMLElement, cls: string, text: string): (control: HTMLElement) => void {
  const id = `orbis-recall-label-${nextLabelId++}`;
  parent.createDiv({ cls, text, attr: { id } });
  return (control) => control.setAttribute('aria-labelledby', id);
}

/** A labelled field. */
function field(parent: HTMLElement, label: string): { wrap: HTMLElement; labelFor(control: HTMLElement): void } {
  const wrap = parent.createDiv({ cls: 'orbis-recall-field' });
  return { wrap, labelFor: labelEl(wrap, 'orbis-recall-label', label) };
}

/** A muted line under a control that says what it lacks, read with the control by a screen reader. */
function hintFor(parent: HTMLElement, control: HTMLElement): HTMLElement {
  const id = `orbis-recall-hint-${nextLabelId++}`;
  const hint = parent.createDiv({ cls: 'orbis-recall-hint', attr: { id } });
  control.setAttribute('aria-describedby', id);
  return hint;
}

/** A text box several lines tall, whose caret keys stay in it. */
function textBox(parent: HTMLElement, value: string, rows: number): HTMLTextAreaElement {
  const box = parent.createEl('textarea', { cls: 'orbis-recall-text' });
  box.value = value;
  box.rows = rows;
  keepCaretKeys(box);
  return box;
}

/** The senses, grouped by the dictionary that gave them, each with its checkbox. */
function renderSenses(
  box: HTMLElement,
  rows: readonly SenseRow[],
  label: (id: string) => string,
  changed: () => void
): void {
  box.empty();
  const byDictionary = new Map<string, SenseRow[]>();
  for (const row of rows) {
    const list = byDictionary.get(row.sense.dictionary);
    if (list) list.push(row);
    else byDictionary.set(row.sense.dictionary, [row]);
  }
  for (const [id, list] of byDictionary) {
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

/** Open the editor for `entry`. Saving or deleting closes it. */
export function openRecallEntryEditor(host: OrbisPopupHost, deps: RecallEditorDeps, entry: RecallEntry): void {
  let unwatch = (): void => {};
  const { popupEl, close } = createOrbisPopup(host, {
    scrollsInside: true, // the buttons sit outside the scroll region, below
    title: t('recall.editor_title'),
    icon: RECALL_GLYPH,
    dismissOnOutsideClick: false,
    desktopWidth: '480px',
    // The whole screen on a phone, as the other dialogs with many fields take it, with a definite height so the
    // footer sits at the bottom rather than under the last field.
    mobileFillHeight: true,
    mobileFillAvailable: true,
    onClose: () => unwatch(),
  });
  // The fields scroll. The buttons below them stay where they are.
  const box = popupEl.createDiv({ cls: 'orbis-popup-scroll orbis-recall-editor' });
  const passage = entry.kind === 'passage';
  // What review does with the entry, said once at the top, so each field explains itself.
  box.createDiv({ cls: 'orbis-recall-intro', text: t(passage ? 'recall.intro_passage' : 'recall.intro_term') });

  // The front of the card comes first, then the back. A passage's front is its question. A word is its own front.
  let questionInput: HTMLTextAreaElement | null = null;
  /** A passage's text, which can be trimmed. Null for a word or phrase, whose text is fixed. */
  let textInput: HTMLTextAreaElement | null = null;
  let contextInput: HTMLTextAreaElement;
  const rows: SenseRow[] = entry.senses.map((sense) => ({ sense, checked: true }));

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
        const empty = !input.value.trim();
        hint.setText(empty ? t('recall.question_needed') : '');
        hint.toggle(empty);
      };
      input.addEventListener('input', paint);
      paint();
    }
    return input;
  };

  if (passage) {
    questionInput = addQuestion();
    const p = field(box, t('recall.field_passage'));
    textInput = textBox(p.wrap, entry.text, 4);
    p.labelFor(textInput);
    const c = field(box, t('recall.field_context'));
    contextInput = textBox(c.wrap, entry.notes ?? '', 3);
    contextInput.placeholder = t('recall.context_placeholder');
    c.labelFor(contextInput);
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

  // "Saved from" leads into where the entry was saved, with Go to beside it, then the sentence quoted below. For a
  // passage, the sentence around it is nearly always the passage itself, so it is shown only when it differs.
  const source = field(box, t('recall.field_saved_from')).wrap;
  const showRow = source.createDiv({ cls: 'orbis-recall-source-row' });
  const where = [entry.source.chapter, entry.source.page ? t('recall.page', { page: entry.source.page }) : '']
    .filter(Boolean)
    .join(' · ');
  const sentence = entry.source.sentence;
  const quoted = !passage || sentence.replace(/\s+/g, ' ').trim() !== entry.text;
  // Without a place to name, the sentence takes its line, beside Go to.
  if (where) showRow.createSpan({ text: where });
  else if (quoted) showRow.createDiv({ cls: 'orbis-recall-sentence', text: sentence });
  showRow.createEl('button', { text: t('recall.go_to') }).addEventListener('click', () => {
    leave(() => deps.showInBook(entry.source.cfiRange));
  });
  if (where && quoted) source.createDiv({ cls: 'orbis-recall-sentence', text: sentence });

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
      if (count !== null && count > 1) {
        row.createEl('button', { text: t('recall.find_all') }).addEventListener('click', () => {
          leave(() => deps.findAll());
        });
      }
    };
    paintInBook();
    unwatch = deps.watchInBook(paintInBook);
  }

  // A word saved with a question before words stopped being given one keeps it, here where it can be changed.
  if (!passage && entry.question) questionInput = addQuestion();

  let busy = false;
  /** Run `task`, then close and do `after`. A task that fails leaves the dialog open, with what was typed. */
  const run = (task: () => Promise<void>, after?: () => void): void => {
    if (busy) return;
    busy = true;
    void task()
      .then(() => {
        close();
        after?.();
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
    const { question: _q, notes: _n, ...rest } = entry;
    return {
      ...rest,
      text,
      ...(question ? { question } : {}),
      ...(notes ? { notes } : {}),
      // Only the definitions checked are kept. One unchecked is offered again from the dictionaries next time.
      senses: rows.filter((r) => r.checked).map((r) => r.sense),
    };
  };

  /**
   * Whether the fields differ from the entry as it was opened. The entry's own definitions come first in `rows`, all
   * checked, and those the dictionaries offer again follow, unchecked, so a change is one of the first unchecked or
   * one of the rest checked.
   */
  const changed = (next: RecallEntry): boolean =>
    next.text !== entry.text ||
    (next.question ?? '') !== (entry.question ?? '').trim() ||
    (next.notes ?? '') !== (entry.notes ?? '').trim() ||
    rows.some((r, i) => r.checked !== i < entry.senses.length);

  const save = (): void => {
    const next = edited();
    if (next) run(() => deps.save(next));
  };

  /**
   * Go into the book: Go to and Find all. What was changed is saved first, as Save would, rather than lost without a
   * word. Leaving is not a choice to throw it away, which Cancel is.
   */
  const leave = (go: () => void): void => {
    const next = edited();
    if (!next) return;
    if (changed(next)) {
      run(() => deps.save(next), go);
    } else {
      close();
      go();
    }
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
    const first = passage ? questionInput : rows.length ? null : contextInput;
    if (first) window.setTimeout(() => first.focus(), 50);
  }
}
