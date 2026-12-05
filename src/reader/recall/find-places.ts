// Finding every place a recall list entry appears in one section of the book.
//
// The rules for what counts as the same word are Look-up's, so an entry is found where the reader would have looked
// it up. Raise `RECALL_RULES_VERSION` when a change here would find a different set of places. See
// docs/design/look-up-recall-list.md, Every place it appears.

import { fromRange as cfiFromRange, joinIndir as cfiJoinIndir } from 'foliate-js/epubcfi.js';
import { plainWords } from '../../recall/recall-entry';
import type { FoundPlace } from '../../recall/recall-index';
import { lookupCandidates } from '../lookup/DictionaryService';
import { getReadingUnits } from '../tts/tts-blocks';

/**
 * Words are split at spaces and at dashes, which books set without spaces around them: *Havisham—who* holds the name
 * *Havisham*.
 */
const WORD = /[^\s–—]+/gu;

/** The keys being searched for, by how many words they have, so each run of words is looked at once. */
export type Wanted = Map<number, { heads: Map<string, string>; words: Map<string, string> }>;

/** Sort `keys` (see `searchKey`) for searching. */
export function wantedFor(keys: readonly string[]): Wanted {
  const out: Wanted = new Map();
  for (const key of keys) {
    const value = key.slice(2);
    const n = value.split(' ').length;
    let group = out.get(n);
    if (!group) {
      group = { heads: new Map(), words: new Map() };
      out.set(n, group);
    }
    (key.startsWith('h:') ? group.heads : group.words).set(value, key);
  }
  return out;
}

/** One match in a run of text: which key, and where its words start and end. */
export interface TextMatch {
  key: string;
  start: number;
  end: number;
}

/**
 * Every match in `text`, in order.
 *
 * - **A dictionary form is matched as Look-up finds one.** Each run of as many words as the entry has is taken back
 *   with `lookupCandidates`, so *running* is found for *run*, and *ran* is not.
 * - **Other words are matched whole, ignoring capitals and a final *'s***, by `plainWords`, so *Pip's* is found for
 *   *Pip*, and *pipe* is not.
 */
export function matchesIn(text: string, wanted: Wanted): TextMatch[] {
  const words = [...text.matchAll(WORD)].map((m) => ({ start: m.index, end: m.index + m[0].length }));
  const out: TextMatch[] = [];
  for (const [n, { heads, words: plain }] of wanted) {
    for (let i = 0; i + n <= words.length; i++) {
      const start = words[i].start;
      const end = words[i + n - 1].end;
      const run = text.slice(start, end).replace(/\s+/g, ' ');
      if (heads.size) {
        const key = lookupCandidates(run)
          .map((c) => heads.get(c))
          .find(Boolean);
        if (key) out.push({ key, start, end });
      }
      if (plain.size) {
        const key = plain.get(plainWords(run));
        if (key) out.push({ key, start, end });
      }
    }
  }
  return out.sort((a, b) => a.start - b.start);
}

/** A sentence's text as its text nodes hold it, with where each node's part begins, to map a match back to them. */
function textOf(range: Range): { text: string; parts: { node: Text; from: number; at: number; length: number }[] } {
  const doc = range.startContainer.ownerDocument;
  const parts: { node: Text; from: number; at: number; length: number }[] = [];
  let text = '';
  if (!doc) return { text, parts };
  const root = range.commonAncestorContainer;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  // A range whose ends are in one text node has that node as its common ancestor, which the walker does not visit.
  const first = root.nodeType === Node.TEXT_NODE ? root : walker.nextNode();
  for (let node = first; node; node = walker.nextNode()) {
    if (!range.intersectsNode(node)) continue;
    const data = (node as Text).data;
    const from = node === range.startContainer ? range.startOffset : 0;
    const to = node === range.endContainer ? range.endOffset : data.length;
    if (to <= from) continue;
    parts.push({ node: node as Text, from, at: text.length, length: to - from });
    text += data.slice(from, to);
  }
  return { text, parts };
}

/** The range over `start` to `end` of a sentence's text. */
function rangeAt(doc: Document, parts: ReturnType<typeof textOf>['parts'], start: number, end: number): Range | null {
  const a = parts.find((p) => start >= p.at && start < p.at + p.length);
  const b = parts.find((p) => end > p.at && end <= p.at + p.length);
  if (!a || !b) return null;
  const range = doc.createRange();
  range.setStart(a.node, a.from + (start - a.at));
  range.setEnd(b.node, b.from + (end - b.at));
  return range;
}

/** The contents entry a point falls under, as book search heads a result with it. */
export type ChapterAt = (node: Node, offset: number) => { chapter?: string; chapterHref?: string };

/**
 * Every place the wanted keys appear in one section, by key, in reading order. `baseCfi` is the section's CFI, as
 * book search joins it to a range's.
 *
 * Each place is the words found, so Find all outlines them, with the sentence they are in and their chapter.
 */
export function placesInDocument(
  doc: Document,
  baseCfi: string,
  wanted: Wanted,
  chapterAt: ChapterAt = () => ({})
): Map<string, FoundPlace[]> {
  const out = new Map<string, FoundPlace[]>();
  for (const unit of getReadingUnits(doc)) {
    const { text, parts } = textOf(unit.range);
    const matches = matchesIn(text, wanted);
    if (!matches.length) continue;
    const sentence = unit.text.replace(/\s+/g, ' ').trim();
    for (const match of matches) {
      const range = rangeAt(doc, parts, match.start, match.end);
      if (!range) continue;
      let cfi: string;
      try {
        cfi = cfiJoinIndir(baseCfi, cfiFromRange(range));
      } catch {
        continue;
      }
      const words = text.slice(match.start, match.end).replace(/\s+/g, ' ').trim();
      const place: FoundPlace = { cfi, sentence, words, ...chapterAt(range.startContainer, range.startOffset) };
      const list = out.get(match.key);
      if (list) list.push(place);
      else out.set(match.key, [place]);
    }
  }
  return out;
}
