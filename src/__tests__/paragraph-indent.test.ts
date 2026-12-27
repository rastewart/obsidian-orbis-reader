// Paragraph indent: its values and rules, and which of a chapter's paragraphs it changes.

import { describe, expect, it } from 'vitest';
import { PARAGRAPH_INDENTS, paragraphIndentCss, parseParagraphIndent } from '../paragraph-indent';
import { tagBodyText } from '../reader/body-text';
import { INDENT, INDENT_FIRST } from '../reader/paragraph-indents';

describe('the setting', () => {
  it("reads anything missing or unreadable as the book's", () => {
    for (const v of [null, undefined, '', 'huge']) expect(parseParagraphIndent(v)).toBe('book');
    for (const v of PARAGRAPH_INDENTS) expect(parseParagraphIndent(v)).toBe(v);
  });

  it("writes nothing for the book's indent, and one length for each other value", () => {
    expect(paragraphIndentCss('book')).toEqual([]);
    const length = (rules: string[]) => /text-indent: (\S+) !important/.exec(rules[0])?.[1];
    expect((['none', 'small', 'medium', 'large'] as const).map((v) => length(paragraphIndentCss(v)))).toEqual([
      '0',
      '1em',
      '1.5em',
      '2em',
    ]);
  });
});

const STYLE = `p, div.text { font-size: 20px; margin: 0 }
  .in { text-indent: 30px }
  .spaced { margin: 20px 0 }
  .scene { margin-top: 20px }
  .hang { text-indent: -30px; margin-left: 30px }
  .poem { margin-left: 60px }
  .wide { margin-top: 40px }
  .letter { float: left; font-size: 50px }`;

/** The chapter's paragraphs by their text: `=` for one the setting indents, `-` for one that starts a run. */
function chapter(html: string): string[] {
  delete document.documentElement.dataset.orbisBodyText;
  const style = document.createElement('style');
  style.textContent = STYLE;
  document.head.replaceChildren(style);
  const page = new DOMParser().parseFromString(html, 'text/html');
  document.body.replaceChildren(...Array.from(page.body.childNodes).map((n) => document.importNode(n, true)));
  tagBodyText(document);
  return Array.from(document.querySelectorAll(`.${INDENT}`)).map(
    (el) => `${el.classList.contains(INDENT_FIRST) ? '-' : '='}${el.textContent?.trim()}`
  );
}

describe('which paragraphs start a run', () => {
  it('is the first after a heading, a picture, a rule or a blank line', () => {
    expect(
      chapter(`<h2>One</h2><p class="in">a</p><p class="in">b</p>
        <p><img src="x.png"></p><p class="in">c</p><p class="in">d</p>
        <hr><p class="in">e</p><p class="in">f</p>
        <p>&nbsp;</p><p class="in">g</p><p class="in">h</p>`)
    ).toEqual(['-a', '=b', '-c', '=d', '-e', '=f', '-g', '=h']);
  });

  it('is one with more space above it than usual, from its own margin or a box around it', () => {
    expect(
      chapter(`<p class="in">a</p><p class="in">b</p><p class="in">c</p><p class="in scene">d</p><p class="in">e</p>
        <div class="wide"><p class="in">f</p><p class="in">g</p></div>`)
    ).toEqual(['=a', '=b', '=c', '-d', '=e', '-f', '=g']);
  });

  it('is one without an indent, in a book that indents the others', () => {
    expect(chapter('<h2>One</h2><p>a</p><p class="in">b</p><p>c</p><p class="in">d and more</p>')).toEqual([
      '-a',
      '=b',
      '-c',
      '=d and more',
    ]);
  });

  it('is only the first where the book sets its paragraphs apart with space', () => {
    const p = (text: string) => `<p class="spaced">${text}</p>`;
    expect(chapter(`<h2>One</h2>${p('a')}${p('b')}${p('c')}`)).toEqual(['-a', '=b', '=c']);
  });

  it('is not the first in a file that carries a chapter on, which the book indents', () => {
    expect(chapter('<p class="in">a</p><p class="in">b</p>')).toEqual(['=a', '=b']);
    expect(chapter('<p>a</p><p>b</p>')).toEqual(['-a', '=b']);
  });

  it('is one with a drop cap', () => {
    expect(chapter('<p class="in">a</p><p class="in"><span class="letter">b</span></p><p class="in">c</p>')).toEqual([
      '=a',
      '-b',
      '=c',
    ]);
  });

  it('does not follow from an anchor, a page marker, an empty paragraph or a box around each paragraph', () => {
    expect(
      chapter(`<p class="in">a</p><a id="x"></a><p class="in">b</p><div id="p12"></div><p class="in">c</p>
        <p></p><p class="in">d<img src="x.png"><br>e</p><p class="in">f</p>
        <div><p class="in">g</p></div><div><p class="in">h</p></div>`)
    ).toEqual(['=a', '=b', '=c', '=de', '=f', '=g', '=h']);
  });
});

describe('what is between two paragraphs', () => {
  const between = (html: string) =>
    chapter(`<h2>One</h2><p class="in">a</p><p class="in">b</p>${html}<p class="in">c</p>`).at(-1);

  it('is passed over when it takes no room or the book hides it', () => {
    for (const html of [
      '<div id="p12">\n</div>',
      '<p> </p>',
      '<p><a id="x"></a>\n</p>',
      '<h3 style="display: none">x</h3>',
      '<div style="display: none"><p class="in">x</p><hr></div>',
    ])
      expect(between(html), html).toBe('=c');
  });

  it('is a scene break when it has no letters or numbers, and has no indent of its own', () => {
    for (const html of ['<p class="in">* * *</p>', '<p>⁂</p>', '<div class="text">—</div>', '<p>&nbsp;</p>'])
      expect(between(html), html).toBe('-c');
    expect(chapter('<p class="in">a</p><p class="in">* * *</p><p class="in">b</p>')).toEqual(['=a', '-b']);
  });

  it('is a paragraph like the others when it is speech or a number', () => {
    for (const html of ['<p class="in">“…”</p>', '<p class="in">"?"</p>', '<p class="in">1984</p>'])
      expect(between(html), html).toBe('=c');
  });

  it('is part of a quotation when the break is inside one', () => {
    expect(between('<blockquote><p>q</p><p>* * *</p><p>r</p></blockquote>')).toBe('=c');
  });
});

describe('what keeps the book’s own indent', () => {
  it('is a quotation, a list, a table, a caption and a hanging line', () => {
    expect(
      chapter(`<p class="in">a</p><p class="in">b</p><blockquote><p>q</p></blockquote><ul><li><p>l</p></li></ul>
        <table><tr><td><p>t</p></td></tr></table><figure><figcaption><p>f</p></figcaption></figure>
        <p class="hang">h</p><p class="in">c</p>`)
    ).toEqual(['=a', '=b', '-c']);
  });

  it('is followed by a paragraph the book’s own indent decides, unless a break comes between', () => {
    const quote = '<blockquote><p>q<br>r</p></blockquote>';
    expect(
      chapter(`<h2>One</h2>${quote}<p class="in">a</p><p class="in">b</p>${quote}<p class="in">c</p>${quote}<p>d</p>
        <p class="in">e</p>${quote}<hr><p class="in">f</p>`)
    ).toEqual(['-a', '=b', '=c', '-d', '=e', '-f']);
  });

  it('is verse and any text set in from the rest, by its own margin or a box around it', () => {
    expect(
      chapter(`<p class="in">some running text</p><div class="poem"><p>v</p><p>w</p></div>
        <p class="in">more of it</p><p class="poem">x</p>`)
    ).toEqual(['=some running text', '=more of it']);
  });

  it('is a contents page of links, but not a paragraph with a link in it', () => {
    expect(
      chapter('<p>See <a href="#n">a note</a>.</p><p>And so.</p><p><a href="#1">One</a></p><p><a href="#2">Two</a></p>')
    ).toEqual(['-See a note.', '=And so.']);
  });

  it('is not all the text of a book that sets every paragraph in', () => {
    expect(chapter('<div class="poem"><h2>One</h2><p>a</p><p>b</p></div>')).toEqual(['-a', '=b']);
  });
});
