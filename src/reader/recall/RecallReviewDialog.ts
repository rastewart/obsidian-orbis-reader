// A review of a book's recall list: one card at a time, its front, then its back once turned, answered **Again**,
// **Hard**, **Good** or **Easy**.
//
// A dialog over the book, as the entry view is, so **Show in book** can close it on the sentence. Closing it before the
// end keeps what was answered. See docs/design/look-up-recall-list.md, Reviewing.

import { actionButton, actionRow } from '../../controls';
import { t } from '../../i18n';
import { type BlankPart, blankOf, withoutEntry } from '../../recall/cards';
import type { RecallCard, RecallEntry, RecallResult, RecallReview } from '../../recall/recall-entry';
import { createOrbisPopup } from '../../ui-utils';
import type { RecallViewHost } from './RecallEntryView';
import { drawDefinitions, field } from './recall-fields';
import { RECALL_GLYPH } from './recall-glyph';

/** One card of the review: the entry, and which of its cards it shows. */
export interface ReviewCard {
  entry: RecallEntry;
  card: RecallCard;
}

export interface RecallReviewDeps {
  /** The name a reader would know a dictionary by, from its id. */
  dictionaryLabel(id: string): string;
  /**
   * Keep the answers given. Called once: when the last card is answered, or when the review is closed before then. Not
   * called when nothing was answered.
   */
  save(answers: RecallReview[]): void;
  /** Go to the sentence the entry was saved from. The review has closed by then. */
  showInBook(cfi: string): void;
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

/** What each card asks, above its front. */
const PROMPTS: Record<RecallCard, Parameters<typeof t>[0]> = {
  meaning: 'recall.prompt_meaning',
  reverse: 'recall.prompt_reverse',
  blank: 'recall.prompt_blank',
  choice: 'recall.prompt_meaning',
  question: 'recall.prompt_question',
};

/** A **Blank** card's sentence: the gaps empty on the front, filled and marked on the back. */
function drawSentence(parent: HTMLElement, parts: readonly BlankPart[], filled: boolean): void {
  const line = parent.createDiv({ cls: 'orbis-recall-card-sentence' });
  for (const part of parts) {
    if (!part.gap) line.appendText(part.text);
    else if (filled) line.createSpan({ cls: 'orbis-recall-gap-filled', text: part.text });
    else line.createSpan({ cls: 'orbis-recall-gap', text: '______' });
  }
}

/** Open a review of `cards`, in that order. Gives back what closes it. */
export function openRecallReview(
  host: RecallViewHost,
  deps: RecallReviewDeps,
  cards: readonly ReviewCard[]
): () => void {
  const answers: RecallReview[] = [];
  let saved = false;
  const keep = (): void => {
    if (saved || !answers.length) return;
    saved = true;
    deps.save([...answers]);
  };
  const { popupEl, close } = createOrbisPopup(host, {
    scrollsInside: true, // the answers sit outside the scroll region, below
    title: t('recall.review_title'),
    icon: RECALL_GLYPH,
    // A stray click would end the review. The × and Escape close it, keeping what was answered.
    dismissOnOutsideClick: false,
    desktopWidth: '520px',
    // No text field, so no keyboard to leave room for. Most of the height and of a tablet's width, as the entry view.
    lockMobileHeights: false,
    mobileFillHeight: true,
    mobileMaxHeightPct: 0.8,
    mobileWidthPct: 0.92,
    mobileMaxWidth: 640,
    onClose: keep,
  });
  // Announced as it changes, so a screen reader reads the front, then the back once it is turned.
  const box = popupEl.createDiv({ cls: 'orbis-popup-scroll orbis-recall-review', attr: { 'aria-live': 'polite' } });
  const footer = actionRow(popupEl, { placement: 'footer', wrap: true });
  const label = (id: string): string => deps.dictionaryLabel(id);
  let index = 0;
  let turned = false;

  const front = (parent: HTMLElement, { entry, card }: ReviewCard): void => {
    if (card === 'reverse') drawDefinitions(parent, entry, label, (text) => withoutEntry(text, entry));
    else if (card === 'blank') drawSentence(parent, blankOf(entry) ?? [], false);
    else if (card === 'question')
      parent.createDiv({ cls: 'orbis-recall-own orbis-recall-card-big', text: entry.question });
    else parent.createDiv({ cls: 'orbis-recall-card-big', text: entry.text });
  };

  const back = (parent: HTMLElement, { entry, card }: ReviewCard): void => {
    if (card === 'meaning') {
      drawDefinitions(parent, entry, label);
    } else if (card === 'blank') {
      drawSentence(parent, blankOf(entry) ?? [], true);
      drawDefinitions(parent, entry, label);
    } else if (entry.kind === 'passage') {
      // In the page's colors, with the bar the book shows beside it, as the entry view shows a passage.
      const quote = parent.createDiv({ cls: 'orbis-note-view-quote orbis-recall-quote', text: entry.text });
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

  const focusLater = (el: HTMLElement): void => {
    // Deferred, as the dialog takes focus itself as it opens.
    window.setTimeout(() => el.focus(), 0);
  };

  const finish = (): void => {
    keep();
    box.createDiv({ cls: 'orbis-recall-card-big', text: t('recall.review_finished') });
    box.createDiv({
      text: answers.length === 1 ? t('recall.review_done_one') : t('recall.review_done', { n: String(answers.length) }),
    });
    focusLater(actionButton(footer, { label: t('action.close'), cta: true, onClick: () => close() }));
  };

  const paint = (): void => {
    box.empty();
    footer.empty();
    const current = cards[index];
    if (!current) {
      finish();
      return;
    }
    box.createDiv({
      cls: 'orbis-recall-progress',
      text: t('recall.review_progress', { n: String(index + 1), total: String(cards.length) }),
    });
    box.createDiv({ cls: 'orbis-recall-prompt', text: t(PROMPTS[current.card]) });
    front(box.createDiv(), current);
    if (turned) back(box.createDiv({ cls: 'orbis-recall-card-back' }), current);

    // Show in book at the start of the row, apart from the answers, as Delete is in the entry view.
    actionButton(footer, {
      label: t('recall.review_show_in_book'),
      onClick: () => {
        close();
        deps.showInBook(current.entry.source.cfiRange);
      },
    }).addClass('orbis-action-aside');
    if (!turned) {
      const turn = actionButton(footer, { label: t('recall.review_show_answer'), cta: true, onClick: turnCard });
      turn.setAttribute('aria-keyshortcuts', 'Space');
      focusLater(turn);
      return;
    }
    RESULTS.forEach((result, i) => {
      const btn = actionButton(footer, {
        label: t(RESULT_LABELS[result]),
        cta: result === 'good',
        onClick: () => answer(result),
      });
      btn.setAttribute('aria-keyshortcuts', String(i + 1));
      if (result === 'good') focusLater(btn);
    });
  };

  function turnCard(): void {
    turned = true;
    paint();
  }

  function answer(result: RecallResult): void {
    const current = cards[index];
    if (!current) return;
    answers.push({ entryId: current.entry.id, at: Date.now(), card: current.card, result });
    index++;
    turned = false;
    paint();
  }

  // Space turns the card, and 1 to 4 answer, as the buttons say. Kept from the reader behind, which has keys of its own.
  popupEl.addEventListener('keydown', (e) => {
    if (!cards[index] || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === ' ' && !turned) {
      // A focused button takes Space itself, and Show answer is the one focused.
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      e.stopPropagation();
      turnCard();
    } else if (turned && /^[1-4]$/.test(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      answer(RESULTS[Number(e.key) - 1]);
    }
  });

  paint();
  return close;
}
