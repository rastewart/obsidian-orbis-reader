// The parts the entry view, the entry editor and a review's cards draw: a labelled field, the definitions, and where
// the entry was saved from.
//
// See docs/design/look-up-recall-list.md, The entry view and The entry editor.

import { t } from '../../i18n';
import type { RecallCard, RecallEntry, RecallSense } from '../../recall/recall-entry';

/** Ids for the labels, unique across dialogs opened in one session. */
let nextLabelId = 0;

/**
 * A label, and the function that names a control by it through `aria-labelledby`. An `aria-label` would say the same
 * to a screen reader, but Obsidian shows one as a tooltip on hover, repeating the label over the dialog.
 */
export function labelEl(parent: HTMLElement, cls: string, text: string): (control: HTMLElement) => void {
  const id = `orbis-recall-label-${nextLabelId++}`;
  parent.createDiv({ cls, text, attr: { id } });
  return (control) => control.setAttribute('aria-labelledby', id);
}

/**
 * What each kind of card is called: under how far through a review is, in the Select entries list, in the entry
 * editor's Cards and on the Recall list settings page.
 */
export const CARD_NAMES: Record<RecallCard, Parameters<typeof t>[0]> = {
  meaning: 'recall.prompt_meaning',
  reverse: 'recall.prompt_reverse',
  blank: 'recall.prompt_blank',
  choice: 'recall.prompt_choice',
  question: 'recall.prompt_question',
  hidden: 'recall.prompt_hidden',
  answer: 'recall.prompt_answer',
};

/** A labelled field. */
export function field(parent: HTMLElement, label: string): { wrap: HTMLElement; labelFor(control: HTMLElement): void } {
  const wrap = parent.createDiv({ cls: 'orbis-recall-field' });
  return { wrap, labelFor: labelEl(wrap, 'orbis-recall-label', label) };
}

/** A muted line under a control that says what it lacks, read with the control by a screen reader. */
export function hintFor(parent: HTMLElement, control: HTMLElement): HTMLElement {
  const id = `orbis-recall-hint-${nextLabelId++}`;
  const hint = parent.createDiv({ cls: 'orbis-recall-hint', attr: { id } });
  control.setAttribute('aria-describedby', id);
  return hint;
}

/** Senses grouped by the dictionary that gave them, in the order the entry has them. */
export function byDictionary<T extends { sense: RecallSense }>(rows: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const list = groups.get(row.sense.dictionary);
    if (list) list.push(row);
    else groups.set(row.sense.dictionary, [row]);
  }
  return groups;
}

/**
 * The definitions an entry keeps, under the dictionary each came from, then the reader's own. The entry view and a
 * review's cards show them. `shown` changes each line's text, as a **Reverse** card's front takes the entry's own words
 * out of it.
 */
export function drawDefinitions(
  parent: HTMLElement,
  entry: RecallEntry,
  dictionaryLabel: (id: string) => string,
  shown: (text: string) => string = (text) => text
): void {
  for (const [id, list] of byDictionary(entry.senses.map((sense) => ({ sense })))) {
    parent.createDiv({ cls: 'orbis-recall-dictionary', text: dictionaryLabel(id) });
    for (const { sense } of list) {
      const line = parent.createDiv({ cls: 'orbis-recall-sense' });
      if (sense.pos) line.createSpan({ cls: 'orbis-lookup-pos', text: sense.pos });
      line.createSpan({ text: shown(sense.text) });
    }
  }
  if (entry.notes) {
    if (entry.senses.length) parent.createDiv({ cls: 'orbis-recall-dictionary', text: t('recall.own_definition') });
    parent.createDiv({ cls: 'orbis-recall-own', text: shown(entry.notes) });
  }
}

/**
 * **Saved from**: the chapter and page, then the sentence quoted below. For a passage, the sentence around it is nearly
 * always the passage itself, so it is shown only when it differs. `goTo` puts **Go to** at the end of the first line.
 * The view has it. The editor leaves the book alone.
 */
export function savedFrom(box: HTMLElement, entry: RecallEntry, goTo?: () => void): void {
  const where = [entry.source.chapter, entry.source.page ? t('recall.page', { page: entry.source.page }) : '']
    .filter(Boolean)
    .join(' · ');
  const sentence = entry.source.sentence;
  // An entry made from scratch has no sentence: its place is the page it was made at.
  const quoted = !entry.own && (entry.kind !== 'passage' || sentence.replace(/\s+/g, ' ').trim() !== entry.text);
  // Nothing to say: a passage that is its own sentence, with no place to name, in the editor.
  if (!where && !quoted && !goTo) return;
  const source = field(box, t(entry.own ? 'recall.field_made_at' : 'recall.field_saved_from')).wrap;
  const row = source.createDiv({ cls: 'orbis-recall-source-row' });
  // Without a place to name, the sentence takes its line, beside Go to.
  if (where) row.createSpan({ text: where });
  else if (quoted) row.createDiv({ cls: 'orbis-recall-sentence', text: sentence });
  if (goTo) row.createEl('button', { text: t('recall.go_to') }).addEventListener('click', goTo);
  if (where && quoted) source.createDiv({ cls: 'orbis-recall-sentence', text: sentence });
}
