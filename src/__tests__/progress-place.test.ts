// The progress indicator's place on the toolbar and in Focus mode: each one choice of four, kept as a switch and a side.
// See src/progress-place.ts.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const settings: Record<string, unknown> = {};
vi.mock('../device-settings', () => ({
  deviceSetting: (key: string) => settings[key],
  setDeviceSetting: (key: string, value: unknown) => {
    settings[key] = value;
  },
}));

const { progressHomeOf, progressPlace, progressPlaceRows, progressShown, setProgressPlace, toggleProgress } =
  await import('../progress-place');

beforeEach(() => {
  settings.showProgressIndicator = true;
  settings.progressIndicatorSide = 'center';
  settings.showFocusProgressIndicator = true;
  settings.focusProgressIndicatorSide = 'center';
});

describe.each([
  { home: 'toolbar', other: 'focus', side: 'progressIndicatorSide' },
  { home: 'focus', other: 'toolbar', side: 'focusProgressIndicatorSide' },
] as const)('the indicator’s place, $home', ({ home, other, side }) => {
  it('is off, or the side it is on, and leaves the other one alone', () => {
    expect(progressPlace(home)).toBe('center');
    for (const place of ['left', 'right', 'center', 'off']) {
      setProgressPlace(home, place);
      expect(progressPlace(home)).toBe(place);
      expect(progressPlace(other)).toBe('center');
    }
  });

  it('comes back on the side it was on when its command turns it on again', () => {
    setProgressPlace(home, 'right');
    expect(toggleProgress(home)).toBe(false);
    expect(progressPlace(home)).toBe('off');
    expect(toggleProgress(home)).toBe(true);
    expect(progressPlace(home)).toBe('right');
    setProgressPlace(home, 'off');
    toggleProgress(home);
    expect(progressPlace(home)).toBe('right');
    expect(progressPlace(other)).toBe('center');
  });

  it('is in the center for a side it does not know', () => {
    settings[side] = 'top';
    expect(progressPlace(home)).toBe('center');
  });
});

describe('the two rows in settings', () => {
  it('each have a key for one of the two, and are found by the indicator’s name', () => {
    const rows = progressPlaceRows();
    expect(rows.map((row) => [row.name, progressHomeOf(row.control.key)])).toEqual([
      ['On the toolbar', 'toolbar'],
      ['In Focus mode', 'focus'],
    ]);
    for (const row of rows) expect(row.aliases).toEqual(['Reading progress indicator']);
    expect(progressHomeOf('showProgressIndicator')).toBeNull();
  });

  it('keep the modes until both are off', () => {
    setProgressPlace('toolbar', 'off');
    expect(progressShown()).toBe(true);
    setProgressPlace('focus', 'off');
    expect(progressShown()).toBe(false);
    setProgressPlace('toolbar', 'left');
    expect(progressShown()).toBe(true);
  });
});
