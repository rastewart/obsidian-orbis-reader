// The reminder: when Obsidian opens, or comes back to the front, after the time the reader set, and today's minutes
// goal isn't met yet, one notice says how much is left. Once a day on each device.
//
// A plugin runs only while Obsidian does, so there is no reminder at the set time itself. Off until the reader sets a
// time. See docs/design/reading-history.md, The reminder.

import { Notice, type Plugin } from 'obsidian';
import { readDeviceValue, writeDeviceValue } from './device-store';
import type { HistoryHub } from './history-hub';
import { t } from './i18n';
import { localDate } from './reading-history';

/** Where this device keeps the date it last reminded on. */
const REMINDED_KEY = 'orbis-history-reminded-day';

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** The times the reminder can be set to, every half hour from 6:00 to 23:30, as `HH:MM`. */
export function reminderTimes(): string[] {
  const out: string[] = [];
  for (let m = 6 * 60; m < 24 * 60; m += 30) {
    out.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
  }
  return out;
}

/**
 * The minutes left of today's goal when a reminder is due, or null when it isn't: a time set and passed, a minutes
 * goal not met, and no reminder yet today.
 */
export function reminderDue(opts: {
  time: string;
  now: Date;
  goalMin: number;
  sec: number;
  remindedOn: string | null;
}): number | null {
  const m = TIME.exec(opts.time);
  if (!m || opts.goalMin <= 0) return null;
  if (opts.now.getHours() * 60 + opts.now.getMinutes() < Number(m[1]) * 60 + Number(m[2])) return null;
  if (opts.remindedOn === localDate(opts.now.getTime())) return null;
  const left = Math.ceil((opts.goalMin * 60 - opts.sec) / 60);
  return left > 0 ? left : null;
}

/** What the reminder needs from the plugin. */
interface ReminderPlugin extends Plugin {
  settings: { historyEnabled?: boolean; historyReminder?: string };
}

/**
 * Remind once the totals are first read, which is when Obsidian opens, and whenever its window comes back to the
 * front. Not while it stays in front, since the reader is there already.
 */
export function startReminder(plugin: ReminderPlugin, hub: HistoryHub): void {
  const check = () => {
    if (plugin.settings.historyEnabled !== true || !hub.ready) return;
    const now = new Date();
    const { sec, goalMin } = hub.today(now.getTime());
    const left = reminderDue({
      time: plugin.settings.historyReminder ?? '',
      now,
      goalMin,
      sec,
      remindedOn: readDeviceValue(REMINDED_KEY),
    });
    if (left === null) return;
    writeDeviceValue(REMINDED_KEY, localDate(now.getTime()));
    new Notice(left === 1 ? t('history.reminder_one') : t('history.reminder', { n: String(left) }));
  };
  let opened = false;
  plugin.register(
    hub.onChange(() => {
      if (opened || !hub.ready) return;
      opened = true;
      check();
    })
  );
  plugin.registerDomEvent(window, 'focus', check);
  plugin.registerDomEvent(document, 'visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
}
