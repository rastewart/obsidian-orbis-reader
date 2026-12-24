import { describe, expect, it } from 'vitest';
import { rowsOffered } from '../orbis-menu';

describe('the Orbis menu', () => {
  it('lists what is turned on, in order, with the settings last', () => {
    expect(rowsOffered({ library: true, bookSources: true, history: true })).toEqual([
      'library',
      'bookSources',
      'history',
      'settings',
    ]);
    expect(rowsOffered({ library: false, bookSources: false, history: true })).toEqual(['history', 'settings']);
  });

  it('still lists the settings with everything off', () => {
    expect(rowsOffered({ library: false, bookSources: false, history: false })).toEqual(['settings']);
  });
});
