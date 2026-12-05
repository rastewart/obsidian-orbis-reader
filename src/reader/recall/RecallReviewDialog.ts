// A review of a book's recall list: one card at a time, its front, then its back once turned, answered **Again**,
// **Hard**, **Good** or **Easy**.
//
// A dialog over the book, as the entry view is, so **Show in book** can close it on the sentence. Closing it before the
// end keeps what was answered. See docs/design/look-up-recall-list.md, Reviewing.

import { actionButton, actionRow } from '../../controls';
import { t } from '../../i18n';
import { type BlankPart, blankOf, withoutEntry } from '../../recall/cards';
import type { RecallCard, RecallEntry, RecallResult, RecallReview } from '../../recall/recall-entry';
import { daysAfter, type RecallStatus } from '../../recall/schedule';
import { createOrbisPopup } from '../../ui-utils';
import type { RecallViewHost } from './RecallEntryView';
import { drawDefinitions, field } from './recall-fields';
import { RECALL_GLYPH } from './recall-glyph';
import { backIn, statusLines } from './review-status';

/** One card of the review: the entry, which of its cards it shows, and where the entry stood as the review began. */
export interface ReviewCard {
  entry: RecallEntry;
  card: RecallCard;
  status: RecallStatus;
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
  // How far through, and where the entry stands, above the card and outside its scroll, so a long card scrolls under it.
  const top = popupEl.createDiv({ cls: 'orbis-recall-review-top' });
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
    const end = box.createDiv({ cls: 'orbis-recall-card' }).createDiv({ cls: 'orbis-recall-card-inner' });
    end.createDiv({ cls: 'orbis-recall-card-big', text: t('recall.review_finished') });
    end.createDiv({
      text: answers.length === 1 ? t('recall.review_done_one') : t('recall.review_done', { n: String(answers.length) }),
    });
    focusLater(actionButton(footer, { label: t('action.close'), cta: true, onClick: () => close() }));
  };

  const paint = (): void => {
    top.empty();
    box.empty();
    footer.empty();
    const current = cards[index];
    if (!current) {
      finish();
      return;
    }
    // How far through, then when the entry was last reviewed and how often it comes back, a line each.
    top.createDiv({ text: t('recall.review_progress', { n: String(index + 1), total: String(cards.length) }) });
    const status = top.createDiv({ cls: 'orbis-recall-review-status' });
    for (const line of statusLines(current.status)) status.createDiv({ text: line });
    // The card in the middle of the space, the front and then the back below it once turned.
    const card = box.createDiv({ cls: 'orbis-recall-card' }).createDiv({ cls: 'orbis-recall-card-inner' });
    card.createDiv({ cls: 'orbis-recall-prompt', text: t(PROMPTS[current.card]) });
    front(card.createDiv({ cls: 'orbis-recall-card-front' }), current);
    if (turned) back(card.createDiv({ cls: 'orbis-recall-card-back' }), current);

    // Show in book under the card, as it is about the card, not an answer to it.
    const showInBook = card.createEl('button', {
      cls: 'orbis-recall-show-in-book',
      text: t('recall.review_show_in_book'),
      attr: { type: 'button' },
    });
    showInBook.addEventListener('click', () => {
      close();
      deps.showInBook(current.entry.source.cfiRange);
    });

    if (!turned) {
      const turn = actionButton(footer, { label: t('recall.review_show_answer'), cta: true, onClick: turnCard });
      turn.setAttribute('aria-keyshortcuts', 'Space');
      focusLater(turn);
      return;
    }
    /**
     * The answers, from Forgot on the left to Easy on the right, and under each when it brings the entry back, so each
     * reads as a choice of when to see the card again. A row of four, with **Next review** labelling the times beside
     * them, or two and two on a phone, each time under its button (styles.css).
     */
    const grid = footer.createDiv({ cls: 'orbis-recall-answers' });
    grid.createDiv({ cls: 'orbis-recall-answers-label', text: t('recall.next_review') });
    RESULTS.forEach((result, i) => {
      const cell = grid.createDiv({ cls: 'orbis-recall-answer-cell' });
      const btn = cell.createEl('button', {
        cls: 'orbis-recall-answer',
        text: t(RESULT_LABELS[result]),
        attr: { type: 'button' },
      });
      if (result === 'good') btn.addClass('mod-cta');
      // Read with the button, as *Got it, In 2 days*, by a screen reader.
      const when = cell.createDiv({ cls: 'orbis-recall-answer-when', attr: { id: `orbis-recall-when-${i}` } });
      when.setText(backIn(daysAfter(current.status.box, result)));
      btn.setAttribute('aria-describedby', when.id);
      btn.setAttribute('aria-keyshortcuts', String(i + 1));
      btn.addEventListener('click', () => answer(result));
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
