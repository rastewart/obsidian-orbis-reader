import type { SettingDefinitionItem } from 'obsidian';
import { reminderTimes } from './history-reminder';
import { t } from './i18n';
import {
  CUTOFF_DEFAULT_SEC,
  cutoffChoices,
  DAILY_MINUTE_CHOICES,
  entryOn,
  type GoalEntry,
  type GoalPath,
  goalOn,
  localDate,
  WEEKDAYS,
  type Weekday,
  withEntry,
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

/** The control for the missed day a week, and the prefix of the rest days' controls, one for each day of the week. */
const MISSES_KEY = `${HISTORY_GOAL_PREFIX}missesPerWeek`;
const REST_PREFIX = `${HISTORY_GOAL_PREFIX}restDays.`;

/** What a goal control shows: today's goal, or whether today's entry has the missed day or a rest day. */
export function readGoalControl(goals: readonly GoalEntry[], key: string, now = Date.now()): string | boolean {
  const entry = entryOn(goals, localDate(now));
  if (key === MISSES_KEY) return entry.missesPerWeek === 1;
  if (key.startsWith(REST_PREFIX)) return entry.restDays.includes(key.slice(REST_PREFIX.length) as Weekday);
  return String(goalOn(goals, localDate(now), key.slice(HISTORY_GOAL_PREFIX.length) as GoalPath));
}

/** The goals after a goal control is changed: a new entry dated today, so a past day keeps the goal it had. */
export function writeGoalControl(
  goals: readonly GoalEntry[],
  key: string,
  value: unknown,
  now = Date.now()
): GoalEntry[] {
  const today = localDate(now);
  if (key === MISSES_KEY) return withEntry(goals, today, (e) => (e.missesPerWeek = value === true ? 1 : 0));
  if (key.startsWith(REST_PREFIX)) {
    const day = key.slice(REST_PREFIX.length) as Weekday;
    return withEntry(goals, today, (e) => {
      const rest = new Set(e.restDays.filter((d) => d !== day));
      if (value === true) rest.add(day);
      e.restDays = WEEKDAYS.filter((d) => rest.has(d));
    });
  }
  return withGoal(goals, today, key.slice(HISTORY_GOAL_PREFIX.length) as GoalPath, Number(value));
}

/** The goals offered for a week, a month and a year, in minutes. 0 is no goal. */
const WEEK_MINUTE_CHOICES = [0, 30, 60, 90, 120, 180, 240, 300, 420, 600, 840];
const MONTH_MINUTE_CHOICES = [0, 120, 300, 600, 900, 1200, 1800, 2400, 3000];
const YEAR_MINUTE_CHOICES = [0, 1200, 3000, 6000, 9000, 12000, 18000, 24000, 30000];

/** The goals offered for books finished in a week, a month and a year. 0 is no goal. */
const WEEK_BOOK_CHOICES = [0, 1, 2, 3, 4, 5];
const MONTH_BOOK_CHOICES = [0, 1, 2, 3, 4, 5, 6, 8, 10, 12];
const YEAR_BOOK_CHOICES = [0, 5, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100];

/** The reminder's choices: none, then every half hour, each as the language writes a time. */
const reminderOptions = (): Record<string, string> => {
  const out: Record<string, string> = { '': t('history_page.no_reminder') };
  for (const time of reminderTimes()) {
    const [h, m] = time.split(':').map(Number);
    out[time] = new Date(2000, 0, 1, h, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  }
  return out;
};

/** The goals offered for chapters read in a day. 0 is no goal. */
const DAY_CHAPTER_CHOICES = [0, 1, 2, 3, 4, 5, 6, 8, 10];

/** A dropdown's choices from a list of counts: `No goal`, `1 book`, `12 books`. */
const countOptions = (
  choices: readonly number[],
  one: 'history_page.one_book' | 'history_page.one_chapter',
  many: 'history_page.n_books' | 'history_page.n_chapters'
): Record<string, string> =>
  Object.fromEntries(
    choices.map((n) => [String(n), n === 0 ? t('history_page.no_goal') : t(n === 1 ? one : many, { n: String(n) })])
  );
const bookOptions = (choices: readonly number[]) =>
  countOptions(choices, 'history_page.one_book', 'history_page.n_books');

/** A goal in minutes as a dropdown offers it: `No goal`, `45 minutes`, `1 hour`, `1 h 30 min` or `20 hours`. */
function minutesLabel(n: number): string {
  if (n === 0) return t('history_page.no_goal');
  if (n < 60) return t('history_page.n_minutes', { n: String(n) });
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (m) return t('history_page.hours_minutes', { h: String(h), m: String(m) });
  return h === 1 ? t('history_page.one_hour') : t('history_page.n_hours', { n: String(h) });
}

/** A dropdown's choices from a list of minutes. */
const minuteOptions = (choices: readonly number[]): Record<string, string> =>
  Object.fromEntries(choices.map((n) => [String(n), minutesLabel(n)]));

/** A goal dropdown's row. */
function goalRow(path: GoalPath, name: string, choices: Record<string, string>, desc?: string) {
  return { name, desc, control: { type: 'dropdown' as const, key: `${HISTORY_GOAL_PREFIX}${path}`, options: choices } };
}

/** A day of the week's name, 0 for Sunday, as the dates elsewhere in reading history are written. */
function weekdayName(index: number): string {
  // 4 January 2026 is a Sunday.
  return new Date(2026, 0, 4 + index).toLocaleDateString(undefined, { weekday: 'long' });
}

/** The days of the week, from the week's first day, each with its name. */
function weekdaysFrom(firstDay: number): { day: Weekday; name: string }[] {
  return Array.from({ length: 7 }, (_, i) => {
    const index = (firstDay + i) % 7;
    return { day: WEEKDAYS[index], name: weekdayName(index) };
  });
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
 * it, only while it is on, the goals in time, days and chapters, the listening goals, the books goals, the daily
 * streak's rest days and missed day, the reminder and the daily-note line, and this device's idle cut-off. The cut-off
 * is last, since most readers never change it, and is kept on each device, since how long a screen takes depends on
 * how much it holds. `firstDay` orders the rest days from the week's first day.
 */
export function historySettingsItems(settings: OrbisPluginSettings, firstDay = 0): SettingDefinitionItem[] {
  const on = () => settings.historyEnabled === true;
  const today = () => localDate(Date.now());
  const dailyGoals: GoalPath[] = ['minutes.day', 'listening.day', 'chapters.day'];
  const dailyGoal = () => dailyGoals.some((path) => goalOn(settings.historyGoals, today(), path) > 0);
  const days: Record<string, string> = { '0': t('history_page.no_goal') };
  for (let n = 1; n <= 7; n++)
    days[String(n)] = t(n === 1 ? 'history_page.one_day' : 'history_page.n_days', { n: String(n) });
  const cutoffs: Record<string, string> = {};
  for (const sec of cutoffChoices()) {
    const label = cutoffLabel(sec);
    cutoffs[String(sec)] = sec === CUTOFF_DEFAULT_SEC ? t('history_page.cutoff_default', { label }) : label;
  }
  const weekStarts: Record<string, string> = {
    locale: t('history_page.week_start_locale'),
    sunday: weekdayName(0),
    monday: weekdayName(1),
    saturday: weekdayName(6),
  };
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
        goalRow(
          'minutes.day',
          t('history_page.daily_goal'),
          minuteOptions(DAILY_MINUTE_CHOICES),
          t('history_page.daily_goal_desc')
        ),
        goalRow('minutes.week', t('history_page.weekly_goal'), minuteOptions(WEEK_MINUTE_CHOICES)),
        goalRow('minutes.month', t('history_page.monthly_goal'), minuteOptions(MONTH_MINUTE_CHOICES)),
        goalRow('minutes.year', t('history_page.yearly_goal'), minuteOptions(YEAR_MINUTE_CHOICES)),
        goalRow('days.week', t('history_page.days_week_goal'), days, t('history_page.days_week_goal_desc')),
        goalRow(
          'chapters.day',
          t('history_page.daily_chapters'),
          countOptions(DAY_CHAPTER_CHOICES, 'history_page.one_chapter', 'history_page.n_chapters'),
          t('history_page.daily_chapters_desc')
        ),
        {
          name: t('history_page.week_start'),
          desc: t('history_page.week_start_desc'),
          control: { type: 'dropdown', key: 'historyWeekStart', options: weekStarts },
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
      heading: t('history_page.listening_heading'),
      items: [
        goalRow(
          'listening.day',
          t('history_page.daily_listening'),
          minuteOptions(DAILY_MINUTE_CHOICES),
          t('history_page.listening_desc')
        ),
        goalRow('listening.week', t('history_page.weekly_listening'), minuteOptions(WEEK_MINUTE_CHOICES)),
        goalRow('listening.month', t('history_page.monthly_listening'), minuteOptions(MONTH_MINUTE_CHOICES)),
        goalRow('listening.year', t('history_page.yearly_listening'), minuteOptions(YEAR_MINUTE_CHOICES)),
      ],
    },
    {
      type: 'group',
      visible: on,
      heading: t('history_page.books_heading'),
      items: [
        goalRow(
          'books.week',
          t('history_page.weekly_books'),
          bookOptions(WEEK_BOOK_CHOICES),
          t('history_page.books_desc')
        ),
        goalRow('books.month', t('history_page.monthly_books'), bookOptions(MONTH_BOOK_CHOICES)),
        goalRow('books.year', t('history_page.yearly_books'), bookOptions(YEAR_BOOK_CHOICES)),
      ],
    },
    {
      type: 'group',
      // Rest days and the missed day are for the daily goals only, so they show once one is set.
      visible: () => on() && dailyGoal(),
      heading: t('history_page.streak_heading'),
      items: [
        {
          name: t('history_page.missed_day'),
          desc: t('history_page.missed_day_desc'),
          control: { type: 'toggle', key: MISSES_KEY },
        },
        { name: t('history_page.rest_days'), desc: t('history_page.rest_days_desc') },
        ...weekdaysFrom(firstDay).map(({ day, name }) => ({
          name,
          control: { type: 'toggle' as const, key: `${REST_PREFIX}${day}` },
        })),
      ],
    },
    {
      type: 'group',
      visible: on,
      heading: t('history_page.day_heading'),
      items: [
        {
          name: t('history_page.reminder'),
          desc: t('history_page.reminder_desc'),
          // The reminder says what's left of the minutes a day, so it shows once that goal is set.
          visible: () => on() && goalOn(settings.historyGoals, today(), 'minutes.day') > 0,
          control: { type: 'dropdown', key: 'historyReminder', options: reminderOptions() },
        },
        {
          name: t('history_page.daily_note'),
          desc: t('history_page.daily_note_desc'),
          control: { type: 'toggle', key: 'historyDailyNote' },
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
