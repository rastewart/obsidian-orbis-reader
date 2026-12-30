import { describe, expect, it, vi } from 'vitest';
import type { FoliateViewEl, RawSection } from '../reader/foliate-view';
import { goToEndOf, sectionAfter, sectionBefore } from '../reader/section-steps';

describe('the section before and after', () => {
  const sections: RawSection[] = [{ linear: 'no' }, {}, { linear: 'no' }, { linear: 'yes' }, { linear: 'no' }];

  it('skips the ones outside the reading order', () => {
    expect(sectionAfter(sections, 1)).toBe(3);
    expect(sectionBefore(sections, 3)).toBe(1);
    expect(sectionBefore(sections, 4)).toBe(3); // from a file of notes
  });

  it('is none at either end of the book', () => {
    expect(sectionAfter(sections, 3)).toBeNull();
    expect(sectionBefore(sections, 1)).toBeNull();
    expect(sectionBefore([], 0)).toBeNull();
  });

  it('is gone back to at its end, with the place left behind kept to return to', async () => {
    const pushState = vi.fn();
    const view = { history: { pushState }, lastLocation: { cfi: 'left' }, renderer: {} };
    const goTo = vi.fn(async ({ anchor }: { index: number; anchor: () => number }) => {
      expect(anchor()).toBe(1);
      expect(pushState).not.toHaveBeenCalled(); // the place left is still the last entry, as foliate updates that one
      view.lastLocation = { cfi: 'end' };
    });
    view.renderer = { goTo };
    await goToEndOf(view as unknown as FoliateViewEl, 1);
    expect(goTo.mock.calls[0][0].index).toBe(1);
    expect(pushState).toHaveBeenCalledWith('end');
  });
});
