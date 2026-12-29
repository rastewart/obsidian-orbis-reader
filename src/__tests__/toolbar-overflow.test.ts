// The toolbar on a narrow screen: how many buttons each side keeps, the indicator's widest label, and the ⋯ menu's
// buttons. See src/reader/ToolbarOverflow.ts. Layout itself needs a real browser and is in e2e/tests/toolbar.ts.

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

const { buttonsPerSide, fitToolbar, ToolbarOverflow } = await import('../reader/ToolbarOverflow');
const { widestLocLabels } = await import('../reader/stats-math');

describe('buttonsPerSide', () => {
  it('keeps as many as fit in half of what the indicator leaves', () => {
    expect(buttonsPerSide(410, 150, 33)).toBe(3);
    expect(buttonsPerSide(410, 0, 33)).toBe(6);
    expect(buttonsPerSide(900, 200, 33)).toBe(10);
  });

  it('keeps none when the indicator alone fills the toolbar, and all when there is nothing to measure', () => {
    expect(buttonsPerSide(200, 260, 33)).toBe(0);
    expect(buttonsPerSide(410, 150, 0)).toBe(Number.POSITIVE_INFINITY);
    expect(buttonsPerSide(0, 150, 33)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('fitToolbar', () => {
  it('trims the chip padding when that keeps one more button a side, as on a 367px Android phone', () => {
    // From the phone's debug log: 367px, `📖 loc. 531 of 531` 134px of text and 20px of padding, 37px buttons.
    expect(fitToolbar(367, 134, 20, 37)).toEqual({ keep: 3, tight: true });
  });

  it('leaves the padding when trimming it would not keep another button', () => {
    expect(fitToolbar(900, 134, 20, 37)).toEqual({ keep: 10, tight: false }); // room to spare
    expect(fitToolbar(330, 134, 20, 37)).toEqual({ keep: 2, tight: false }); // 2 a side either way
  });

  it('keeps no room for a hidden indicator', () => {
    expect(fitToolbar(367, 0, 20, 37)).toEqual({ keep: 4, tight: false });
  });
});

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

describe('the ⋯ menu', () => {
  function toolbar() {
    const bar = document.body.createDiv();
    const sides = { left: bar.createDiv(), right: bar.createDiv() };
    const button = (label: string) => {
      const b = bar.createEl('button');
      b.setAttribute('aria-label', label);
      return b;
    };
    const left = ['Navigator', 'Search', 'Bookmark this location', 'Read aloud'].map(button);
    const right = ['Note icons', 'Display style', 'Annotation marks', 'Focus mode'].map(button);
    const overflow = new ToolbarOverflow(
      bar,
      { chipElement: null, widestLabels: () => [] },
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
    return { left, right, overflow, shows: () => ({ left: names(sides.left), right: names(sides.right) }) };
  }

  beforeEach(() => {
    settings.toolbarOrder = [];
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

  it("puts the buttons in the reader's order, on the side of the indicator they are on in it", () => {
    const { left, right, overflow, shows } = toolbar();
    overflow.layout();
    expect(shows()).toEqual({
      left: ['Navigator', 'Search', 'Bookmark this location', 'Read aloud'],
      right: ['Note icons', 'Display style', 'Annotation marks', 'Focus mode'],
    });
    settings.toolbarOrder = ['focus', 'search', 'progress', 'navigator', 'display-style'];
    settings.showSearchButton = false;
    overflow.layout();
    expect(shows()).toEqual({
      left: ['Focus mode', 'Search', 'Bookmark this location', 'Read aloud'],
      right: ['Note icons', 'Navigator', 'Display style', 'Annotation marks'],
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
