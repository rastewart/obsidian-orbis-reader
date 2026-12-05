// The new-entry editor: a recall list entry made from scratch, not from words selected in the book.
//
// A word or phrase with its definitions, or a question and answer. Opened by the Recall list tab's **New entry** and
// the command **New recall entry**, at the page the reader is on. Nothing is saved until **Save**. See
// docs/design/look-up-recall-list.md, Entries made from scratch.

import { Platform } from 'obsidian';
import { actionRow } from '../../controls';
import { t } from '../../i18n';
import type { RecallSense } from '../../recall/recall-entry';
import { createOrbisPopup, type OrbisPopupHost } from '../../ui-utils';
import type { OwnDraft } from './new-entry';
import { keepCaretKeys, renderSenses, type SenseRow, textBox } from './RecallEntryEditor';
import { field, labelEl } from './recall-fields';
import { RECALL_GLYPH } from './recall-glyph';

export interface NewEntryDeps {
  /** The name a reader would know a dictionary by, from its id. */
  dictionaryLabel(id: string): string;
  /** What the dictionaries say for `word`: the form they know it by, and their senses. */
  lookUp(word: string): Promise<{ headword?: string; senses: RecallSense[] }>;
  /** Make the entry. The dialog closes once it is made, and stays open with what was typed if it fails. */
  save(draft: OwnDraft): Promise<void>;
  failed(err: unknown): void;
}

/** Open the new-entry editor. */
export function openNewRecallEntry(host: OrbisPopupHost, deps: NewEntryDeps): void {
  const { popupEl, close } = createOrbisPopup(host, {
    scrollsInside: true, // the buttons sit outside the scroll region, below
    title: t('recall.new_title'),
    icon: RECALL_GLYPH,
    // Nothing is saved until Save, so a stray click must not lose what was typed.
    dismissOnOutsideClick: false,
    desktopWidth: '480px',
    mobileFillHeight: true,
    mobileFillAvailable: true,
  });
  const box = popupEl.createDiv({ cls: 'orbis-popup-scroll orbis-recall-editor' });
  let kind: OwnDraft['kind'] = 'term';

  // **Which kind**, first, as two choices: the fields below follow it, and what was typed in each is kept.
  const kinds = box.createDiv({
    cls: 'orbis-recall-kind',
    attr: { role: 'radiogroup', 'aria-label': t('recall.kind_label') },
  });
  for (const k of ['term', 'card'] as const) {
    const label = kinds.createEl('label', { cls: 'orbis-recall-kind-choice' });
    const radio = label.createEl('input', { type: 'radio', attr: { name: 'orbis-recall-kind' } });
    radio.checked = k === kind;
    radio.addEventListener('change', () => {
      if (radio.checked) show(k);
    });
    label.createSpan({ text: t(k === 'term' ? 'recall.kind_term' : 'recall.kind_card') });
  }

  // **A word or phrase**: its words, Look up to fill its definitions from the dictionaries, and the reader's own.
  const termPanel = box.createDiv();
  termPanel.createDiv({ cls: 'orbis-recall-intro', text: t('recall.intro_term') });
  const w = field(termPanel, t('recall.field_word'));
  const wordRow = w.wrap.createDiv({ cls: 'orbis-recall-source-row' });
  const word = wordRow.createEl('input', { type: 'text', cls: 'orbis-recall-word' });
  keepCaretKeys(word);
  w.labelFor(word);
  const lookUp = wordRow.createEl('button', { text: t('recall.look_up') });
  const def = field(termPanel, t('recall.field_definition')).wrap;
  const sensesBox = def.createDiv({ cls: 'orbis-recall-senses' });
  const ownLabel = labelEl(def, 'orbis-recall-dictionary', t('recall.own_definition'));
  const own = textBox(def, '', 3);
  ownLabel(own);
  let rows: SenseRow[] = [];
  /** The dictionary form Look up found, and the words it was found for: kept only while the word is unchanged. */
  let found: { word: string; headword?: string } | null = null;
  const look = async (): Promise<void> => {
    const asked = word.value.trim();
    if (!asked) {
      word.focus();
      return;
    }
    lookUp.disabled = true;
    try {
      const hits = await deps.lookUp(asked);
      found = { word: asked, headword: hits.headword };
      rows = hits.senses.map((sense) => ({ sense, checked: true }));
      sensesBox.empty();
      if (rows.length)
        renderSenses(
          sensesBox,
          rows,
          (id) => deps.dictionaryLabel(id),
          () => {}
        );
      else sensesBox.createDiv({ cls: 'orbis-recall-hint', text: t('recall.look_up_none') });
    } catch (err) {
      deps.failed(err);
    } finally {
      lookUp.disabled = false;
    }
  };
  lookUp.addEventListener('click', () => void look());
  word.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    void look();
  });

  // **A question and answer**: the front, then the back.
  const cardPanel = box.createDiv();
  cardPanel.createDiv({ cls: 'orbis-recall-intro', text: t('recall.intro_card') });
  const q = field(cardPanel, t('recall.field_question'));
  const question = textBox(q.wrap, '', 2);
  q.labelFor(question);
  const a = field(cardPanel, t('recall.field_answer'));
  const answer = textBox(a.wrap, '', 4);
  a.labelFor(answer);

  /** Show the fields for `k`, the other kind's kept as typed. */
  function show(k: OwnDraft['kind']): void {
    kind = k;
    termPanel.toggle(k === 'term');
    cardPanel.toggle(k === 'card');
  }
  show(kind);

  /** What was written, or null, with the field it needs focused, when the word or the question is empty. */
  const draft = (): OwnDraft | null => {
    if (kind === 'card') {
      if (!question.value.trim()) {
        question.focus();
        return null;
      }
      return { kind, text: question.value, notes: answer.value, senses: [] };
    }
    const text = word.value.trim();
    if (!text) {
      word.focus();
      return null;
    }
    const looked = found?.word === text ? found : null;
    return {
      kind,
      text,
      notes: own.value,
      ...(looked?.headword ? { headword: looked.headword } : {}),
      senses: looked ? rows.filter((r) => r.checked).map((r) => r.sense) : [],
    };
  };

  let busy = false;
  const save = (): void => {
    const next = draft();
    if (!next || busy) return;
    busy = true;
    deps
      .save(next)
      .then(() => close())
      .catch((err: unknown) => deps.failed(err))
      .finally(() => {
        busy = false;
      });
  };

  const btns = actionRow(popupEl, { placement: 'footer', wrap: true });
  btns.createEl('button', { text: t('action.cancel') }).addEventListener('click', () => close());
  btns.createEl('button', { cls: 'mod-cta', text: t('action.save') }).addEventListener('click', save);

  // Not on a phone, where the keyboard would come up over the dialog. On a computer, the word, ready to type.
  if (!Platform.isMobile) window.setTimeout(() => word.focus(), 50);
}
