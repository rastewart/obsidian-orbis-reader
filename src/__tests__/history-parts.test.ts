import { describe, expect, it } from 'vitest';
import { HISTORY_PARTS, type HistoryPart, partsShown, partsToStore } from '../history-parts';

const ALL = HISTORY_PARTS.map((part) => part.id);
const set = (...parts: HistoryPart[]) => new Set<HistoryPart>(parts);

describe('the parts a reading history widget shows', () => {
  it('shows them all with nothing stored', () => {
    expect(partsShown(undefined)).toEqual(ALL);
  });

  it("shows the ones stored, in the panel's order, and leaves out one it doesn't know", () => {
    expect(partsShown(['year', 'today', 'from-a-newer-version'])).toEqual(['today', 'year']);
  });

  it('stores nothing for all of them, so a part added later shows too', () => {
    expect(partsToStore(new Set(ALL), ['today'])).toBeUndefined();
  });

  it("stores the ones chosen in the panel's order, and keeps one from a newer version", () => {
    expect(partsToStore(set('year', 'today'), undefined)).toEqual(['today', 'year']);
    expect(partsToStore(set('goals'), ['today', 'from-a-newer-version'])).toEqual(['goals', 'from-a-newer-version']);
    expect(partsToStore(set(), ['from-a-newer-version'])).toEqual(['from-a-newer-version']);
  });
});
