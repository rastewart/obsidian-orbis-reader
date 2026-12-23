import { afterEach, describe, expect, it } from 'vitest';
import { FOCUS_PAGE_MARGIN, setReaderBottomSpace, setReaderTopSpace } from '../reader/top-space';

/**
 * The reservation is arithmetic over two numbers that live in different places — the bar's measured height and
 * the blank Foliate is already leaving — and getting it wrong is invisible on a desktop, because the padding is
 * only ever applied in focus mode on a device. It shipped wrong for exactly that reason: a 56px bar opened 116px
 * of blank above the text, and it took a photograph of a phone to notice.
 */
const barOf = (height: number): HTMLElement => {
  const el = document.createElement('div');
  el.getBoundingClientRect = () => ({ height }) as DOMRect;
  return el;
};

describe('setReaderTopSpace', () => {
  it('reserves only what the page is not already leaving', () => {
    const renderer = document.createElement('div');
    // A 56px bar wants 12px of air under it. Foliate's own margin row supplies 28 of that 68, so 40 is left to
    // reserve — NOT 68, which is what the bar cost before the clamp and is the whole of the reported fault.
    setReaderTopSpace(renderer, barOf(56), true);
    expect(renderer.style.paddingTop).toBe(`${56 + 12 - FOCUS_PAGE_MARGIN}px`);
  });

  it('reserves nothing for a bar the page already has room for', () => {
    const renderer = document.createElement('div');
    // Shorter than the margin: the blank is already enough, so pushing the text down at all would be the same
    // double-count in miniature. Clamped at zero rather than going negative, which would pull text UP into the
    // bar — the failure the subtraction could have introduced.
    setReaderTopSpace(renderer, barOf(10), true);
    expect(renderer.style.paddingTop).toBe('0px');
  });

  it('releases the reservation outright when the bar closes', () => {
    const renderer = document.createElement('div');
    setReaderTopSpace(renderer, barOf(56), true);
    setReaderTopSpace(renderer, barOf(56), false);
    // Empty, not `0px`: the property has to leave the element so nothing of focus mode's geometry survives into
    // normal mode, where Foliate's own margin governs.
    expect(renderer.style.paddingTop).toBe('');
  });

  it('errs upward while the bar has no height to measure yet', () => {
    const renderer = document.createElement('div');
    // First frame: the bar exists but has not laid out. Reserving nothing would put it on top of the line being
    // read, so the fallback still errs high — and is clamped by the same margin as everything else.
    setReaderTopSpace(renderer, barOf(0), true);
    expect(renderer.style.paddingTop).toBe(`${96 - FOCUS_PAGE_MARGIN}px`);
  });
});

const rendererIn = (flow: 'paginated' | 'scrolled'): HTMLElement => {
  const el = document.createElement('div');
  el.setAttribute('flow', flow);
  return el;
};

describe('setReaderBottomSpace', () => {
  it('stops scrolled text where a page stops, in focus mode', () => {
    // Foliate's scroller covers its margin rows, so without this the text ran under the progress chip.
    const renderer = rendererIn('scrolled');
    setReaderBottomSpace(renderer, null, renderer.getAttribute('flow'), true);
    expect(renderer.style.paddingBottom).toBe(`${FOCUS_PAGE_MARGIN}px`);
  });

  it('adds nothing to a paged book, whose margin row already stops it', () => {
    // Padding here would be the margin paid twice: 28px more blank under every page.
    const renderer = rendererIn('paginated');
    setReaderBottomSpace(renderer, null, renderer.getAttribute('flow'), true);
    expect(renderer.style.paddingBottom).toBe('');
  });

  it('follows the flow when it changes inside focus mode', () => {
    const renderer = rendererIn('scrolled');
    setReaderBottomSpace(renderer, null, renderer.getAttribute('flow'), true);
    renderer.setAttribute('flow', 'paginated');
    setReaderBottomSpace(renderer, null, renderer.getAttribute('flow'), true);
    expect(renderer.style.paddingBottom).toBe('');
  });

  it('goes by the setting while the renderer is flipped to reload the book', () => {
    // A font change flips the attribute for a frame. The space changing with it left every page 48px short.
    const renderer = rendererIn('scrolled');
    setReaderBottomSpace(renderer, null, 'paginated', true);
    expect(renderer.style.paddingBottom).toBe('');
  });

  it('leaves nothing behind outside focus mode', () => {
    // Normal mode's indicator is on the toolbar; nothing floats over the bottom of the text there.
    const renderer = rendererIn('scrolled');
    setReaderBottomSpace(renderer, null, renderer.getAttribute('flow'), true);
    setReaderBottomSpace(renderer, null, renderer.getAttribute('flow'), false);
    expect(renderer.style.paddingBottom).toBe('');
  });
});

/** Obsidian 1.16 on a phone: its buttons are drawn over the bottom of the page, where its hidden navbar is laid out. */
describe('setReaderBottomSpace, with native buttons over the page', () => {
  const { body, documentElement } = document;

  /** The page's bottom at 860, and the buttons' top `over` px above it. */
  function phone(over: number, cls = 'has-native-chrome') {
    body.className = cls;
    const navbar = document.createElement('div');
    navbar.className = 'mobile-navbar';
    const size = { offsetTop: 860 - over, offsetHeight: 64 };
    for (const [name, value] of Object.entries(size))
      Object.defineProperty(navbar, name, { get: () => (navbar.hidden ? 0 : value) });
    const host = document.createElement('div');
    host.getBoundingClientRect = () => ({ bottom: 860 }) as DOMRect;
    body.replaceChildren(navbar, host);
    return { navbar, host };
  }
  const padding = (renderer: HTMLElement, host: HTMLElement, focus = false) => {
    setReaderBottomSpace(renderer, host, renderer.getAttribute('flow'), focus);
    return renderer.style.paddingBottom;
  };
  afterEach(() => {
    body.replaceChildren();
    body.className = '';
    documentElement.style.removeProperty('--keyboard-height');
  });

  it('adds to a page only what its margin is short of', () => {
    // The Android phone this was seen on: buttons 63px up, a 48px margin, and the last line behind them.
    expect(padding(rendererIn('paginated'), phone(63).host)).toBe('19px');
    expect(padding(rendererIn('paginated'), phone(30).host)).toBe('');
  });

  it('gives scrolled text the whole of it, having no margin', () => {
    expect(padding(rendererIn('scrolled'), phone(63).host)).toBe('67px');
  });

  it('adds nothing on an Obsidian without them, nor for a bar down the side', () => {
    expect(padding(rendererIn('paginated'), phone(63, '').host)).toBe('');
    expect(padding(rendererIn('scrolled'), phone(63, 'has-native-chrome has-native-bar').host)).toBe('');
  });

  it('keeps what is there while the buttons cannot be measured', () => {
    const renderer = rendererIn('paginated');
    const { navbar, host } = phone(63);
    padding(renderer, host);
    documentElement.style.setProperty('--keyboard-height', '300px');
    expect(padding(renderer, host)).toBe('19px');
    documentElement.style.removeProperty('--keyboard-height');
    navbar.hidden = true;
    expect(padding(renderer, host)).toBe('19px');
  });

  it('gives it up in focus mode, which hides them', () => {
    const renderer = rendererIn('paginated');
    const { host } = phone(63);
    padding(renderer, host);
    expect(padding(renderer, host, true)).toBe('');
  });
});
