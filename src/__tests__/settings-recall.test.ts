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
  it("has a toggle for each kind of card, a word's then a passage's, then earlier sentences, all on and none locked", () => {
    const rows = toggles({ ...DEFAULT_PLUGIN_SETTINGS });
    expect(rows.map((r) => r.key)).toEqual([
      'recallCards.meaning',
      'recallCards.blank',
      'recallCards.reverse',
      'recallCards.choice',
      'recallCards.question',
      'recallCards.hidden',
      'recallEarlierSentences',
    ]);
    expect(rows.some((r) => r.locked)).toBe(false);
  });

  it('locks the last one on in each group, and says why', () => {
    const rows = toggles({
      ...DEFAULT_PLUGIN_SETTINGS,
      recallCards: [
        { id: 'meaning', visible: false },
        { id: 'blank', visible: false },
        { id: 'choice', visible: false },
        { id: 'question', visible: false },
      ],
    });
    const locked = rows.filter((r) => r.locked && r.key.startsWith('recallCards.'));
    expect(locked.map((r) => r.key)).toEqual(['recallCards.reverse', 'recallCards.hidden']);
    expect(locked.map((r) => r.desc)).toEqual(['At least one card type stays on.', 'At least one card type stays on.']);
  });

  it('disables Earlier sentences from the book while Fill in the blank is off', () => {
    const earlier = (settings: OrbisPluginSettings) =>
      toggles(settings).find((r) => r.key === 'recallEarlierSentences');
    expect(earlier({ ...DEFAULT_PLUGIN_SETTINGS })?.locked).toBe(false);
    expect(earlier({ ...DEFAULT_PLUGIN_SETTINGS, recallCards: [{ id: 'blank', visible: false }] })?.locked).toBe(true);
  });
});
