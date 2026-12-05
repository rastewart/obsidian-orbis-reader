import { describe, expect, it } from 'vitest';
import { isOn, recallToggles } from '../recall/recall-settings';

describe('recall settings', () => {
  it('reads a member absent from the list as on', () => {
    expect(isOn([], 'blank')).toBe(true);
    expect(isOn([{ id: 'blank', visible: false }], 'blank')).toBe(false);
  });

  it('keeps only the members of a stored list, and reads anything else as none set', () => {
    expect(recallToggles([{ id: 'blank', visible: false }, { id: 3 }, null, 'x'])).toEqual([
      { id: 'blank', visible: false },
    ]);
    expect(recallToggles('nonsense')).toEqual([]);
  });
});
