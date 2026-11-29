// A selection put back by code is painted on iOS, until the selection changes. See src/reader/restored-selection.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  FALLBACK_SELECTION_COLOR,
  paintRestoredSelection,
  RESTORED_SELECTION,
  selectionColor,
} from '../reader/restored-selection';

/** The browser's highlight registry and `Highlight`, which jsdom does not have. */
class FakeHighlight {
  readonly ranges: Range[];
  constructor(...ranges: Range[]) {
    this.ranges = ranges;
  }
}
let highlights: Map<string, unknown>;

function rangeOver(text: Text, from: number, to: number): Range {
  const range = document.createRange();
  range.setStart(text, from);
  range.setEnd(text, to);
  return range;
}

function select(range: Range | null): void {
  const sel = window.getSelection();
  sel?.removeAllRanges();
  if (range) sel?.addRange(range);
  document.dispatchEvent(new Event('selectionchange'));
}

let text: Text;
beforeEach(() => {
  text = document.createTextNode('Colorful birds sang in the trees.');
  document.body.replaceChildren(text);
  highlights = new Map();
  vi.stubGlobal('CSS', { highlights });
  vi.stubGlobal('Highlight', FakeHighlight);
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.getElementById('orbis-restored-selection-style')?.remove();
});

describe('paintRestoredSelection', () => {
  it('paints the range in the color given, with one rule in the book', () => {
    const range = rangeOver(text, 0, 8);
    select(range);
    expect(paintRestoredSelection(document, range, 'red')).toBe(true);
    expect((highlights.get(RESTORED_SELECTION) as FakeHighlight).ranges).toEqual([range]);
    paintRestoredSelection(document, range, 'blue');
    const rules = document.querySelectorAll('#orbis-restored-selection-style');
    expect(rules.length).toBe(1);
    expect(rules[0].textContent).toBe(`::highlight(${RESTORED_SELECTION}) { background-color: blue; }`);
  });

  it('keeps the paint while the range is selected, and takes it off when the selection changes', () => {
    const range = rangeOver(text, 0, 8);
    select(range);
    paintRestoredSelection(document, range, 'red');
    select(rangeOver(text, 0, 8)); // the restore's own event: the same words
    expect(highlights.has(RESTORED_SELECTION)).toBe(true);
    select(null); // a tap elsewhere
    expect(highlights.has(RESTORED_SELECTION)).toBe(false);
  });

  it('leaves a later paint alone when an earlier one sees its selection go', () => {
    const first = rangeOver(text, 0, 8);
    select(first);
    paintRestoredSelection(document, first, 'red');
    const second = rangeOver(text, 9, 14);
    select(second);
    paintRestoredSelection(document, second, 'red');
    select(rangeOver(text, 9, 14));
    expect((highlights.get(RESTORED_SELECTION) as FakeHighlight).ranges).toEqual([second]);
  });

  it('answers false, and paints nothing, without the Custom Highlight API', () => {
    vi.stubGlobal('Highlight', undefined);
    expect(paintRestoredSelection(document, rangeOver(text, 0, 8), 'red')).toBe(false);
    expect(document.getElementById('orbis-restored-selection-style')).toBeNull();
  });
});

describe('selectionColor', () => {
  it('is Obsidian’s selection color, or iOS’s blue when there is none', () => {
    expect(selectionColor(document)).toBe(FALLBACK_SELECTION_COLOR);
    document.body.style.setProperty('--text-selection', 'rgba(1, 2, 3, 0.25)');
    expect(selectionColor(document)).toBe('rgba(1, 2, 3, 0.25)');
    document.body.style.removeProperty('--text-selection');
  });
});
