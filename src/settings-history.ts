import type { App, Setting, SettingDefinitionItem, SettingGroupItem } from 'obsidian';
import { CHAPTER_MIN_CHOICES } from './chapters-read';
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
  ONE_AT_A_TIME,
  type OneGoalKind,
  oneGoalOn,
  WEEKDAYS,
  type Weekday,
  withEntry,
  withGoal,
  withOneGoal,
} from './reading-history';
import type { OrbisPluginSettings } from './settings';
import { leadRow } from './settings-rows';
import { WeeklyRestDaysModal } from './WeeklyRestDaysModal';

/**
 * The key the daily goal's control is bound to. Not a settings key: goals are a dated list, so the settings tab reads
 * and writes this through `goalOn` and `withGoal`, as it reaches the recording config through `gen.`.
 */
export const DAILY_GOAL_KEY = 'historyGoal.minutes.day';

/** The prefix every goal control's key starts with, and what follows it is a `GoalPath`. */
export const HISTORY_GOAL_PREFIX = 'historyGoal.';

/** The controls for the listening switch and the weekly streak, and the key the weekly rest days are saved under. */
const LISTENING_KEY = `${HISTORY_GOAL_PREFIX}countListening`;
const WEEK_STREAK_KEY = `${HISTORY_GOAL_PREFIX}weekStreakDays`;
const REST_KEY = `${HISTORY_GOAL_PREFIX}restDays`;

/**
 * The prefix of the chapters and books goals' keys, `historyGoal.one.chapters.week`, written by their rows with the
 * number for that period. The rows read the goal themselves, since a row shows a number and a period together.
 */
const ONE_PREFIX = `${HISTORY_GOAL_PREFIX}one.`;

/**
 * Whether the page is drawn again after a goal control changes, not only checked for what shows. The rest days row
 * draws its summary as it's drawn, so it needs the page drawn again. Changing the row's description from outside its
 * drawing, after a save, left Obsidian stuck in a loop.
 */
export const goalControlRedraws = (key: string): boolean => key === REST_KEY;

/** What a goal control shows: today's goal, or today's rules. */
export function readGoalControl(goals: readonly GoalEntry[], key: string, now = Date.now()): string | boolean {
  const entry = entryOn(goals, localDate(now));
  if (key === LISTENING_KEY) return entry.countListening;
  if (key === WEEK_STREAK_KEY) return String(entry.weekStreakDays);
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
  if (key === LISTENING_KEY) return withEntry(goals, today, (e) => (e.countListening = value === true));
  if (key === WEEK_STREAK_KEY) {
    const n = Math.round(Number(value));
    return withEntry(goals, today, (e) => (e.weekStreakDays = n >= 0 && n <= 7 ? n : e.weekStreakDays));
  }
  if (key === REST_KEY) {
    const days = Array.isArray(value) ? value : [];
    return withEntry(goals, today, (e) => (e.restDays = WEEKDAYS.filter((d) => days.includes(d))));
  }
  if (key.startsWith(ONE_PREFIX)) {
    const [kind, period] = key.slice(ONE_PREFIX.length).split('.') as [OneGoalKind, string];
    return withOneGoal(goals, today, kind, period, Number(value));
  }
  return withGoal(goals, today, key.slice(HISTORY_GOAL_PREFIX.length) as GoalPath, Number(value));
}

/** The goals offered for a week and a month, in minutes: a week in minutes or hours, a month in hours. 0 is no goal. */
const WEEK_MINUTE_CHOICES = [0, 30, 60, 90, 120, 180, 240, 300, 420, 600, 840];
const MONTH_MINUTE_CHOICES = [0, 120, 300, 600, 900, 1200, 1800, 2400, 3000];

/** The numbers offered for the chapters and books goals, by period. 0 is no goal. */
const ONE_GOAL_CHOICES: Record<OneGoalKind, Record<string, readonly number[]>> = {
  chapters: {
    day: [0, 1, 2, 3, 4, 5, 6, 8, 10],
    week: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30],
    month: [0, 5, 10, 15, 20, 25, 30, 40, 50, 60, 80, 100],
  },
  books: {
    week: [0, 1, 2, 3, 4, 5],
    month: [0, 1, 2, 3, 4, 5, 6, 8, 10, 12],
    year: [0, 5, 10, 12, 15, 20, 25, 30, 40, 50, 75, 100],
  },
};

/**
 * The number a chapters or books goal keeps when its period changes: the same, when the new period offers it, or the
 * nearest one that it does. No goal stays no goal.
 */
export function numberForPeriod(kind: OneGoalKind, period: string, n: number): number {
  if (n <= 0) return 0;
  const choices = (ONE_GOAL_CHOICES[kind][period] ?? []).filter((c) => c > 0);
  if (!choices.length || choices.includes(n)) return n;
  return choices.reduce((best, c) => (Math.abs(c - n) < Math.abs(best - n) ? c : best));
}

/** A dropdown's choices from a list of counts: `No goal`, `1 book`, `12 books`. */
const countOptions = (choices: readonly number[], kind: OneGoalKind): Record<string, string> => {
  const [one, many] =
    kind === 'books'
      ? (['history_page.one_book', 'history_page.n_books'] as const)
      : (['history_page.one_chapter', 'history_page.n_chapters'] as const);
  return Object.fromEntries(
    choices.map((n) => [String(n), n === 0 ? t('history_page.no_goal') : t(n === 1 ? one : many, { n: String(n) })])
  );
};

/** A period as the chapters and books rows offer it: `a day`, `a week`, `a month` or `a year`. */
const periodLabel = (period: string): string =>
  t(
    ({ day: 'history_page.per_day', week: 'history_page.per_week', month: 'history_page.per_month' } as const)[
      period as 'day'
    ] ?? 'history_page.per_year'
  );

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

/** How the chapters and books rows save: through the settings tab's one save point. */
type SaveControl = (key: string, value: unknown) => Promise<void>;

/**
 * The chapters or books row: a number and a period side by side, each with its own name for a screen reader. A
 * period chosen with no number set stays chosen in the row until a number is, since the goals keep only numbers.
 */
function oneGoalRow(
  settings: OrbisPluginSettings,
  kind: OneGoalKind,
  name: string,
  save: SaveControl
): SettingGroupItem {
  return {
    name,
    render: (setting: Setting) => {
      const held = oneGoalOn(settings.historyGoals, localDate(Date.now()), kind);
      let period: string = held.period;
      let number = held.goal;
      setting.addDropdown((count) => {
        count.selectEl.setAttribute('aria-label', t('history_page.count_label', { name }));
        const fill = () => {
          count.selectEl.empty();
          for (const [value, label] of Object.entries(countOptions(ONE_GOAL_CHOICES[kind][period], kind))) {
            count.addOption(value, label);
          }
          count.setValue(String(number));
        };
        fill();
        count.onChange((value) => {
          number = Number(value);
          void save(`${ONE_PREFIX}${kind}.${period}`, number);
        });
        setting.addDropdown((per) => {
          per.selectEl.setAttribute('aria-label', t('history_page.period_label', { name }));
          for (const p of ONE_AT_A_TIME[kind]) per.addOption(p, periodLabel(p));
          per.setValue(period);
          per.onChange((value) => {
            period = value;
            number = numberForPeriod(kind, period, number);
            fill();
            if (number > 0) void save(`${ONE_PREFIX}${kind}.${period}`, number);
          });
        });
      });
    },
  };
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

/** The weekly rest days as their row shows them, in the week's order: `None`, `Sunday`, `Saturday and Sunday`. */
export function restDaysSummary(days: readonly Weekday[], firstDay: number): string {
  const names = weekdaysFrom(firstDay)
    .filter((d) => days.includes(d.day))
    .map((d) => d.name);
  if (!names.length) return t('history_page.rest_none');
  if (names.length === 7) return t('history_page.rest_every_day');
  if (names.length === 1) return names[0];
  return t('history_page.rest_days_list', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/**
 * The daily streak's rest days row: the days as they stand, and **Choose**, which opens its dialog. Saved as one
 * change dated today, so seven days changed at once are one entry, and the page is drawn again to show them (see
 * `goalControlRedraws`). With no `app`, as in a test, it opens nothing.
 */
function weeklyRestRow(
  settings: OrbisPluginSettings,
  firstDay: number,
  save: SaveControl,
  app: App | undefined
): SettingGroupItem {
  const held = () => entryOn(settings.historyGoals, localDate(Date.now())).restDays;
  return {
    name: t('history_page.rest_days'),
    render: (setting: Setting) => {
      setting.setDesc(restDaysSummary(held(), firstDay));
      setting.addButton((button) =>
        button.setButtonText(t('history_page.choose')).onClick(() => {
          if (!app) return;
          new WeeklyRestDaysModal(app, held(), weekdaysFrom(firstDay), (days) => {
            void save(REST_KEY, days);
          }).open();
        })
      );
    },
  };
}

/** The row that opens the Mark rest days dialog, for days off past or ahead. With no way to open it, nothing. */
function markRestRow(open: (() => void) | undefined): SettingGroupItem {
  return {
    name: t('history_page.mark_rest_days'),
    desc: t('history_page.mark_rest_days_desc'),
    render: (setting: Setting) => {
      setting.addButton((button) => button.setButtonText(t('history_page.choose')).onClick(() => open?.()));
    },
  };
}

/**
 * What the Reading streaks and goals page needs besides the settings. Each has a default, so a test can leave it out.
 */
interface HistoryPageOptions {
  /** The week's first day, 0 for Sunday, which orders the rest days. */
  firstDay?: number;
  /** The settings tab's save point, for the rows that draw their own controls. */
  save?: SaveControl;
  /** Opens the Daily streak rest days dialog. With none, as in a test, it opens nothing. */
  app?: App;
  /** The first day of the week for Obsidian's language, named in the week-start option so a reader sees which. */
  languageDay?: number;
  /** Opens the Mark rest days dialog. */
  markRestDays?: () => void;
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
 * The Reading streaks and goals page: first the switch for the whole capability, off until the reader turns it on,
 * and below it, only while it is on, the streaks, the reading goals and the tracking options. **Streaks** has the daily
 * streak's rest days and the weekly streak's active days. **Reading goals** has reading time a day, a week and a
 * month, the chapters goal with the shortest chapter that counts, the books goal and the notices. Each of those two groups opens with a row that says what it's
 * for. **Tracking options** has the listening switch, the week's first day, the daily-note line and this device's idle
 * cut-off, settings most readers set once or never.
 * The cut-off is last, as the one kept on each device, since how long a screen takes depends on how much it holds.
 * See `HistoryPageOptions` for what else it needs.
 */
export function historySettingsItems(
  settings: OrbisPluginSettings,
  opts: HistoryPageOptions = {}
): SettingDefinitionItem[] {
  const { firstDay = 0, save = async () => {}, app, languageDay = 0, markRestDays } = opts;
  const on = () => settings.historyEnabled === true;
  const weekDays: Record<string, string> = { '0': t('history_page.no_week_streak') };
  for (let n = 1; n <= 7; n++)
    weekDays[String(n)] = t(n === 1 ? 'history_page.one_day_a_week' : 'history_page.n_days_a_week', { n: String(n) });
  const cutoffs: Record<string, string> = {};
  for (const sec of cutoffChoices()) {
    const label = cutoffLabel(sec);
    cutoffs[String(sec)] = sec === CUTOFF_DEFAULT_SEC ? t('history_page.cutoff_default', { label }) : label;
  }
  const chapterMins: Record<string, string> = {};
  for (const n of CHAPTER_MIN_CHOICES)
    chapterMins[String(n)] = n
      ? t('history_page.chapter_min_words', { n: n.toLocaleString() })
      : t('history_page.chapter_min_any');
  const weekStarts: Record<string, string> = {
    locale: t('history_page.week_start_locale', { day: weekdayName(languageDay) }),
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
      heading: t('history_page.streak_heading'),
      items: [
        // What the group is for, in a row of its own: a group has a heading and no description.
        leadRow(t('history_page.streaks_desc')),
        weeklyRestRow(settings, firstDay, save, app),
        {
          name: t('history_page.week_streak'),
          desc: t('history_page.week_streak_desc'),
          control: { type: 'dropdown', key: WEEK_STREAK_KEY, options: weekDays },
        },
        markRestRow(markRestDays),
      ],
    },
    {
      type: 'group',
      visible: on,
      heading: t('history_page.goals_heading'),
      items: [
        leadRow(t('history_page.goals_desc')),
        goalRow('minutes.day', t('history_page.daily_goal'), minuteOptions(DAILY_MINUTE_CHOICES)),
        goalRow('minutes.week', t('history_page.weekly_goal'), minuteOptions(WEEK_MINUTE_CHOICES)),
        goalRow('minutes.month', t('history_page.monthly_goal'), minuteOptions(MONTH_MINUTE_CHOICES)),
        oneGoalRow(settings, 'chapters', t('history_page.chapters'), save),
        {
          name: t('history_page.chapter_min'),
          desc: t('history_page.chapter_min_desc'),
          control: { type: 'dropdown', key: 'historyChapterMinWords', options: chapterMins },
        },
        oneGoalRow(settings, 'books', t('history_page.books'), save),
        {
          name: t('history_page.goal_notices'),
          control: { type: 'toggle', key: 'historyGoalNotices' },
        },
      ],
    },
    {
      type: 'group',
      visible: on,
      heading: t('history_page.tracking_heading'),
      items: [
        {
          name: t('history_page.count_listening'),
          desc: t('history_page.count_listening_desc'),
          control: { type: 'toggle', key: LISTENING_KEY },
        },
        {
          name: t('history_page.week_start'),
          desc: t('history_page.week_start_desc'),
          control: { type: 'dropdown', key: 'historyWeekStart', options: weekStarts },
        },
        {
          name: t('history_page.daily_note'),
          desc: t('history_page.daily_note_desc'),
          control: { type: 'toggle', key: 'historyDailyNote' },
        },
        {
          name: t('history_page.cutoff'),
          desc: t('history_page.cutoff_desc'),
          control: { type: 'dropdown', key: 'historyIdleCutoffSec', options: cutoffs },
        },
      ],
    },
  ];
}
