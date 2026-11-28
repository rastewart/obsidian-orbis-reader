// A mark's or a device's position as the reader shows it — see src/position-label.ts.

import { describe, expect, it } from 'vitest';
import { positionLabel } from '../position-label';

describe('positionLabel', () => {
  it('shows the page with Page numbers, and the location where there is no page', () => {
    expect(positionLabel(51, 'xii', 'pages')).toBe('p. xii');
    expect(positionLabel(51, undefined, 'pages')).toBe('loc. 51');
  });

  it('shows only the location with Locations', () => {
    expect(positionLabel(51, 'xii', 'locations')).toBe('loc. 51');
    expect(positionLabel(null, 'xii', 'locations')).toBe('');
  });

  it('shows both with Both, page first', () => {
    expect(positionLabel(51, '12', 'both')).toBe('p. 12 · loc. 51');
    expect(positionLabel(51, null, 'both')).toBe('loc. 51');
  });

  it('is empty with nothing to show', () => {
    expect(positionLabel(undefined, undefined, 'pages')).toBe('');
  });
});
