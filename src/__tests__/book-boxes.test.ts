// Drop caps and boxes with a width: which ones are tagged, and the rules they get.

import { beforeEach, describe, expect, it } from 'vitest';
import { tagBodyText } from '../reader/body-text';
import { bookBoxesCss, DROP_CAP, dropCapFit, OWN_WIDTH } from '../reader/book-boxes';

const STYLE = `p { font-size: 20px; line-height: 30px }
  .letter { float: left; font-size: 50px }
  .own { float: left; font-size: 50px; line-height: 45px }
  .small { float: left; font-size: 22px }
  .large { font-size: 50px }`;

/** Lays `html` into the page's own document, which has the window that the pass reads styles through. */
function chapter(html: string): void {
  delete document.documentElement.dataset.orbisBodyText;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.replaceChildren(style);
  const page = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...Array.from(page.body.childNodes).map((n) => document.importNode(n, true)));
  tagBodyText(document);
}
const capped = () => Array.from(document.querySelectorAll(`.${DROP_CAP}`)).map((el) => el.textContent?.trim());

describe('what counts as a drop cap', () => {
  beforeEach(() => document.body.removeAttribute('style'));

  it('is a large floated letter that starts a paragraph', () => {
    chapter('<p><span class="letter">I</span>t was late.</p>');
    expect(capped()).toEqual(['I']);
    expect(document.querySelector<HTMLElement>(`.${DROP_CAP}`)?.style.getPropertyValue('--orbis-drop-cap-size')).toBe(
      '2.50'
    );
  });

  it('may have an empty anchor before it, an element around it or a quotation mark with it', () => {
    chapter(`<p><a id="p1"></a><span class="letter">A</span>nd so.</p>
      <p><b><span class="letter">B</span></b>ut no.</p>
      <p><span class="letter">\n<span>“C</span></span>ome in.”</p>`);
    expect(capped()).toEqual(['A', 'B', '“C']);
  });

  it('is not a letter whose line height the book sets', () => {
    chapter('<p><span class="own">I</span>t was late.</p>');
    expect(capped()).toEqual([]);
  });

  it('is not a letter that does not float, one of ordinary size, a floated note or a letter in mid-sentence', () => {
    chapter(`<p><span class="large">I</span>t was late.</p>
      <p><span class="small">I</span>t was late.</p>
      <p><span class="letter">A note</span> It was late.</p>
      <p>It was <span class="letter">l</span>ate.</p>
      <p><a id="p2"></a>It was <span class="letter">l</span>ate.</p>`);
    expect(capped()).toEqual([]);
  });
});

describe('boxes directly in the page', () => {
  it('keep their margins when the book gives them a width, and the page keeps its display', () => {
    chapter('<div id="a" style="width: 550px"><p>Caption</p></div><div id="b"><p>Text</p></div>');
    expect(document.getElementById('a')?.classList.contains(OWN_WIDTH)).toBe(true);
    expect(document.getElementById('b')?.classList.contains(OWN_WIDTH)).toBe(false);
    expect(document.body.style.display).toBe('');
  });
});

describe('the rules', () => {
  it('put a drop cap lower as the lines spread', () => {
    const down = (lineHeight: number) => /calc\((-?[\d.]+)em/.exec(bookBoxesCss(lineHeight)[0])?.[1];
    expect([1, 1.5, 2].map(down)).toEqual(['0.125', '0.375', '0.625']);
  });
});

describe('fitting a drop cap to its font', () => {
  // A font with capitals 0.66 of its size, at the paragraph's 20px and at the letter's size.
  const at = (size: number) => ({ ascent: size * 0.9, descent: size * 0.2, capital: size * 0.66 });
  /** Where the letter's top and foot come out in the paragraph, and where the first line's capitals start. */
  const placed = (size: number, line: number) => {
    const fit = dropCapFit(at(20), at(size), size, line);
    const own = at(fit.fontSize);
    const baseline = fit.marginTop + (fit.lineHeight - own.ascent - own.descent) / 2 + own.ascent;
    const first = (line - at(20).ascent - at(20).descent) / 2 + at(20).ascent;
    return { fit, top: baseline - own.capital, foot: baseline, capitals: first - at(20).capital, first };
  };

  it('puts its top level with the capitals and its foot on the second line, at ordinary line spacing', () => {
    for (const line of [20, 30, 40]) {
      const { top, foot, capitals, first } = placed(50, line);
      expect(top).toBeCloseTo(capitals);
      expect(foot).toBeCloseTo(first + line);
    }
  });

  it('covers three lines when the book makes it that large', () => {
    const { top, foot, capitals, first } = placed(90, 25);
    expect(top).toBeCloseTo(capitals);
    expect(foot).toBeCloseTo(first + 50);
  });

  it('grows only so far when the lines are far apart, and still starts level', () => {
    const { fit, top, capitals } = placed(50, 60);
    expect(fit.fontSize).toBeCloseTo(85);
    expect(top).toBeCloseTo(capitals);
  });
});
