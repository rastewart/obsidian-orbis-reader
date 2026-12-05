// The Recall list settings page's rows. See docs/design/settings.md, The map.

import type { SettingDefinitionItem } from 'obsidian';
import { t } from './i18n';
import type { TranslationKey } from './i18n/en';
import { CARD_NAMES } from './reader/recall/recall-fields';
import type { RecallCard } from './recall/recall-entry';
import { isOn, PASSAGE_CARDS, REVIEW_CHOICES, type ReviewChoice, TERM_CARDS } from './recall/recall-settings';
import type { OrbisPluginSettings } from './settings';
import { visibleCount } from './settings-keys';
import { leadRow } from './settings-rows';

/**
 * The Recall list page: which choices a review's start page offers, and which kinds of card it shows. Both are on/off
 * lists in the synced settings, for every book, and each keeps its last member on, saying why, as the progress modes
 * do. See docs/design/look-up-recall-list.md, Choosing the cards and the choices.
 */
export function recallSettingsItems(settings: OrbisPluginSettings): SettingDefinitionItem[] {
  const choiceDescs: Record<ReviewChoice, TranslationKey> = {
    due: 'recall_page.choice_due_desc',
    all: 'recall_page.choice_all_desc',
    choose: 'recall_page.choice_choose_desc',
  };
  const choiceNames: Record<ReviewChoice, TranslationKey> = {
    due: 'recall.start_due',
    all: 'recall.start_all',
    choose: 'recall.start_choose',
  };
  const cardDescs: Partial<Record<RecallCard, TranslationKey>> = {
    meaning: 'recall_page.card_meaning_desc',
    blank: 'recall_page.card_blank_desc',
    reverse: 'recall_page.card_reverse_desc',
    choice: 'recall_page.card_choice_desc',
    question: 'recall_page.card_question_desc',
    hidden: 'recall_page.card_hidden_desc',
  };
  const choicesOn = visibleCount(settings, 'recallReviewChoices', REVIEW_CHOICES);
  /** A group's toggles, its last one on locked, saying why. */
  const cardRows = (group: readonly RecallCard[]) => {
    const on = visibleCount(settings, 'recallCards', group);
    return group.map((id) => {
      const locked = isOn(settings.recallCards, id) && on === 1;
      const desc = cardDescs[id];
      return {
        name: t(CARD_NAMES[id]),
        desc: locked ? t('recall_page.card_last') : desc ? t(desc) : '',
        control: { type: 'toggle' as const, key: `recallCards.${id}`, disabled: locked },
      };
    });
  };
  return [
    {
      type: 'group',
      heading: t('recall_page.choices_heading'),
      items: [
        leadRow(t('recall_page.choices_lead')),
        ...REVIEW_CHOICES.map((id) => {
          const locked = isOn(settings.recallReviewChoices, id) && choicesOn === 1;
          return {
            name: t(choiceNames[id]),
            desc: locked ? t('recall_page.choice_last') : t(choiceDescs[id]),
            control: { type: 'toggle' as const, key: `recallReviewChoices.${id}`, disabled: locked },
          };
        }),
      ],
    },
    {
      type: 'group',
      heading: t('recall_page.cards_heading'),
      items: [
        leadRow(t('recall_page.cards_lead')),
        ...cardRows(TERM_CARDS),
        leadRow(t('recall_page.passages_lead')),
        ...cardRows(PASSAGE_CARDS),
      ],
    },
  ];
}
