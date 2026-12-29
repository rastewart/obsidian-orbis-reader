// The toolbar's elements in their places, the indicator's widest label, and the ⋯ menu's buttons. See
// src/reader/ToolbarOverflow.ts. What fits needs a real browser and is in e2e/tests/toolbar.ts, and the rules for it are
// in toolbar-layout.test.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { augmentDom } from './dom-augment';

const ALL_MODES = [
  'book-percent',
  'chapter-percent',
  'book-locs',
  'chapter-locs',
  'book-time',
  'chapter-time',
] as const;

const settings: Record<string, unknown> = {};
vi.mock('../device-settings', () => ({ deviceSetting: (key: string) => settings[key] }));

augmentDom();

const { ToolbarOverflow } = await import('../reader/ToolbarOverflow');
const { widestLocLabels } = await import('../reader/stats-math');

describe('widestLocLabels', () => {
  const book = { locTotal: 531, pageTotal: null, longestPageLabel: null, pageDisplay: 'pages' as const };

  it('gives each stop its largest numbers', () => {
    expect(widestLocLabels([...ALL_MODES], book)).toEqual([
      '📖 100%',
      '📑 100%',
      '📖 loc. 531 of 531',
      '📑 loc. 531 of 531',
      '📖 ~99h 59m',
      '📑 ~99h 59m',
    ]);
  });

  it('stands four digits in for locations not yet counted', () => {
    expect(widestLocLabels(['book-locs'], { ...book, locTotal: null })).toEqual(['📖 loc. 9,999 of 9,999']);
  });

  it('uses the longest page label for a book with page numbers, and the page stops in Both', () => {
    const pages = { ...book, pageTotal: 453, longestPageLabel: 'xviii' };
    expect(widestLocLabels(['book-locs', 'chapter-locs'], pages)).toEqual(['📖 p. xviii of 453', '📑 p. 453 of 453']);
    expect(widestLocLabels(['book-locs'], { ...pages, pageDisplay: 'both' })).toEqual([
      '📖 loc. 531 of 531',
      '📖 p. xviii of 453',
    ]);
    expect(widestLocLabels(['book-locs'], { ...pages, pageDisplay: 'locations' })).toEqual(['📖 loc. 531 of 531']);
  });
});

describe('the toolbar and the ⋯ menu', () => {
  function toolbar() {
    const bar = document.body.createDiv();
    const sides = { left: bar.createDiv(), right: bar.createDiv() };
    const chip = bar.createSpan({ text: 'chip' });
    const button = (label: string) => {
      const b = bar.createEl('button');
      b.setAttribute('aria-label', label);
      return b;
    };
    const left = ['Navigator', 'Search', 'Bookmark this location', 'Read aloud'].map(button);
    const right = ['Note icons', 'Display style', 'Annotation marks', 'Focus mode'].map(button);
    const overflow = new ToolbarOverflow(
      bar,
      { chipElement: chip, widestLabels: () => [] },
      {
        ...sides,
        buttons: () => ({
          navigator: left[0],
          search: left[1],
          bookmark: left[2],
          listen: left[3],
          'go-to': null, // not built yet
          'note-icons': right[0],
          'display-style': right[1],
          marks: right[2],
          focus: right[3],
        }),
      }
    );
    const names = (side: HTMLElement) => Array.from(side.children).map((b) => b.getAttribute('aria-label'));
    const at = (el: Element) => (el === chip ? 'indicator' : el === sides.left ? 'left' : 'right');
    return {
      left,
      right,
      overflow,
      shows: () => ({ left: names(sides.left), right: names(sides.right) }),
      across: () => Array.from(bar.children).map(at),
    };
  }

  beforeEach(() => {
    settings.toolbarOrder = [];
    settings.toolbarNotInMenu = [];
    settings.showProgressIndicator = true;
    settings.progressIndicatorSide = 'center';
    for (const key of [
      'showTocButton',
      'showSearchButton',
      'showBookmarkButton',
      'showTtsButton',
      'showNoteIconsButton',
      'showDisplayStyleButton',
      'showAnnotationsButton',
      'showFocusButton',
    ])
      settings[key] = true;
  });

  it('lists the buttons hidden in settings, and those moved for room, in toolbar order', () => {
    const { left, right, overflow } = toolbar();
    expect(overflow.notOnToolbar()).toEqual([]);
    settings.showBookmarkButton = false;
    right[0].addClass('orbis-toolbar-overflowed');
    expect(overflow.notOnToolbar().map((i) => i.title)).toEqual(['Bookmark this location', 'Note icons']);
    expect(overflow.notOnToolbar()[0].el).toBe(left[2]);
  });

  it('leaves out a button that is off and taken out of the menu too, but not one that is on and does not fit', () => {
    const { left, right, overflow } = toolbar();
    settings.showBookmarkButton = false;
    settings.showNoteIconsButton = false;
    settings.toolbarNotInMenu = ['note-icons', 'listen'];
    left[3].addClass('orbis-toolbar-overflowed');
    expect(overflow.notOnToolbar().map((i) => i.title)).toEqual(['Bookmark this location', 'Read aloud']);
    settings.showNoteIconsButton = true;
    right[0].addClass('orbis-toolbar-overflowed');
    expect(overflow.notOnToolbar().map((i) => i.title)).toContain('Note icons');
  });

  it("puts the buttons in the reader's order, half on each side, and the ones that are off out of the way", () => {
    const { left, right, overflow, shows, across } = toolbar();
    overflow.layout();
    expect(shows()).toEqual({
      left: ['Navigator', 'Search', 'Bookmark this location', 'Read aloud'],
      right: ['Note icons', 'Display style', 'Annotation marks', 'Focus mode'],
    });
    expect(across()).toEqual(['left', 'indicator', 'right']);
    settings.toolbarOrder = ['focus', 'search', 'navigator', 'display-style'];
    settings.showSearchButton = false;
    overflow.layout();
    expect(shows()).toEqual({
      left: ['Focus mode', 'Bookmark this location', 'Read aloud', 'Note icons', 'Search'],
      right: ['Navigator', 'Display style', 'Annotation marks'],
    });
    expect(left[1].style.display).toBe('none');
    expect(overflow.notOnToolbar().map((i) => i.title)).toEqual(['Search']);

    // Laid out again with nothing changed, as at every resize, no button moves: a moved one loses the keyboard.
    right[3].focus();
    const moved = vi.spyOn(Element.prototype, 'append');
    overflow.layout();
    expect(moved).not.toHaveBeenCalled();
    moved.mockRestore();
    expect(document.activeElement).toBe(right[3]);
  });

  it('puts the indicator at an edge with all the buttons together at the other, and back', () => {
    const { overflow, shows, across } = toolbar();
    for (const [side, order] of [
      ['left', ['indicator', 'left', 'right']],
      ['right', ['left', 'right', 'indicator']],
      ['left', ['indicator', 'left', 'right']],
      ['center', ['left', 'indicator', 'right']],
    ] as const) {
      settings.progressIndicatorSide = side;
      overflow.layout();
      expect(across()).toEqual(order);
      const { left, right } = shows();
      expect([left.length, right.length]).toEqual(side === 'left' ? [0, 8] : side === 'right' ? [8, 0] : [4, 4]);
      expect([...left, ...right][0]).toBe('Navigator');
      expect([...left, ...right][7]).toBe('Focus mode');
    }
  });

  it('checks a toggle that is on, and clicks the button when an item is chosen', () => {
    const { right, overflow } = toolbar();
    settings.showNoteIconsButton = false;
    right[0].addClass('is-active');
    const clicked = vi.fn();
    right[0].addEventListener('click', clicked);
    const items: Array<{ title: string; icon: string; checked?: boolean; run: () => void }> = [];
    const menu = {
      addSeparator: vi.fn(),
      addItem(build: (m: unknown) => void) {
        const item = { title: '', icon: '', checked: undefined as boolean | undefined, run: () => {} };
        const m = {
          setTitle: (v: string) => ((item.title = v), m),
          setIcon: (v: string) => ((item.icon = v), m),
          setChecked: (v: boolean) => ((item.checked = v), m),
          onClick: (f: () => void) => ((item.run = f), m),
        };
        build(m);
        items.push(item);
        return menu;
      },
    };
    overflow.addMenuItems(menu as never);
    expect(menu.addSeparator).toHaveBeenCalledTimes(1);
    expect(items.map(({ title, icon, checked }) => ({ title, icon, checked }))).toEqual([
      { title: 'Note icons', icon: 'pencil', checked: true },
    ]);
    items[0].run();
    expect(clicked).toHaveBeenCalledTimes(1);
  });

  it('adds nothing when every button is on the toolbar', () => {
    const { overflow } = toolbar();
    const menu = { addSeparator: vi.fn(), addItem: vi.fn() };
    overflow.addMenuItems(menu as never);
    expect(menu.addSeparator).not.toHaveBeenCalled();
  });
});
