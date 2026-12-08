import { describe, expect, it } from 'vitest';
import { DEFAULT_PLUGIN_SETTINGS, type OrbisPluginSettings } from '../settings';
import { recallSettingsItems } from '../settings-recall';

/** The page's toggles, each as its key, its description and whether it is locked. */
function toggles(settings: OrbisPluginSettings): { key: string; desc: string; locked: boolean }[] {
  const rows: { key: string; desc: string; locked: boolean }[] = [];
  for (const group of recallSettingsItems(settings) as unknown as { items?: Record<string, unknown>[] }[]) {
    for (const item of group.items ?? []) {
      const control = item.control as { type: string; key: string; disabled?: boolean } | undefined;
      if (control?.type === 'toggle')
        rows.push({ key: control.key, desc: String(item.desc), locked: !!control.disabled });
    }
  }
  return rows;
}

describe('the Recall list settings page', () => {
  it('starts with the switch for the whole recall list, and shows the rest only while it is on', () => {
    const items = recallSettingsItems({ ...DEFAULT_PLUGIN_SETTINGS }) as unknown as {
      control?: { type: string; key: string };
      visible?: () => boolean;
    }[];
    expect(items[0]?.control).toEqual({ type: 'toggle', key: 'recallEnabled' });
    const rest = items.slice(1);
    expect(rest.every((g) => g.visible?.() === false)).toBe(true);
    const on = recallSettingsItems({ ...DEFAULT_PLUGIN_SETTINGS, recallEnabled: true }) as unknown as {
      visible?: () => boolean;
    }[];
    expect(on.slice(1).every((g) => g.visible?.() === true)).toBe(true);
  });

  it("has a toggle for each kind of card, a word's then a passage's, all on and none locked", () => {
    const rows = toggles({ ...DEFAULT_PLUGIN_SETTINGS });
    expect(rows.map((r) => r.key)).toEqual([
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
      recallCards: [
        { id: 'meaning', visible: false },
        { id: 'blank', visible: false },
        { id: 'choice', visible: false },
        { id: 'question', visible: false },
      ],
    });
    const locked = rows.filter((r) => r.locked);
    expect(locked.map((r) => r.key)).toEqual(['recallCards.reverse', 'recallCards.hidden']);
    expect(locked.map((r) => r.desc)).toEqual(['At least one card type stays on.', 'At least one card type stays on.']);
  });

  it('has Sentences for Fill in the blank, its two choices, only while Fill in the blank is on', () => {
    const dropdown = (settings: OrbisPluginSettings) => {
      for (const group of recallSettingsItems(settings) as unknown as { items?: Record<string, unknown>[] }[]) {
        for (const item of group.items ?? []) {
          const control = item.control as { type: string; key: string; options?: Record<string, string> } | undefined;
          if (control?.type === 'dropdown') return { key: control.key, name: item.name, options: control.options };
        }
      }
      return null;
    };
    expect(dropdown({ ...DEFAULT_PLUGIN_SETTINGS })).toEqual({
      key: 'recallBlankFrom',
      name: 'Sentences for Fill in the blank',
      options: { chosen: 'Only sentences you chose', furthest: 'Any sentence up to the furthest you chose' },
    });
    expect(dropdown({ ...DEFAULT_PLUGIN_SETTINGS, recallCards: [{ id: 'blank', visible: false }] })).toBeNull();
  });

  it('ends with an Export recall list group: its lead, the destination rows handed in, then the deck tag', () => {
    const groups = recallSettingsItems({ ...DEFAULT_PLUGIN_SETTINGS }, [
      { name: 'Default folder for recall list notes', desc: '' },
    ]) as unknown as { heading: string; items: Record<string, unknown>[] }[];
    const last = groups[groups.length - 1];
    expect(last.heading).toBe('Export recall list');
    expect(last.items.slice(1).map((i) => i.name)).toEqual(['Default folder for recall list notes', 'Deck tag']);
    expect(last.items[2].control).toEqual({ type: 'text', key: 'recallDeckTag', placeholder: '#flashcards' });
  });
});
