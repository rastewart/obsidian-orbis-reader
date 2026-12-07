import { describe, expect, it } from 'vitest';
import { RECALL_GLYPH } from '../reader/recall/recall-glyph';
import { RECALL_ICON_ID, registerOrbisIcons } from '../system-glyphs';

describe('registerOrbisIcons', () => {
  it("registers the recall list's two cards as the Navigator's tab draws them, solid, without their <svg>", () => {
    const icons = new Map<string, string>();
    registerOrbisIcons((id, svg) => icons.set(id, svg));
    const recall = icons.get(RECALL_ICON_ID) ?? '';
    expect(recall.startsWith('<g transform="scale(4.1667)" fill="currentColor">')).toBe(true);
    expect(recall).not.toContain('<svg');
    for (const shape of RECALL_GLYPH.match(/<(path|rect)[^>]*\/>/g) ?? []) expect(recall).toContain(shape);
  });
});
