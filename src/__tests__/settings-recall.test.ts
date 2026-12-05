import { describe, expect, it } from 'vitest';
import { DEFAULT_PLUGIN_SETTINGS, type OrbisPluginSettings } from '../settings';
import { recallSettingsItems } from '../settings-recall';

/** The page's toggles, each as its key, its description and whether it is locked. */
function toggles(settings: OrbisPluginSettings): { key: string; desc: string; locked: boolean }[] {
  const rows: { key: string; desc: string; locked: boolean }[] = [];
  for (const group of recallSettingsItems(settings) as unknown as { items: Record<string, unknown>[] }[]) {
    for (const item of group.items) {
      const control = item.control as { type: string; key: string; disabled?: boolean } | undefined;
      if (control?.type === 'toggle')
        rows.push({ key: control.key, desc: String(item.desc), locked: !!control.disabled });
    }
  }
  return rows;
}

describe('the Recall list settings page', () => {
  it("has a toggle for each review choice and each kind of card, a word's then a passage's, all on and none locked", () => {
    const rows = toggles({ ...DEFAULT_PLUGIN_SETTINGS });
    expect(rows.map((r) => r.key)).toEqual([
      'recallReviewChoices.due',
      'recallReviewChoices.all',
      'recallReviewChoices.choose',
      'recallCards.meaning',
      'recallCards.blank',
      'recallCards.reverse',
      'recallCards.choice',
      'recallCards.question',
      'recallCards.hidden',
    ]);
    expect(rows.some((r) => r.locked)).toBe(false);
  });

  it('locks the last one on in each group, and says why', () => {
    const rows = toggles({
      ...DEFAULT_PLUGIN_SETTINGS,
      recallReviewChoices: [
        { id: 'due', visible: false },
        { id: 'choose', visible: false },
      ],
      recallCards: [
        { id: 'meaning', visible: false },
        { id: 'blank', visible: false },
        { id: 'choice', visible: false },
        { id: 'question', visible: false },
      ],
    });
    const locked = rows.filter((r) => r.locked);
    expect(locked.map((r) => r.key)).toEqual(['recallReviewChoices.all', 'recallCards.reverse', 'recallCards.hidden']);
    expect(locked.map((r) => r.desc)).toEqual([
      'At least one choice stays on.',
      'At least one card type stays on.',
      'At least one card type stays on.',
    ]);
  });
});
