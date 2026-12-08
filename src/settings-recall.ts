// The Recall list settings page's rows. See docs/design/settings.md, The map.

import type { SettingDefinitionItem, SettingGroupItem } from 'obsidian';
import { t } from './i18n';
import type { TranslationKey } from './i18n/en';
import { CARD_NAMES } from './reader/recall/recall-fields';
import type { RecallCard } from './recall/recall-entry';
import { isOn, PASSAGE_CARDS, TERM_CARDS } from './recall/recall-settings';
import { DEFAULT_DECK_TAG } from './recall/sr-export';
import type { OrbisPluginSettings } from './settings';
import { visibleCount } from './settings-keys';
import { leadRow } from './settings-rows';

/**
 * The Recall list page: first the switch for the whole recall list, off until the reader turns it on, and below it,
 * only while it is on, which kinds of card a review shows, which sentences Fill in the blank uses, and where Export
 * recall list writes its note for the Spaced Repetition plugin, with the deck tag it uses. Card types is an on/off
 * list in the synced settings, for every book, whose groups each keep their last member on, saying why, as the
 * progress modes do. The start page's three choices are always offered. **Sentences for Fill in the blank** is the
 * default each entry's editor can change, shown while Fill in the blank is on. See docs/design/look-up-recall-list.md,
 * Choosing the cards and Which sentence.
 */
export function recallSettingsItems(
  settings: OrbisPluginSettings,
  /** Where Export recall list writes its note: the Book / Folder pair the other exports' pages have. */
  exportDestination: SettingGroupItem[] = []
): SettingDefinitionItem[] {
  const cardDescs: Partial<Record<RecallCard, TranslationKey>> = {
    meaning: 'recall_page.card_meaning_desc',
    blank: 'recall_page.card_blank_desc',
    reverse: 'recall_page.card_reverse_desc',
    choice: 'recall_page.card_choice_desc',
    question: 'recall_page.card_question_desc',
    hidden: 'recall_page.card_hidden_desc',
  };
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
  // Everything below the switch is hidden while it is off, as the Library page's is: settings for a feature that is
  // not running are questions with no consequences.
  const on = () => settings.recallEnabled === true;
  return [
    {
      name: t('recall_page.enabled'),
      desc: t('recall_page.enabled_desc'),
      control: { type: 'toggle', key: 'recallEnabled' },
    },
    {
      type: 'group',
      visible: on,
      heading: t('recall_page.cards_heading'),
      items: [
        leadRow(t('recall_page.cards_lead')),
        ...cardRows(TERM_CARDS),
        leadRow(t('recall_page.passages_lead')),
        ...cardRows(PASSAGE_CARDS),
      ],
    },
    // Only while Fill in the blank is on, since a dropdown cannot be shown disabled as a toggle can.
    ...(isOn(settings.recallCards, 'blank')
      ? [
          {
            type: 'group' as const,
            visible: on,
            heading: t('recall_page.blank_heading'),
            items: [
              {
                name: t('recall.blank_from'),
                desc: t('recall_page.blank_from_desc'),
                control: {
                  type: 'dropdown' as const,
                  key: 'recallBlankFrom',
                  options: { chosen: t('recall.blank_from_chosen'), furthest: t('recall.blank_from_furthest') },
                },
              },
            ],
          },
        ]
      : []),
    {
      type: 'group',
      visible: on,
      heading: t('recall_page.export_heading'),
      items: [
        leadRow(t('recall_page.export_lead')),
        ...exportDestination,
        {
          name: t('recall_page.deck_tag'),
          desc: t('recall_page.deck_tag_desc'),
          control: { type: 'text', key: 'recallDeckTag', placeholder: DEFAULT_DECK_TAG },
        },
      ],
    },
  ];
}
