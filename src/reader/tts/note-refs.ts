// The footnote numbers in a section, so listening can leave them out.
//
// Spoken, a note number is noise, and it hides the end of its sentence: `Intl.Segmenter` reads "founded early.12 It
// grew" as one sentence. So `tts-blocks.ts` splits the text as if the number were spaces, and leaves it out of what
// the voice is sent.
//
// **Only a link counts, and only some links.** A superscript that isn't a link may be a power or a chemical formula.
// A linked number with a space before it is nearly always a page number, in an index or in "see page 52". Where the
// two can't be told apart the number is read, which is the smaller mistake.
//
// **From the HTML alone, never from computed styles.** A recording is made from a copy of the section that has none,
// and live listening and recordings have to split the text in the same places.

const NOTE_SHAPED = /^[[(]?(?:\d{1,3}|[*†‡§¶]+|[a-z])[\])]?\.?$/i;
const INTERNAL_LINK = /^(?![a-z][a-z\d+.-]*:)[^#]*#./i;

/** What a plain number may follow to be a note: not a digit, "p.", an opening bracket, a dash or a slash. */
const PAGE_NUMBER_BEFORE = /(?:\d[,.;:]?|\dn|\bpp?\.|[([\-–—/])$/i;

const cache = new WeakMap<Document, ReadonlySet<Node>>();

/** The text nodes that hold a note reference. `blocks` is a selector for the elements a paragraph can be. */
export function noteRefText(doc: Document, blocks: string): ReadonlySet<Node> {
  const known = cache.get(doc);
  if (known) return known;
  const found = new Set<Node>();
  for (const a of Array.from(doc.querySelectorAll('a[href]'))) {
    if (!isNoteRef(a, blocks)) continue;
    const walker = doc.createTreeWalker(a, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) found.add(n);
  }
  cache.set(doc, found);
  return found;
}

function isNoteRef(a: Element, blocks: string): boolean {
  if (!INTERNAL_LINK.test(a.getAttribute('href')?.trim() ?? '')) return false;
  const text = (a.textContent ?? '').trim();
  const typed = isTyped(a);
  if (!(typed ? text.length > 0 && text.length <= 6 : NOTE_SHAPED.test(text))) return false;
  if (typed) return true;
  const block = a.closest(blocks);
  const before = textBefore(a, block ?? a.ownerDocument.body);
  // It opens its paragraph: a note's own label, or a verse number.
  if (!before.trim()) return false;
  if (a.querySelector('sup') || a.closest('sup')) return true;
  if (/^[[(*†‡§¶]/.test(text)) return true;
  if (!/^\d/.test(text) || /\s$/.test(before)) return false;
  return !PAGE_NUMBER_BEFORE.test(before) || (before.endsWith('[') && textAfter(a).startsWith(']'));
}

function isTyped(a: Element): boolean {
  const type = a.getAttribute('epub:type') ?? a.getAttributeNS('http://www.idpf.org/2007/ops', 'type') ?? '';
  return /\bnoteref\b/i.test(type) || /\bdoc-noteref\b/i.test(a.getAttribute('role') ?? '');
}

/** The last few characters before `a` in its paragraph, reaching back until some of them aren't spaces. */
function textBefore(a: Element, root: Element | null): string {
  if (!root) return '';
  const walker = a.ownerDocument.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  walker.currentNode = a;
  let out = '';
  for (let n = walker.previousNode(); n && out.trim().length < 3; n = walker.previousNode()) {
    out = (n.nodeValue ?? '').slice(-40) + out;
  }
  return out;
}

const textAfter = (a: Element): string => a.nextSibling?.textContent ?? '';

/** Stands for a character that isn't spoken. From the private use area, so no book's text holds it. */
const SILENT = '\uE000';
/**
 * References in a row with what separates them, and a bracket on each side. `silenceRun` decides what of it is silent: a
 * pattern that did it all took seconds over a crafted book, since it tried every way to divide a long row.
 */
const RUN = /[[(]?[\uE000\s,;–-]+[\])]?/g;

/** Silent from the first reference to the last, and the brackets too when both are there, right beside them. */
function silenceRun(run: string): string {
  const first = run.indexOf(SILENT);
  if (first < 0) return run;
  if (/^[[(]\uE000/.test(run) && /\uE000[\])]$/.test(run)) return SILENT.repeat(run.length);
  const end = run.lastIndexOf(SILENT) + 1;
  return run.slice(0, first) + SILENT.repeat(end - first) + run.slice(end);
}

/**
 * `text` with every note reference silenced, the same length as before so offsets still map onto the text nodes.
 * `parts` are the text nodes it was joined from, in order, with the characters each one gave.
 */
export function silenceNoteRefs(parts: readonly { node: Node; text: string }[], refs: ReadonlySet<Node>): string {
  if (!refs.size || !parts.some((p) => refs.has(p.node))) return parts.map((p) => p.text).join('');
  return parts
    .map((p) => (refs.has(p.node) ? p.text.replace(/\S/g, SILENT) : p.text))
    .join('')
    .replace(RUN, silenceRun);
}

/** Silenced text as the sentence and word splitters should see it. */
export const asSpaces = (text: string): string => text.replaceAll(SILENT, ' ');

/** Silenced text as it is spoken. */
export const spoken = (text: string): string => text.replaceAll(SILENT, '');
