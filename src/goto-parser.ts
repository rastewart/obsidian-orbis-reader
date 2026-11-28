// The Go to bar accepts three input shapes: a raw epubcfi, a percentage ("34%"), or a number — a location, or with
// **Page** chosen, a printed edition's page number (`12`, `xii`). This is the pure parse/validate step, kept separate
// from the bar so it doesn't need the reader's DOM to test. See docs/design/page-numbers.md for the page half.
export type GoToParseResult =
  /** `page`: the page's index in the book's pages, when a page number was asked for. */
  | { valid: true; target: string; page?: number }
  | { valid: false; error: 'empty' | 'pct_out_of_range' | 'invalid_location' | 'no_such_page' };

/**
 * `pageLabels`: the book's page numbers in reading order, when **Page** is chosen — the input is then a page label, not
 * a location. Matched exactly first, then in any case (`XII` for `xii`); the first page with the label wins when a
 * label repeats. A percentage and a CFI mean the same with either. A page typed as a citation writes it, `p. 12`,
 * `p12` or `page 12`, is found without its prefix — but only after the whole input has failed to match, so a label
 * that itself begins with `p` is still found.
 */
export function parseGoToInput(
  raw: string,
  totalLocs: number | null,
  pageLabels?: readonly string[] | null
): GoToParseResult {
  const val = raw.trim();
  if (!val) return { valid: false, error: 'empty' };

  if (val.startsWith('epubcfi(')) return { valid: true, target: val };

  if (val.endsWith('%')) {
    const pct = parseInt(val.slice(0, -1).trim(), 10);
    if (isNaN(pct) || pct < 0 || pct > 100) return { valid: false, error: 'pct_out_of_range' };
    return { valid: true, target: val };
  }

  if (pageLabels) {
    let page = findLabel(pageLabels, val);
    if (page < 0 && pageNumberOf(val) !== val) page = findLabel(pageLabels, pageNumberOf(val));
    return page < 0 ? { valid: false, error: 'no_such_page' } : { valid: true, target: pageLabels[page], page };
  }

  const loc = parseInt(val, 10);
  if (isNaN(loc) || loc <= 0 || (totalLocs != null && loc > totalLocs)) {
    return { valid: false, error: 'invalid_location' };
  }
  return { valid: true, target: val };
}

/** A page label as typed, exactly, then in any case. */
function findLabel(labels: readonly string[], val: string): number {
  const exact = labels.indexOf(val);
  return exact >= 0 ? exact : labels.findIndex((label) => label.toLowerCase() === val.toLowerCase());
}

/** The page number in an input typed as a citation writes it: `p. 12`, `p12`, `page 12` → `12`. */
export function pageNumberOf(raw: string): string {
  const val = raw.trim();
  const stripped = val.replace(/^(?:page|p)\.?\s*/i, '');
  return stripped || val;
}
