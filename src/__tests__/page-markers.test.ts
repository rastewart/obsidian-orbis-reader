// Page breaks in the text: which page markers are drawn, how, and when. See src/reader/page-markers.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PageTarget } from '../reader/page-index';

const settings: Record<string, unknown> = {};
vi.mock('../device-settings', () => ({ deviceSetting: (key: string) => settings[key] }));

const { markerKind, markPageBreaks, PAGE_BREAK_CSS, PageBreakMarkers, unmarkPageBreaks } = await import(
  '../reader/page-markers'
);

/** A section in a frame, as the reader has it: a document with a window, which reads the book's CSS. */
function section(body: string, css = ''): Document {
  const frame = document.createElement('iframe');
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  const style = doc.createElement('style');
  style.textContent = css;
  doc.head.appendChild(style);
  const parsed = new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html');
  doc.body.replaceChildren(...Array.from(parsed.body.childNodes, (n) => doc.importNode(n, true)));
  return doc;
}

const target = (index: number, label: string, anchor: string | null): PageTarget => ({ index, label, anchor });

describe('markerKind', () => {
  it('draws an empty marker, and one round the page’s text', () => {
    const doc = section('<p>a <span id="p3"></span> b</p><p id="p4">A paragraph that is the start of page four.</p>');
    expect(markerKind(doc.getElementById('p3')!)).toBe('empty');
    expect(markerKind(doc.getElementById('p4')!)).toBe('wrap');
  });

  it('leaves a page number the book prints, and draws one it hides', () => {
    const doc = section(
      '<span id="shown">[12]</span><span id="none" class="pb">13</span><span id="sr" class="sr">14</span>',
      '.pb { display: none } .sr { position: absolute }'
    );
    expect(markerKind(doc.getElementById('shown')!)).toBeNull();
    expect(markerKind(doc.getElementById('none')!)).toBe('hidden');
    expect(markerKind(doc.getElementById('sr')!)).toBe('hidden');
  });

  it('leaves an element that cannot draw ::before', () => {
    const doc = section('<p>a<br id="p5">b<hr id="p6"></p>');
    expect(markerKind(doc.getElementById('p5')!)).toBeNull();
    expect(markerKind(doc.getElementById('p6')!)).toBeNull();
  });
});

describe('markPageBreaks', () => {
  it('labels each marker the book has, and only those', () => {
    const doc = section('<h1><span id="p1"></span>One</h1><p>text <a name="p2"></a> more</p><span id="p3">[3]</span>');
    const marked = markPageBreaks(doc, [
      target(0, '1', 'p1'),
      target(1, '2', 'p2'), // by name, as an EPUB 2 anchor can be
      target(2, '3', 'p3'), // the book prints it
      target(3, '4', 'missing'),
      target(4, '5', null), // a whole file: no marker
    ]);
    expect(marked).toBe(2);
    expect(doc.getElementById('p1')!.getAttribute('data-orbis-page')).toBe('| p. 1 ›');
    expect(doc.getElementsByName('p2')[0].getAttribute('data-orbis-page')).toBe('| p. 2 ›');
    expect(doc.getElementById('p3')!.hasAttribute('data-orbis-page')).toBe(false);
    unmarkPageBreaks(doc);
    expect(doc.querySelectorAll('[data-orbis-page], [data-orbis-page-kind]').length).toBe(0);
  });

  it('adds no node and no text', () => {
    const doc = section('<p>a <span id="p3"></span> b</p>');
    const before = doc.body.innerHTML.replace(/ data-orbis-page(-kind)?="[^"]*"/g, '');
    markPageBreaks(doc, [target(0, 'iii', 'p3')]);
    expect(doc.body.innerHTML.replace(/ data-orbis-page(-kind)?="[^"]*"/g, '')).toBe(before);
    expect(doc.body.textContent).toBe('a  b');
  });
});

describe('PAGE_BREAK_CSS', () => {
  it('hides the drawn text from a screen reader, with a fallback for an engine without alternative text', () => {
    expect(PAGE_BREAK_CSS).toContain('content: attr(data-orbis-page) !important;');
    expect(PAGE_BREAK_CSS).toContain('content: attr(data-orbis-page) / "" !important;');
    expect(PAGE_BREAK_CSS).toContain('0.7rem');
  });
});

describe('PageBreakMarkers', () => {
  const targets = () => new Map([[2, [target(0, '7', 'p7')]]]);
  beforeEach(() => {
    settings.showPageBreaks = false;
    settings.pageNumbersOrLocations = 'pages';
  });

  it('is off by default, and takes the labels off', () => {
    const doc = section('<span id="p7" data-orbis-page="| p. 7 ›"></span>');
    const markers = new PageBreakMarkers(targets);
    expect(markers.apply(doc, 2)).toBe('');
    expect(doc.getElementById('p7')!.hasAttribute('data-orbis-page')).toBe(false);
  });

  it('marks a section when on, and adds the CSS only where it marked', () => {
    settings.showPageBreaks = true;
    const markers = new PageBreakMarkers(targets);
    const doc = section('<span id="p7"></span>');
    expect(markers.apply(doc, 2)).toBe(PAGE_BREAK_CSS);
    expect(doc.getElementById('p7')!.getAttribute('data-orbis-page')).toBe('| p. 7 ›');
    expect(markers.apply(section('<p>no pages here</p>'), 3)).toBe('');
  });

  it('draws nothing with Locations', () => {
    settings.showPageBreaks = true;
    settings.pageNumbersOrLocations = 'locations';
    expect(new PageBreakMarkers(targets).apply(section('<span id="p7"></span>'), 2)).toBe('');
  });

  it('says when the settings have changed what the sections show', () => {
    const markers = new PageBreakMarkers(targets);
    markers.apply(section('<span id="p7"></span>'), 2);
    expect(markers.changed()).toBe(false);
    settings.showPageBreaks = true;
    expect(markers.changed()).toBe(true);
    markers.apply(section('<span id="p7"></span>'), 2);
    expect(markers.changed()).toBe(false);
    settings.pageNumbersOrLocations = 'locations';
    expect(markers.changed()).toBe(true);
  });
});
