// A selection put back by code is painted on iOS, until the selection changes. See src/reader/restored-selection.ts.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  IOS_SELECTION_COLOR,
  paintRestoredSelection,
  RESTORED_SELECTION,
  selectedTextColor,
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
    select(rangeOver(text, 0, 8)); // the restore's own event, on the same words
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

  it('paints in iOS’s selection blue unless told otherwise', () => {
    const range = rangeOver(text, 0, 8);
    select(range);
    paintRestoredSelection(document, range);
    expect(document.getElementById('orbis-restored-selection-style')?.textContent).toContain(IOS_SELECTION_COLOR);
  });

  it('tints light text, as in a dark theme, and leaves dark text alone', () => {
    const range = rangeOver(text, 0, 8);
    select(range);
    const rule = () => document.getElementById('orbis-restored-selection-style')?.textContent ?? '';
    document.body.style.color = 'rgb(255, 255, 255)';
    paintRestoredSelection(document, range);
    expect(rule()).toContain('color: rgb(183, 205, 232);');
    document.body.style.color = 'rgb(0, 0, 0)';
    paintRestoredSelection(document, range);
    expect(rule()).not.toContain(' color:');
    document.body.style.color = '';
  });
});

describe('selectedTextColor', () => {
  it('tints white as iOS does, and leaves dark text and colors it cannot read alone', () => {
    expect(selectedTextColor('rgb(255, 255, 255)')).toBe('rgb(183, 205, 232)');
    expect(selectedTextColor('rgba(230, 230, 230, 0.9)')).toBe('rgb(166, 188, 215)');
    expect(selectedTextColor('rgb(20, 20, 20)')).toBeNull();
    expect(selectedTextColor('hsl(0 0% 100%)')).toBeNull();
  });
});
