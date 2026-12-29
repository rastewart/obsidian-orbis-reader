// What focus mode hides of Obsidian's own chrome, per platform.
//
// A phone or tablet hands the book the whole screen: every tab row and this pane's view header go. A desktop hides
// the Orbis toolbar and nothing of Obsidian's, so a book in focus mode can be left for another tab
// and Obsidian's ← →, breadcrumb and ⋯ menu keep working above it.

import { Platform } from 'obsidian';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FocusMode, type FocusModeHost } from '../reader/FocusMode';
import { augmentDom } from './dom-augment';

augmentDom();
const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
// Obsidian's `hide` is a display flip; the value goes through a parameter, as `FocusMode.setImportant` does it.
const setDisplay = (el: HTMLElement, value: string) => el.style.setProperty('display', value);
proto.hide ??= function hide(this: HTMLElement) {
  setDisplay(this, 'none');
};
proto.show ??= function show(this: HTMLElement) {
  this.style.removeProperty('display');
};
proto.setCssStyles ??= function setCssStyles(this: HTMLElement, styles: Record<string, string>) {
  Object.assign(this.style, styles);
};
const g = globalThis as unknown as Record<string, unknown>;
g.activeDocument = document;
g.activeWindow = window;

const platform = Platform as unknown as { isMobile?: boolean };

/** A leaf as Obsidian builds one — its view header above the view's content — with a row of tabs elsewhere. */
function setup() {
  document.body.replaceChildren();
  const tabs = document.body.createDiv({ cls: 'workspace-tab-header-container' });
  return { ...addBook(), tabs };
}

/** A book's own leaf, and its focus mode. */
function addBook() {
  const leaf = document.body.createDiv({ cls: 'workspace-leaf' });
  const containerEl = leaf.createDiv({ cls: 'workspace-leaf-content' });
  const viewHeader = containerEl.createDiv({ cls: 'view-header' });
  const contentEl = containerEl.createDiv({ cls: 'view-content' });
  const toolbarEl = contentEl.createDiv({ cls: 'orbis-toolbar' });
  const hostEl = contentEl.createDiv({ cls: 'orbis-host' });
  const host = {
    containerEl,
    contentEl,
    hostEl,
    filterWrapperEl: null,
    historyNavEl: null,
    highlightDrawerRow: null,
    toolbarEl,
    foliateRenderer: null,
    focusBtn: null,
    focusProgressPlace: 'off',
    formatLocLabel: () => '45%',
    cycleProgressMode: () => undefined,
    clearActiveSelectionAndAnnotationUI: () => undefined,
    onFocusModeChanged: () => undefined,
    listeningControlsLocked: () => false,
    setNativeNavBar: (visible: boolean) => {
      device.statusBar = visible;
    },
    debug: () => undefined,
    releaseMobileHeightLock: () => undefined,
  } as unknown as FocusModeHost;
  return { host, focus: new FocusMode(host), viewHeader, contentEl, toolbarEl };
}

/** Whether the device's status bar shows, by the last book that asked. */
const device = { statusBar: true };

const hidden = (el: HTMLElement) => el.style.display === 'none';

describe('focus mode on a desktop', () => {
  beforeEach(() => {
    platform.isMobile = false;
  });

  it('hides the Orbis toolbar and none of Obsidian’s chrome', () => {
    const { focus, tabs, viewHeader, toolbarEl } = setup();
    focus.toggle();
    expect(hidden(toolbarEl)).toBe(true);
    expect(hidden(tabs)).toBe(false);
    expect(hidden(viewHeader)).toBe(false);
  });

  it('stays in its pane below the view header, and leaves it on exit', () => {
    const { focus, contentEl, toolbarEl } = setup();
    focus.toggle();
    expect(contentEl.hasClass('orbis-focus-in-pane')).toBe(true);
    focus.toggle();
    expect(contentEl.hasClass('orbis-focus-in-pane')).toBe(false);
    expect(contentEl.hasClass('orbis-focus-mode')).toBe(false);
    expect(hidden(toolbarEl)).toBe(false);
  });
});

describe('the progress indicator in focus mode', () => {
  it('is where the setting puts it, at once when that changes, and gone when it is off', () => {
    const { focus, host, contentEl } = setup();
    const shown = () => {
      const all = contentEl.querySelectorAll('.orbis-focus-progress');
      return [...all].map((el) => `${el.textContent} ${el.className.match(/is-progress-\w+/)?.[0] ?? 'center'}`);
    };
    const place = (to: string) => {
      (host as { focusProgressPlace: string }).focusProgressPlace = to;
      focus.placeProgress();
      return shown();
    };
    expect(place('left')).toEqual([]); // not in focus mode yet
    focus.toggle();
    expect(shown()).toEqual(['45% is-progress-left']);
    focus.setProgressText('46%');
    expect(place('right')).toEqual(['46% is-progress-right']);
    expect(place('off')).toEqual([]);
    expect(place('center')).toEqual(['45% center']);
    focus.toggle();
    expect(shown()).toEqual([]);
  });

  it('has the strip under the page to select while it is blank, and a name for a screen reader', () => {
    const { focus, host, contentEl } = setup();
    (host as { focusProgressPlace: string }).focusProgressPlace = 'center';
    focus.toggle();
    const chip = contentEl.querySelector<HTMLElement>('.orbis-focus-progress');
    const is = () => [chip?.hasClass('is-blank'), chip?.getAttribute('aria-label')];
    expect(is()).toEqual([false, '45%']);
    focus.setProgressText('');
    expect(is()).toEqual([true, 'Select to cycle progress mode']);
    focus.setProgressText('46%');
    expect(is()).toEqual([false, '46%']);
    expect(chip?.dataset.ignoreSwipe).toBeTruthy();
  });
});

describe('focus mode on a phone or tablet', () => {
  beforeEach(() => {
    platform.isMobile = true;
  });
  afterEach(() => {
    platform.isMobile = false;
  });

  it('takes the whole screen: the tabs and the view header go too, and come back on exit', () => {
    const { focus, tabs, viewHeader, contentEl } = setup();
    focus.toggle();
    expect(hidden(tabs)).toBe(true);
    expect(hidden(viewHeader)).toBe(true);
    expect(contentEl.hasClass('orbis-focus-in-pane')).toBe(false);
    focus.toggle();
    expect(hidden(tabs)).toBe(false);
    expect(hidden(viewHeader)).toBe(false);
  });
});

/** Obsidian 1.16's own bars on a phone are drawn over the page and follow a class on `body`, not the page's elements. */
describe('focus mode and the native bars', () => {
  const { body } = document;
  const barsHidden = () => body.classList.contains('is-hidden-nav');
  const settle = () => new Promise((r) => setTimeout(r, 0));
  let focus: FocusMode;

  beforeEach(() => {
    platform.isMobile = true;
    body.className = 'has-native-chrome';
    focus = setup().focus;
  });
  afterEach(() => {
    if (focus.isActive) focus.toggle();
    platform.isMobile = false;
    body.className = '';
  });

  it('hides them, again when Obsidian shows them, and shows them on exit', async () => {
    focus.toggle();
    expect(barsHidden()).toBe(true);
    body.classList.remove('is-hidden-nav');
    await settle();
    expect(barsHidden()).toBe(true);
    focus.toggle();
    await settle();
    expect(barsHidden()).toBe(false);
  });

  it('hides the status bar again when Obsidian shows it with them, as on a press on a page arrow', async () => {
    focus.toggle();
    body.classList.remove('is-hidden-nav');
    device.statusBar = true;
    await settle();
    expect([barsHidden(), device.statusBar]).toEqual([true, false]);
    // An open sidebar keeps both until it closes.
    const workspace = body.createDiv({ cls: 'workspace is-primary-sidedock-open' });
    body.classList.remove('is-hidden-nav');
    device.statusBar = true;
    await settle();
    expect([barsHidden(), device.statusBar]).toEqual([false, true]);
    workspace.className = 'workspace';
    slideClosed(workspace);
    await settle();
    expect([barsHidden(), device.statusBar]).toEqual([true, false]);
  });

  it('leaves them to an open sidebar, and hides them once it closes', async () => {
    const workspace = body.createDiv({ cls: 'workspace' });
    focus.toggle();
    workspace.className = 'workspace is-primary-sidedock-open';
    body.classList.remove('is-hidden-nav');
    await settle();
    expect(barsHidden()).toBe(false);
    workspace.className = 'workspace';
    slideClosed(workspace);
    await settle();
    expect(barsHidden()).toBe(true);
  });

  it('gives them back when the book closes with focus mode still on', async () => {
    focus.toggle();
    focus.dispose();
    expect(barsHidden()).toBe(false);
    // Nothing is left watching: a change of class on `body` doesn't hide them again.
    body.classList.add('is-phone');
    await settle();
    expect(barsHidden()).toBe(false);
  });

  it('gives the screen back while another tab is in front, and takes it again', async () => {
    const { focus: book, tabs, contentEl } = setup();
    const taken = () => [barsHidden(), hidden(tabs), !device.statusBar];
    book.toggle();
    expect(taken()).toEqual([true, true, true]);
    book.setOnScreen(false);
    // Nothing is left watching, whatever Obsidian changes.
    body.classList.add('is-phone');
    slideClosed(tabs);
    await settle();
    expect(taken()).toEqual([false, false, false]);
    expect(book.isActive && contentEl.hasClass('orbis-focus-mode')).toBe(true);
    book.setOnScreen(true);
    expect(taken()).toEqual([true, true, true]);
    book.toggle();
    expect(taken()).toEqual([false, false, false]);
  });

  it('keeps the screen between two books in focus mode, whichever hears of the change first', () => {
    const { focus: first, tabs } = setup();
    const { focus: second } = addBook();
    first.toggle();
    second.toggle();
    second.setOnScreen(true);
    first.setOnScreen(false);
    expect([barsHidden(), hidden(tabs), !device.statusBar]).toEqual([true, true, true]);
    first.setOnScreen(true);
    second.setOnScreen(false);
    expect([barsHidden(), hidden(tabs), !device.statusBar]).toEqual([true, true, true]);
    second.toggle(); // closed behind the first
    expect([barsHidden(), hidden(tabs), !device.statusBar]).toEqual([true, true, true]);
    first.toggle();
    expect([barsHidden(), hidden(tabs), !device.statusBar]).toEqual([false, false, false]);
  });

  it('gives the screen back to a third tab after two books in focus mode, whichever heard first', async () => {
    const { focus: first, tabs } = setup();
    const { focus: second } = addBook();
    first.toggle();
    first.setOnScreen(false);
    second.toggle();
    // Back to the first book, which takes the screen before the second hears that it is covered.
    first.setOnScreen(true);
    second.setOnScreen(false);
    await settle();
    expect([barsHidden(), hidden(tabs), !device.statusBar]).toEqual([true, true, true]);
    // The Library opens in front of both.
    first.setOnScreen(false);
    second.setOnScreen(false);
    await settle();
    expect([barsHidden(), hidden(tabs), !device.statusBar]).toEqual([false, false, false]);
  });

  it('stays out of Obsidian’s bars when the book is not in focus mode', () => {
    body.classList.add('is-hidden-nav');
    focus.setOnScreen(false);
    focus.setOnScreen(true);
    expect(barsHidden()).toBe(true);
  });

  it('touches nothing on an Obsidian with no native bars', async () => {
    body.className = '';
    focus.toggle();
    await settle();
    expect(body.className).toBe('');
    // A class of Obsidian's own from scrolling a note is left as it was.
    body.classList.add('is-hidden-nav');
    focus.toggle();
    expect(barsHidden()).toBe(true);
  });
});

/** The sidebar's slide ends with a style written on the workspace, which is what focus mode sees. */
function slideClosed(el: HTMLElement): void {
  el.style.setProperty('transform', 'translateX(0px)');
}

/**
 * What focus mode puts back on the elements above the book when it exits. It overrides a `transform` there, which
 * would trap the full-screen book; it used to restore each one's whole `style` as it was on entry.
 */
describe('focus mode exit, above the book', () => {
  beforeEach(() => {
    platform.isMobile = true;
  });
  afterEach(() => {
    platform.isMobile = false;
  });

  /** Obsidian's drawer slides the workspace with an inline transform; the value goes through a parameter, as above. */
  const slide = (el: HTMLElement, value: string) => el.style.setProperty('transform', value);

  /** The workspace as a phone's drawer leaves it, mid-slide, wrapped around the leaf. `.workspace-split` is the
   *  element a phone's log named: `workspace-split.transform: left (rewritten)`. */
  function slid() {
    const parts = setup();
    const leaf = document.querySelector<HTMLElement>('.workspace-leaf');
    const workspace = document.body.createDiv({ cls: 'workspace-split' });
    if (leaf) workspace.appendChild(leaf);
    slide(workspace, 'translateX(300px)');
    return { ...parts, workspace };
  }

  it('does not put back a slide Obsidian finished while the book was in focus mode', () => {
    // Read in Orbis Reader from the Files drawer: the book enters focus mode while the drawer is still closing.
    const { focus, workspace } = slid();
    focus.toggle();
    expect(workspace.style.getPropertyValue('transform')).toBe('none');
    slide(workspace, ''); // the drawer finishes closing — an empty value removes the declaration, ours included
    focus.toggle();
    expect(workspace.style.getPropertyValue('transform')).toBe('');
  });

  it('puts back what was there when nothing else touched it', () => {
    const { focus, workspace } = slid();
    focus.toggle();
    focus.toggle();
    expect(workspace.style.getPropertyValue('transform')).toBe('translateX(300px)');
  });
});
