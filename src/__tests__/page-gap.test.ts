import { describe, expect, it, vi } from 'vitest';
import { setPageGap } from '../page-gap';

const pageOf = (size: number) => Object.assign(document.createElement('div'), { size });

const gapAt = (width: number, margins: number, flow = 'paginated', before?: string): string | null => {
  const el = pageOf(width);
  if (before) el.setAttribute('gap', before);
  setPageGap(el, margins, flow);
  return el.getAttribute('gap');
};

describe('setPageGap', () => {
  it('keeps at least 6px between pages, whatever the margins', () => {
    for (const width of [200, 360, 412, 740, 1240]) {
      for (const margins of [0, 1, 3]) {
        expect((parseFloat(gapAt(width, margins) ?? '') / 100) * width).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('leaves margins that are already wider alone', () => {
    expect(gapAt(740, 1)).toBe('1%');
    expect(gapAt(360, 3)).toBe('3%');
    expect(gapAt(1240, 12)).toBe('12%');
  });

  it('gives a scrolled book the margins as they are set', () => {
    expect(gapAt(360, 0, 'scrolled')).toBe('0%');
  });

  it('keeps what is there while the page is hidden, and starts from the margins', () => {
    expect(gapAt(0, 0, 'paginated', '1.75%')).toBe('1.75%');
    expect(gapAt(0, 3)).toBe('3%');
  });

  it('does not set the same value again, which would lay the book out again', () => {
    const el = pageOf(740);
    setPageGap(el, 0, 'paginated');
    const set = vi.spyOn(el, 'setAttribute');
    setPageGap(el, 0, 'paginated');
    expect(set).not.toHaveBeenCalled();
  });
});
