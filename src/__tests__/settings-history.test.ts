import { describe, expect, it } from 'vitest';
import { DEFAULT_PLUGIN_SETTINGS } from '../settings';
import { cutoffLabel, DAILY_GOAL_KEY, historySettingsItems } from '../settings-history';

type Item = {
  control?: { type: string; key: string; options?: Record<string, string> };
  visible?: () => boolean;
  items?: Item[];
};
const items = (on: boolean) =>
  historySettingsItems({ ...DEFAULT_PLUGIN_SETTINGS, historyEnabled: on }) as unknown as Item[];
const control = (key: string) =>
  items(true)
    .flatMap((i) => i.items ?? [])
    .find((i) => i.control?.key === key)?.control;

describe('the Reading history settings page', () => {
  it('starts with the switch, and shows the rest only while it is on', () => {
    expect(items(false)[0]?.control).toEqual({ type: 'toggle', key: 'historyEnabled' });
    expect(
      items(false)
        .slice(1)
        .every((g) => g.visible?.() === false)
    ).toBe(true);
    expect(
      items(true)
        .slice(1)
        .every((g) => g.visible?.() === true)
    ).toBe(true);
  });

  it('offers minutes a day, with no goal first', () => {
    const options = control(DAILY_GOAL_KEY)?.options ?? {};
    expect(Object.keys(options)[0]).toBe('0');
    expect(Object.keys(options)).toContain('30');
  });

  it('offers the idle cut-off from 30 seconds to 3 minutes, and marks the default', () => {
    const options = control('historyIdleCutoffSec')?.options ?? {};
    expect(Object.keys(options)).toHaveLength(11);
    expect(options['120']).toContain('(default)');
  });

  it('names a cut-off in seconds, minutes or both', () => {
    expect(cutoffLabel(45)).toBe('45 seconds');
    expect(cutoffLabel(60)).toBe('1 minute');
    expect(cutoffLabel(120)).toBe('2 minutes');
    expect(cutoffLabel(75)).toBe('1 min 15 s');
  });
});
