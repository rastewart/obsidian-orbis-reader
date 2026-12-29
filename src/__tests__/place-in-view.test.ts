// A page without text in view, as with a phone's keyboard up, keeps the last place that had some.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FoliateViewEl } from '../reader/foliate-view';
import { keepPlaceWithoutText } from '../reader/place-in-view';

describe('a report of the place', () => {
  let view: HTMLElement & { renderer: { scrolled: boolean; start?: number; page?: number; size: number } };
  let places: (string | undefined)[];
  let ranges: (Range | undefined)[];

  const body = (): Range => {
    const range = document.createRange();
    range.setStart(document.body, 0);
    return range;
  };
  const text = (): Range => {
    const range = document.createRange();
    range.selectNodeContents(document.querySelector('p') as Element);
    return range;
  };
  const report = (section: number, cfi: string, range: Range | undefined): void => {
    view.dispatchEvent(new CustomEvent('relocate', { detail: { section: { current: section }, cfi, range } }));
  };

  beforeEach(() => {
    document.body.innerHTML = '<p>The lamp was lit.</p>';
    view = Object.assign(document.createElement('div'), { renderer: { scrolled: true, start: 900, size: 96 } });
    places = [];
    ranges = [];
    keepPlaceWithoutText(view as unknown as FoliateViewEl, vi.fn());
    view.addEventListener('relocate', (e) => {
      const { detail } = e as CustomEvent<{ cfi?: string; range?: Range }>;
      places.push(detail.cfi);
      ranges.push(detail.range);
    });
  });

  it('keeps the last place in the section when no text is in view', () => {
    const shown = text();
    report(1, 'paragraph', shown);
    report(1, 'section', body());
    report(1, 'section', body());
    expect(places).toEqual(['paragraph', 'paragraph', 'paragraph']);
    expect(ranges[2]).toBe(shown);
  });

  it('gives no place when the section has had none, as when a book opens with the keyboard up', () => {
    report(1, 'section', body());
    report(2, 'paragraph', text());
    report(3, 'section', body());
    expect(places).toEqual([undefined, 'paragraph', undefined]);
    expect(ranges[2]).toBeUndefined();
  });

  it('leaves the whole section as the place at its top, as for a cover', () => {
    report(1, 'paragraph', text());
    view.renderer.start = 0;
    report(1, 'section', body());
    view.renderer = { scrolled: false, start: 300, page: 1, size: 300 };
    report(0, 'cover', body());
    expect(places).toEqual(['paragraph', 'section', 'cover']);
  });

  it('leaves a comic alone, which has no text to name a place by', () => {
    report(4, 'page 4', undefined);
    expect(places).toEqual(['page 4']);
  });
});
