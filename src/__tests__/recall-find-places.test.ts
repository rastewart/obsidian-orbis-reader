import { describe, expect, it } from 'vitest';
import { matchesIn, placesInDocument, wantedFor } from '../reader/recall/find-places';

const found = (text: string, keys: string[]) =>
  matchesIn(text, wantedFor(keys)).map((m) => `${m.key}=${text.slice(m.start, m.end)}`);

describe('matchesIn', () => {
  it('finds a dictionary form the way Look-up does', () => {
    expect(found('He runs, then running, he ran.', ['h:run'])).toEqual(['h:run=runs,', 'h:run=running,']);
  });

  it('finds other words whole, ignoring capitals and a final ’s', () => {
    expect(found('Pip’s pipe. PIP said “Pip.”', ['w:pip'])).toEqual(['w:pip=Pip’s', 'w:pip=PIP', 'w:pip=“Pip.”']);
  });

  it('finds a phrase across a line break', () => {
    expect(found('Miss\n  Havisham sat.', ['w:miss havisham'])).toEqual(['w:miss havisham=Miss\n  Havisham']);
  });

  it('finds a word joined to the next by a dash', () => {
    expect(found('Havisham—who never left', ['w:havisham'])).toEqual(['w:havisham=Havisham']);
  });

  it('finds several keys in one pass, in order', () => {
    expect(found('Pip ran to Miss Havisham', ['w:pip', 'w:miss havisham'])).toEqual([
      'w:pip=Pip',
      'w:miss havisham=Miss Havisham',
    ]);
  });
});

describe('placesInDocument', () => {
  const doc = (html: string): Document =>
    new DOMParser().parseFromString(`<html lang="en"><body>${html}</body></html>`, 'text/html');

  it('gives each place its own position and the sentence it is in, in reading order', () => {
    const d = doc('<p>Pip ran home. Nobody saw <em>Pip</em> leave.</p><p>Later, pip again.</p>');
    const places = placesInDocument(d, 'epubcfi(/6/4!)', wantedFor(['w:pip'])).get('w:pip') ?? [];
    expect(places.map((p) => p.sentence)).toEqual(['Pip ran home.', 'Nobody saw Pip leave.', 'Later, pip again.']);
    expect(places.map((p) => p.words)).toEqual(['Pip', 'Pip', 'pip']);
    expect(new Set(places.map((p) => p.cfi)).size).toBe(3);
    expect(places.every((p) => p.cfi.startsWith('epubcfi(/6/4!'))).toBe(true);
  });
});
