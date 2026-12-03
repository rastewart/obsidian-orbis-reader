// The entry editor is where a recall list entry's words, definitions, question and context are changed, after one press
// saved it.
//
// A dialog made with `createOrbisPopup`, as the note editor and the pronunciation editor are. See
// docs/design/look-up-recall-list.md, The entry editor.

import { actionRow } from '../../controls';
import { t } from '../../i18n';
import type { RecallEntry, RecallSense } from '../../recall/recall-entry';
import { createOrbisPopup, type OrbisPopupHost, trapTab } from '../../ui-utils';
import { RECALL_GLYPH } from './recall-glyph';

export interface RecallEditorDeps {
  /** The name a reader would know a dictionary by, from its id. */
  dictionaryLabel(id: string): string;
  /** Senses the dictionaries on this device have that the entry does not keep. Empty when it has none of them. */
  moreSenses(): Promise<RecallSense[]>;
  /** Does this device have any dictionary? Without one, an entry with no senses was never asked about. */
  anyDictionary(): Promise<boolean>;
  save(entry: RecallEntry): Promise<void>;
  remove(): Promise<void>;
  showInBook(cfi: string): void;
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
  const { popupEl, close } = createOrbisPopup(host, {
    title: t('recall.editor_title'),
    icon: RECALL_GLYPH,
    dismissOnOutsideClick: false,
    desktopWidth: '480px',
    mobileFillAvailable: true,
  });
  const box = popupEl.createDiv({ cls: 'orbis-recall-editor' });
  const passage = entry.kind === 'passage';
  // What review does with the entry, said once at the top, so each field explains itself.
  box.createDiv({ cls: 'orbis-recall-intro', text: t(passage ? 'recall.intro_passage' : 'recall.intro_term') });

  // The front of the card comes first, then the back. A passage's front is its question. A word is its own front.
  let questionInput: HTMLInputElement | null = null;
  let textInput: HTMLInputElement | HTMLTextAreaElement;
  let contextInput: HTMLTextAreaElement;
  const rows: SenseRow[] = entry.senses.map((sense) => ({ sense, checked: true }));

  /** A question, for a passage, or for a word that has one from before words stopped being given one. */
  const addQuestion = (): HTMLInputElement => {
    const q = field(box, t('recall.field_question'));
    const input = q.wrap.createEl('input', { type: 'text', cls: 'orbis-input-full' });
    input.value = entry.question ?? '';
    q.labelFor(input);
    keepCaretKeys(input);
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
    const e = field(box, t('recall.field_entry'));
    const input = e.wrap.createEl('input', { type: 'text', cls: 'orbis-input-full' });
    input.value = entry.text;
    e.labelFor(input);
    keepCaretKeys(input);
    textInput = input;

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

  // For a passage, the sentence around it is nearly always the passage itself, so it is shown only when it differs.
  const source = field(box, t('recall.field_saved_from')).wrap;
  const sentence = entry.source.sentence;
  if (!passage || sentence.replace(/\s+/g, ' ').trim() !== entry.text) {
    source.createDiv({ cls: 'orbis-recall-sentence', text: sentence });
  }
  const where = [entry.source.chapter, entry.source.page ? t('recall.page', { page: entry.source.page }) : '']
    .filter(Boolean)
    .join(' · ');
  const showRow = source.createDiv({ cls: 'orbis-recall-source-row' });
  if (where) showRow.createSpan({ cls: 'orbis-recall-where', text: where });
  showRow.createEl('button', { text: t('recall.show_in_book') }).addEventListener('click', () => {
    close();
    deps.showInBook(entry.source.cfiRange);
  });

  // A word saved with a question before words stopped being given one keeps it, here where it can be changed.
  if (!passage && entry.question) questionInput = addQuestion();

  let busy = false;
  const run = (task: () => Promise<void>): void => {
    if (busy) return;
    busy = true;
    void task()
      .then(() => close())
      .catch((err: unknown) => deps.failed(err))
      .finally(() => {
        busy = false;
      });
  };

  const save = (): void => {
    const text = textInput.value.trim().replace(/\s+/g, ' ');
    if (!text) {
      textInput.focus();
      return;
    }
    const question = questionInput?.value.trim() ?? '';
    const notes = contextInput.value.trim();
    const { question: _q, notes: _n, ...rest } = entry;
    const edited: RecallEntry = {
      ...rest,
      text,
      ...(question ? { question } : {}),
      ...(notes ? { notes } : {}),
      // Only the definitions checked are kept. One unchecked is offered again from the dictionaries next time.
      senses: rows.filter((r) => r.checked).map((r) => r.sense),
    };
    run(() => deps.save(edited));
  };

  // Delete is confirmed in place, as the pronunciation editor's Remove is: Cancel first, where Delete was, so a stray
  // second press lands on the harmless answer.
  const confirmEl = box.createDiv();
  confirmEl.hide();
  trapTab(confirmEl);
  const btns = actionRow(box, { placement: 'inline', wrap: true });
  const deleteBtn = btns.createEl('button', { text: t('action.delete') });
  deleteBtn.addEventListener('click', () => {
    confirmEl.empty();
    confirmEl.createDiv({ cls: 'orbis-lookup-status', text: t('recall.delete_confirm') });
    const row = actionRow(confirmEl, { placement: 'inline', wrap: true });
    const keep = row.createEl('button', { text: t('action.cancel') });
    keep.addEventListener('click', () => {
      confirmEl.hide();
      btns.show();
      deleteBtn.focus();
    });
    row
      .createEl('button', { cls: 'mod-destructive', text: t('action.delete') })
      .addEventListener('click', () => run(() => deps.remove()));
    btns.hide();
    confirmEl.show();
    keep.focus();
  });
  btns.createEl('button', { text: t('action.cancel') }).addEventListener('click', () => close());
  btns.createEl('button', { cls: 'mod-cta', text: t('action.save') }).addEventListener('click', save);

  // Enter saves from a one-line field. In a text box it starts a new line.
  for (const input of [textInput, questionInput]) {
    if (!(input instanceof HTMLInputElement)) continue;
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      save();
    });
  }
  const first = passage && questionInput ? questionInput : textInput;
  window.setTimeout(() => first.focus(), 50);
}
