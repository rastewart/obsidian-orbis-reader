import { describe, expect, it } from 'vitest';
import { DEFAULT_PLUGIN_SETTINGS } from '../settings';
import {
  cutoffLabel,
  DAILY_GOAL_KEY,
  historySettingsItems,
  readGoalControl,
  writeGoalControl,
} from '../settings-history';

type Item = {
  name?: string;
  heading?: string;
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
    // Every group but the daily streak's, which waits for a daily goal.
    const shown = items(true)
      .slice(1)
      .filter((g) => g.visible?.() === true)
      .map((g) => g.heading);
    expect(shown).toEqual(['Goals', 'Listening goals', 'Books goals', 'Reminder and daily note', 'On this device']);
  });

  it('offers the reminder once a minutes-a-day goal is set, and the daily-note line, both off at first', () => {
    const row = (page: Item[], key: string) => page.flatMap((g) => g.items ?? []).find((i) => i.control?.key === key);
    expect(row(items(true), 'historyReminder')?.visible?.()).toBe(false);
    const now = new Date(2026, 11, 17).getTime();
    const goals = writeGoalControl([], 'historyGoal.minutes.day', '20', now);
    const page = historySettingsItems({
      ...DEFAULT_PLUGIN_SETTINGS,
      historyEnabled: true,
      historyGoals: goals,
    }) as unknown as Item[];
    const reminder = row(page, 'historyReminder');
    expect(reminder?.visible?.()).toBe(true);
    expect(Object.keys(reminder?.control?.options ?? {})[0]).toBe('');
    expect(reminder?.control?.options?.['18:00']).toBeTruthy();
    expect(row(page, 'historyDailyNote')?.control?.type).toBe('toggle');
    expect(DEFAULT_PLUGIN_SETTINGS.historyReminder).toBe('');
    expect(DEFAULT_PLUGIN_SETTINGS.historyDailyNote).toBe(false);
  });

  it('shows the daily streak once a daily goal is set, with the rest days from the week’s first day', () => {
    const now = new Date(2026, 11, 16).getTime();
    const goals = writeGoalControl([], 'historyGoal.minutes.day', '20', now);
    const page = historySettingsItems({ ...DEFAULT_PLUGIN_SETTINGS, historyEnabled: true, historyGoals: goals }, 1);
    const streak = (page as unknown as Item[]).find((g) => g.heading === 'Daily streak');
    expect(streak?.visible?.()).toBe(true);
    const rest = (streak?.items ?? []).filter((i) => i.control?.key.startsWith('historyGoal.restDays.'));
    expect(rest.map((i) => i.control?.key.split('.').pop())).toEqual([
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
      'sunday',
    ]);
  });

  it('sets rest days and the missed day in an entry dated today, keeping the goals', () => {
    const now = new Date(2026, 11, 16).getTime();
    let goals = writeGoalControl([], 'historyGoal.minutes.day', '20', now);
    goals = writeGoalControl(goals, 'historyGoal.restDays.sunday', true, now);
    goals = writeGoalControl(goals, 'historyGoal.restDays.saturday', true, now);
    goals = writeGoalControl(goals, 'historyGoal.missesPerWeek', true, now);
    expect(goals).toHaveLength(1);
    expect(goals[0]).toMatchObject({ from: '2026-12-16', restDays: ['sunday', 'saturday'], missesPerWeek: 1 });
    expect(readGoalControl(goals, 'historyGoal.restDays.saturday', now)).toBe(true);
    expect(readGoalControl(goals, 'historyGoal.restDays.monday', now)).toBe(false);
    expect(readGoalControl(goals, 'historyGoal.minutes.day', now)).toBe('20');
    goals = writeGoalControl(goals, 'historyGoal.restDays.sunday', false, now);
    expect(goals[0]?.restDays).toEqual(['saturday']);
  });

  it('offers goals in hours for a week, a month and a year', () => {
    expect(control('historyGoal.minutes.week')?.options?.['90']).toBe('1 h 30 min');
    expect(control('historyGoal.minutes.month')?.options?.['600']).toBe('10 hours');
    expect(control('historyGoal.days.week')?.options?.['1']).toBe('1 day');
  });

  it('offers books a week, a month and a year, saved like any goal', () => {
    expect(control('historyGoal.books.week')?.options?.['0']).toBe('No goal');
    expect(control('historyGoal.books.month')?.options?.['1']).toBe('1 book');
    expect(control('historyGoal.books.year')?.options?.['12']).toBe('12 books');
    const now = new Date(2026, 11, 16).getTime();
    const goals = writeGoalControl([], 'historyGoal.books.year', '12', now);
    expect(goals[0]?.books).toEqual({ week: 0, month: 0, year: 12 });
    expect(readGoalControl(goals, 'historyGoal.books.year', now)).toBe('12');
  });

  it('offers chapters a day, saved like any goal', () => {
    expect(control('historyGoal.chapters.day')?.options?.['1']).toBe('1 chapter');
    expect(control('historyGoal.chapters.day')?.options?.['3']).toBe('3 chapters');
    const now = new Date(2026, 11, 17).getTime();
    const goals = writeGoalControl([], 'historyGoal.chapters.day', '3', now);
    expect(goals[0]?.chapters).toEqual({ day: 3 });
    expect(readGoalControl(goals, 'historyGoal.chapters.day', now)).toBe('3');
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
