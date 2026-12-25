import { describe, expect, it } from 'vitest';
import { CHAPTER_MIN_DEFAULT } from '../chapters-read';
import { DEFAULT_PLUGIN_SETTINGS } from '../settings';
import {
  cutoffLabel,
  DAILY_GOAL_KEY,
  historySettingsItems,
  numberForPeriod,
  readGoalControl,
  restDaysSummary,
  writeGoalControl,
} from '../settings-history';

type Item = {
  name?: string;
  heading?: string;
  render?: unknown;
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

describe('the Reading streaks and goals settings page', () => {
  it('starts with the switch, and shows the rest only while it is on', () => {
    expect(items(false)[0]?.control).toEqual({ type: 'toggle', key: 'historyEnabled' });
    expect(
      items(false)
        .slice(1)
        .every((g) => g.visible?.() === false)
    ).toBe(true);
    // The streaks, then the goals, then the options most readers set once or never.
    const shown = items(true)
      .slice(1)
      .filter((g) => g.visible?.() === true)
      .map((g) => g.heading);
    expect(shown).toEqual(['Streaks', 'Reading goals', 'Tracking options']);
  });

  it('puts listening, the week’s first day, the daily note and the cut-off under Tracking options, listening off', () => {
    const tracking = items(true).find((g) => g.heading === 'Tracking options');
    expect((tracking?.items ?? []).map((i) => i.control?.key)).toEqual([
      'historyGoal.countListening',
      'historyWeekStart',
      'historyDailyNote',
      'historyIdleCutoffSec',
    ]);
    expect(readGoalControl([], 'historyGoal.countListening')).toBe(false);
    const monday = historySettingsItems({ ...DEFAULT_PLUGIN_SETTINGS, historyEnabled: true }, { languageDay: 1 });
    const weekStart = (monday as unknown as Item[])
      .flatMap((g) => g.items ?? [])
      .find((i) => i.control?.key === 'historyWeekStart');
    expect(weekStart?.control?.options?.locale).toBe('Language default (Monday)');
    const now = new Date(2026, 11, 19).getTime();
    const goals = writeGoalControl([], 'historyGoal.countListening', true, now);
    expect(goals[0]).toMatchObject({ from: '2026-12-19', countListening: true });
    expect(readGoalControl(goals, 'historyGoal.countListening', now)).toBe(true);
  });

  it('puts the time goals first under Reading goals, with no reminder, and the daily-note line off at first', () => {
    const row = (page: Item[], key: string) => page.flatMap((g) => g.items ?? []).find((i) => i.control?.key === key);
    const page = items(true);
    const goalRows = page.find((g) => g.heading === 'Reading goals')?.items ?? [];
    expect(goalRows.map((i) => i.control?.key).slice(1, 4)).toEqual([
      'historyGoal.minutes.day',
      'historyGoal.minutes.week',
      'historyGoal.minutes.month',
    ]);
    expect(row(page, 'historyReminder')).toBeUndefined();
    expect(row(page, 'historyDailyNote')?.control?.type).toBe('toggle');
    expect(DEFAULT_PLUGIN_SETTINGS.historyDailyNote).toBe(false);
  });

  it('says what streaks are, offers the rest days, the weekly streak’s days, 5 by default, and marking days', () => {
    let opened = 0;
    const page = historySettingsItems(
      { ...DEFAULT_PLUGIN_SETTINGS, historyEnabled: true },
      { firstDay: 1, markRestDays: () => opened++ }
    );
    const streak = (page as unknown as Item[]).find((g) => g.heading === 'Streaks');
    expect(streak?.visible?.()).toBe(true);
    const week = (streak?.items ?? []).find((i) => i.control?.key === 'historyGoal.weekStreakDays')?.control;
    expect(week?.options?.['0']).toBe('No weekly streak');
    expect(week?.options?.['1']).toBe('1 day a week');
    expect(week?.options?.['7']).toBe('7 days a week');
    expect(readGoalControl([], 'historyGoal.weekStreakDays')).toBe('5');
    expect((streak?.items ?? []).map((i) => i.name)).toEqual([
      '',
      'Daily streak rest days',
      'Weekly streak minimum active days',
      'Mark rest days',
    ]);
    expect(typeof streak?.items?.[1]?.render).toBe('function');
    // The row draws a button that opens the Mark rest days dialog.
    let clicked: (() => void) | undefined;
    const setting = {
      addButton: (fn: (b: unknown) => void) => {
        const button = { setButtonText: () => button, onClick: (f: () => void) => ((clicked = f), button) };
        fn(button);
        return setting;
      },
    };
    const draw = streak?.items?.[3]?.render as ((s: unknown) => void) | undefined;
    draw?.(setting);
    clicked?.();
    expect(opened).toBe(1);
  });

  it('names the rest days in the week’s order, without a comma before and', () => {
    const name = (index: number) => new Date(2026, 0, 4 + index).toLocaleDateString(undefined, { weekday: 'long' });
    expect(restDaysSummary([], 0)).toBe('No rest days');
    expect(restDaysSummary(['saturday'], 1)).toBe(name(6));
    // From Monday, Sunday comes last.
    expect(restDaysSummary(['sunday', 'saturday'], 1)).toBe(`${name(6)} and ${name(0)}`);
    expect(restDaysSummary(['friday', 'saturday', 'sunday'], 1)).toBe(`${name(5)}, ${name(6)} and ${name(0)}`);
    const all = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'] as const;
    expect(restDaysSummary(all, 0)).toBe('Every day');
  });

  it('sets rest days and the weekly streak in an entry dated today, keeping the goals', () => {
    const now = new Date(2026, 11, 16).getTime();
    let goals = writeGoalControl([], 'historyGoal.minutes.day', '20', now);
    // The dialog saves every day at once, in the week's order, whatever order they come in.
    goals = writeGoalControl(goals, 'historyGoal.restDays', ['saturday', 'sunday', 'someday'], now);
    goals = writeGoalControl(goals, 'historyGoal.weekStreakDays', '4', now);
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ from: '2026-12-16', restDays: ['sunday', 'saturday'], weekStreakDays: 4 });
    expect(readGoalControl(goals, 'historyGoal.minutes.day', now)).toBe('20');
    goals = writeGoalControl(goals, 'historyGoal.restDays', ['saturday'], now);
    expect(goals[0]?.restDays).toEqual(['saturday']);
  });

  it('offers reading time a day, a week and a month, a week in hours past an hour and a month in hours', () => {
    const goals = items(true).find((g) => g.heading === 'Reading goals')?.items ?? [];
    expect(goals.map((i) => i.name)).toEqual([
      '',
      'Daily',
      'Weekly',
      'Monthly',
      'Finished chapters',
      'Minimum chapter length',
      'Finished books',
      'Notices for goals and milestones',
    ]);
    expect(control('historyGoal.minutes.week')?.options?.['90']).toBe('1 h 30 min');
    expect(control('historyGoal.minutes.month')?.options?.['600']).toBe('10 hours');
    expect(Object.values(control('historyGoal.minutes.month')?.options ?? {}).some((l) => l.includes('min'))).toBe(
      false
    );
  });

  it('draws the chapters and books rows itself, and saves one goal of each, its number in its period', () => {
    const goals = items(true).find((g) => g.heading === 'Reading goals')?.items ?? [];
    expect(typeof goals.find((i) => i.name === 'Finished books')?.render).toBe('function');
    const now = new Date(2026, 11, 19).getTime();
    let saved = writeGoalControl([], 'historyGoal.one.books.year', 12, now);
    expect(saved[0]?.books).toEqual({ week: 0, month: 0, year: 12 });
    saved = writeGoalControl(saved, 'historyGoal.one.books.month', 2, now);
    expect(saved[0]?.books).toEqual({ week: 0, month: 2, year: 0 });
    saved = writeGoalControl(saved, 'historyGoal.one.chapters.week', 10, now);
    expect(saved[0]?.chapters).toEqual({ day: 0, week: 10, month: 0 });
  });

  it('keeps a goal’s number when its period offers it, or takes the nearest one that it does', () => {
    expect(numberForPeriod('chapters', 'week', 3)).toBe(3);
    expect(numberForPeriod('chapters', 'day', 30)).toBe(10);
    expect(numberForPeriod('chapters', 'month', 3)).toBe(5);
    expect(numberForPeriod('books', 'year', 0)).toBe(0);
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

  it('offers a minimum chapter length from any length to 3,000 words, 100 at first', () => {
    const options = control('historyChapterMinWords')?.options ?? {};
    expect(Object.keys(options)).toEqual(['0', '100', '250', '500', '1000', '2000', '3000']);
    expect([options['0'], options['100']]).toEqual(['Any length', '100 words']);
    expect(DEFAULT_PLUGIN_SETTINGS.historyChapterMinWords).toBe(CHAPTER_MIN_DEFAULT);
  });

  it('names a cut-off in seconds, minutes or both', () => {
    expect(cutoffLabel(45)).toBe('45 seconds');
    expect(cutoffLabel(60)).toBe('1 minute');
    expect(cutoffLabel(120)).toBe('2 minutes');
    expect(cutoffLabel(75)).toBe('1 min 15 s');
  });
});
