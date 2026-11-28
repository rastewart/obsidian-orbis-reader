// Stored locations onto the index's numbering, run on every open: only what changed is touched, so an open with
// nothing to correct writes nothing.

import { describe, expect, it, vi } from 'vitest';
import type { Bookmark } from '../progress';
import { restamped, restampLocs } from '../reader/restamp-locs';

const locs: Record<string, number> = { anchorA: 12, pageB: 30, anchorC: 41 };
const getLoc = (cfi: string): number | undefined => locs[cfi];
const pages: Record<string, string> = { anchorA: 'xii', anchorC: '41' };
const getPage = (cfi: string): string | undefined => pages[cfi];
const noPage = (): string | undefined => undefined;
const at = (pageOf: (cfi: string) => string | undefined) => ({
  getLocForCfi: (cfi: string) => getLoc(cfi) ?? null,
  pageForCfi: (cfi: string) => {
    const label = pageOf(cfi);
    return label ? { label } : null;
  },
});

function bookmarks(all: Bookmark[]) {
  return { all, replaceAll: vi.fn() };
}

describe('restampLocs', () => {
  it('moves a bookmark onto where its anchor begins, and renames it to match', () => {
    const b = bookmarks([
      { id: '1', cfi: 'pageA', anchorCfi: 'anchorA', label: 'Ch 1 · loc. 11', chapter: 'Ch 1', loc: 11, createdAt: 1 },
    ]);
    expect(restampLocs(at(noPage), { remapLocs: () => 0 }, b)).toBe(1);
    expect(b.replaceAll).toHaveBeenCalledWith([expect.objectContaining({ loc: 12, label: 'Ch 1 · loc. 12' })]);
  });

  it('places a bookmark from before anchors by its page', () => {
    const b = bookmarks([{ id: '1', cfi: 'pageB', label: 'loc. 29', loc: 29, createdAt: 1 }]);
    restampLocs(at(noPage), { remapLocs: () => 0 }, b);
    expect(b.replaceAll).toHaveBeenCalledWith([expect.objectContaining({ loc: 30, label: 'loc. 30' })]);
  });

  it('writes nothing when every number is already right, and counts the passages and notes it changed', () => {
    const b = bookmarks([{ id: '1', cfi: 'pageC', anchorCfi: 'anchorC', label: 'loc. 41', loc: 41, createdAt: 1 }]);
    const remapLocs = vi.fn(() => 3);
    expect(restampLocs(at(noPage), { remapLocs }, b)).toBe(3);
    expect(remapLocs).toHaveBeenCalledTimes(1);
    expect(b.replaceAll).not.toHaveBeenCalled();
  });

  it("stamps the printed page, and keeps the bookmark's name when only the page changed", () => {
    const b = bookmarks([
      { id: '1', cfi: 'pageA', anchorCfi: 'anchorA', label: 'Ch 1 · loc. 12', chapter: 'Ch 1', loc: 12, createdAt: 1 },
    ]);
    expect(restampLocs(at(getPage), { remapLocs: () => 0 }, b)).toBe(1);
    expect(b.replaceAll).toHaveBeenCalledWith([
      expect.objectContaining({ loc: 12, page: 'xii', label: 'Ch 1 · loc. 12' }),
    ]);
  });
});

describe('restamped', () => {
  const mark = { id: 'a', loc: 12, page: 'xii' };

  it('is the same mark when nothing changed, so nothing is written', () => {
    expect(restamped(mark, 12, 'xii')).toBe(mark);
  });

  it('takes a new page or location', () => {
    expect(restamped(mark, 12, 'xiii')).toEqual({ id: 'a', loc: 12, page: 'xiii' });
    expect(restamped({ id: 'b', loc: 3 }, 3, '1')).toEqual({ id: 'b', loc: 3, page: '1' });
  });

  it('drops a page the book no longer has, leaving no empty field', () => {
    expect(restamped(mark, 12, undefined)).toEqual({ id: 'a', loc: 12 });
    expect('page' in restamped(mark, 12, undefined)).toBe(false);
  });
});
