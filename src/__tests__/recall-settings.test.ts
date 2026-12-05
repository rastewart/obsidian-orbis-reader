import { describe, expect, it } from 'vitest';
import { choicesOffered, isOn, recallToggles } from '../recall/recall-settings';

describe('recall settings', () => {
  it('reads a member absent from the list as on', () => {
    expect(isOn([], 'due')).toBe(true);
    expect(isOn([{ id: 'due', visible: false }], 'due')).toBe(false);
  });

  it('offers the choices that are on, in the start page order, and all of them if none are', () => {
    expect(choicesOffered([{ id: 'due', visible: false }])).toEqual(['all', 'choose']);
    expect(
      choicesOffered([
        { id: 'due', visible: false },
        { id: 'all', visible: false },
        { id: 'choose', visible: false },
      ])
    ).toEqual(['due', 'all', 'choose']);
  });

  it('keeps only the members of a stored list, and reads anything else as none set', () => {
    expect(recallToggles([{ id: 'blank', visible: false }, { id: 3 }, null, 'x'])).toEqual([
      { id: 'blank', visible: false },
    ]);
    expect(recallToggles('nonsense')).toEqual([]);
  });
});
