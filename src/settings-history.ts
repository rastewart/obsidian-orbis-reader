// The Reading history settings page's rows. See docs/design/settings.md, The map, and docs/design/reading-history.md.

import type { SettingDefinitionItem } from 'obsidian';
import { t } from './i18n';
import {
  CUTOFF_DEFAULT_SEC,
  cutoffChoices,
  DAILY_MINUTE_CHOICES,
  type GoalEntry,
  type GoalPath,
  goalOn,
  localDate,
  withGoal,
} from './reading-history';
import type { OrbisPluginSettings } from './settings';

/**
 * The key the daily goal's control is bound to. Not a settings key: goals are a dated list, so the settings tab reads
 * and writes this through `goalOn` and `withGoal`, as it reaches the recording config through `gen.`.
 */
export const DAILY_GOAL_KEY = 'historyGoal.minutes.day';

/** The prefix every goal control's key starts with, and what follows it is a `GoalPath`. */
export const HISTORY_GOAL_PREFIX = 'historyGoal.';

/** What a goal control shows: today's goal. */
export function readGoalControl(goals: readonly GoalEntry[], key: string, now = Date.now()): string {
  return String(goalOn(goals, localDate(now), key.slice(HISTORY_GOAL_PREFIX.length) as GoalPath));
}

/** The goals after a goal control is changed: a new entry dated today, so a past day keeps the goal it had. */
export function writeGoalControl(
  goals: readonly GoalEntry[],
  key: string,
  value: unknown,
  now = Date.now()
): GoalEntry[] {
  return withGoal(goals, localDate(now), key.slice(HISTORY_GOAL_PREFIX.length) as GoalPath, Number(value));
}

/** A number of seconds as the cut-off's dropdown shows it: `30 seconds`, `1 minute`, `1 min 15 s`. */
export function cutoffLabel(sec: number): string {
  const min = Math.floor(sec / 60);
  const rest = sec % 60;
  if (min === 0) return t('history_page.cutoff_seconds', { n: String(rest) });
  if (rest === 0)
    return min === 1 ? t('history_page.cutoff_one_minute') : t('history_page.cutoff_minutes', { n: String(min) });
  return t('history_page.cutoff_minutes_seconds', { min: String(min), sec: String(rest) });
}

/**
 * The Reading history page: first the switch for the whole capability, off until the reader turns it on, and below
 * it, only while it is on, the daily goal and this device's idle cut-off. The cut-off is last, since most readers
 * never change it, and is kept on each device, since how long a screen takes depends on how much it holds.
 */
export function historySettingsItems(settings: OrbisPluginSettings): SettingDefinitionItem[] {
  // Everything below the switch is hidden while it is off, as the Recall list page's is.
  const on = () => settings.historyEnabled === true;
  const minutes: Record<string, string> = {};
  for (const n of DAILY_MINUTE_CHOICES) {
    minutes[String(n)] = n === 0 ? t('history_page.no_goal') : t('history_page.n_minutes', { n: String(n) });
  }
  const cutoffs: Record<string, string> = {};
  for (const sec of cutoffChoices()) {
    const label = cutoffLabel(sec);
    cutoffs[String(sec)] = sec === CUTOFF_DEFAULT_SEC ? t('history_page.cutoff_default', { label }) : label;
  }
  return [
    {
      name: t('history_page.enabled'),
      desc: t('history_page.enabled_desc'),
      control: { type: 'toggle', key: 'historyEnabled' },
    },
    {
      type: 'group',
      visible: on,
      heading: t('history_page.goals_heading'),
      items: [
        {
          name: t('history_page.daily_goal'),
          desc: t('history_page.daily_goal_desc'),
          control: { type: 'dropdown', key: DAILY_GOAL_KEY, options: minutes },
        },
        {
          name: t('history_page.goal_notices'),
          desc: t('history_page.goal_notices_desc'),
          control: { type: 'toggle', key: 'historyGoalNotices' },
        },
      ],
    },
    {
      type: 'group',
      visible: on,
      heading: t('history_page.counting_heading'),
      items: [
        {
          name: t('history_page.cutoff'),
          desc: t('history_page.cutoff_desc'),
          control: { type: 'dropdown', key: 'historyIdleCutoffSec', options: cutoffs },
        },
      ],
    },
  ];
}
