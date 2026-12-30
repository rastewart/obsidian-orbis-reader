// The Next section button: after the section in foliate's scroller, and only where the book goes on. The scroller here is
// a stand-in for the paginator's. The real one is in e2e/tests/auto-scroll.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RawSection } from '../reader/foliate-view';
import { NextSectionButton } from '../reader/NextSectionButton';
import { augmentDom } from './dom-augment';

augmentDom();

describe('the Next section button', () => {
  let renderer: HTMLElement & { scrolled: boolean; scrollProp: string };
  let scroller: HTMLElement;
  let sections: RawSection[];
  let next: NextSectionButton;
  const pressed = vi.fn();
  const button = () => scroller.querySelector('button');

  /** As foliate does: the old section's element goes, the new one is added at the end, and `load` fires later. */
  const added = (): Document => {
    scroller.querySelector('div')?.remove();
    const view = scroller.appendChild(document.createElement('div'));
    const doc = document.implementation.createHTMLDocument();
    Object.defineProperty(doc, 'defaultView', {
      value: { frameElement: view.appendChild(document.createElement('span')) },
    });
    return doc;
  };
  const load = (index: number, doc = added()) =>
    renderer.dispatchEvent(new CustomEvent('load', { detail: { doc, index } }));
  const relocate = () => renderer.dispatchEvent(new Event('relocate'));

  beforeEach(() => {
    vi.clearAllMocks();
    renderer = Object.assign(document.createElement('div'), { scrolled: true, scrollProp: 'scrollTop' });
    renderer.setAttribute('exportparts', 'head,foot');
    document.body.replaceChildren(renderer);
    scroller = renderer.appendChild(document.createElement('section'));
    sections = [{}, {}, {}];
    next = new NextSectionButton({ sections: () => sections, pressed });
    next.follow(renderer);
  });

  it('comes after the section, and stays the last thing as sections change', async () => {
    load(0);
    expect(scroller.lastElementChild).toBe(button());
    expect(button()?.textContent).toBe('Next section');
    const doc = added();
    await Promise.resolve();
    expect(button()).toBeNull(); // not above the section while that loads
    load(1, doc);
    expect(scroller.lastElementChild).toBe(button());
    expect(scroller.querySelectorAll('button')).toHaveLength(1);
  });

  it('is not there after the last section to read', () => {
    load(2);
    expect(button()).toBeNull();
    sections = [{}, {}, { linear: 'no' }];
    load(1);
    expect(button()).toBeNull();
    expect(next.goesOn()).toBe(false);
    load(0);
    expect(button()).not.toBeNull();
  });

  it('is only in Scrolled mode, and not in a book set in vertical lines', () => {
    renderer.scrolled = false;
    load(0);
    expect(button()).toBeNull();
    renderer.scrolled = true;
    relocate();
    expect(button()).not.toBeNull();
    renderer.scrollProp = 'scrollLeft';
    relocate();
    expect(button()).toBeNull();
    expect(next.furthest()).toBeUndefined();
  });

  it('can be styled from outside, and keeps what foliate lets out', () => {
    load(0);
    load(1);
    expect(renderer.getAttribute('exportparts')).toBe('head,foot,orbis-next-section');
    expect(button()?.getAttribute('part')).toBe('orbis-next-section');
  });

  it('goes on when pressed, from the very end of the section', () => {
    load(0);
    Object.defineProperty(scroller, 'scrollHeight', { value: 900 });
    const outside = vi.fn();
    renderer.addEventListener('click', outside);
    button()?.click();
    expect(scroller.scrollTop).toBe(900);
    expect(pressed).toHaveBeenCalledTimes(1);
    expect(outside).not.toHaveBeenCalled();
  });

  it('knows whether a point on the screen is on it', () => {
    expect(next.isAt(50, 50)).toBe(false);
    load(0);
    const rect = { left: 40, right: 60, top: 40, bottom: 60 } as DOMRect;
    vi.spyOn(button() as HTMLElement, 'getBoundingClientRect').mockReturnValue(rect);
    expect(next.isAt(50, 50)).toBe(true);
    expect(next.isAt(50, 70)).toBe(false);
  });

  it('is gone with the book', () => {
    load(0);
    next.dispose();
    expect(button()).toBeNull();
  });
});
