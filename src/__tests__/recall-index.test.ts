import { describe, expect, it } from 'vitest';
import type { RecallEntry } from '../recall/recall-entry';
import {
  missingKeys,
  ownResults,
  RECALL_RULES_VERSION,
  type RecallIndexFile,
  type RecallIndexResult,
  searchKey,
  usableResults,
} from '../recall/recall-index';

const entry = (text: string, extra: Partial<RecallEntry> = {}): RecallEntry => ({
  id: text,
  text,
  kind: 'term',
  source: { cfiRange: 'epubcfi(/6/4!/4/2,/1:0,/1:5)', selectedText: text, sentence: `${text}.` },
  senses: [],
  createdAt: 0,
  ...extra,
});
const result = (key: string, extra: Partial<RecallIndexResult> = {}): RecallIndexResult => ({
  key,
  rules: RECALL_RULES_VERSION,
  hash: 'abc',
  places: [{ cfi: `epubcfi(/6/2!/4/2/1:${key.length})`, sentence: key }],
  ...extra,
});
const file = (device: string, results: RecallIndexResult[]): RecallIndexFile => ({ version: 1, device, results });

describe('searchKey', () => {
  it('is the dictionary form for a word a dictionary knows', () => {
    expect(searchKey(entry('run', { headword: 'run' }))).toBe('h:run');
  });

  it('is the entry’s words for anything else, as the reader has them now', () => {
    expect(searchKey(entry('“Miss Havisham’s”'))).toBe('w:miss havisham');
  });

  it('is nothing for a passage, which is not searched', () => {
    expect(searchKey(entry('He left at dawn.', { kind: 'passage' }))).toBeNull();
  });
});

describe('usableResults', () => {
  it('takes results from every device’s file', () => {
    const known = usableResults([file('mac', [result('h:run')]), file('phone', [result('w:pip')])], 'abc');
    expect([...known.keys()].sort()).toEqual(['h:run', 'w:pip']);
  });

  it('leaves out results for another book file or other rules', () => {
    const files = [
      file('mac', [result('h:run', { hash: 'old' }), result('w:pip', { rules: RECALL_RULES_VERSION - 1 })]),
    ];
    expect(usableResults(files, 'abc').size).toBe(0);
  });
});

describe('missingKeys', () => {
  it('is each key the entries need that no result has, once', () => {
    const entries = [
      entry('run', { headword: 'run' }),
      entry('Pip'),
      entry('pip'),
      entry('x y z.', { kind: 'passage' }),
    ];
    expect(missingKeys(entries, new Map([['h:run', []]]))).toEqual(['w:pip']);
  });
});

describe('ownResults', () => {
  it('keeps this device’s results that an entry uses, with those just found', () => {
    const kept = ownResults([result('h:run'), result('w:gone')], [result('w:pip')], new Set(['h:run', 'w:pip']), 'abc');
    expect(kept.map((r) => r.key)).toEqual(['h:run', 'w:pip']);
  });

  it('drops results for another book file', () => {
    expect(ownResults([result('h:run', { hash: 'old' })], [], new Set(['h:run']), 'abc')).toEqual([]);
  });
});
