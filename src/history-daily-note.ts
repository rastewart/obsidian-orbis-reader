// The daily-note line: each day's reading of a book written to that day's daily note, when the book closes and at
// midnight.
//
// Follows the Daily notes core plugin's folder and date format, and does nothing while that plugin is off.
// The time is the book's across every device, from the hub. The rules for the line are in `daily-note-line.ts`. See
// docs/design/reading-streaks-and-goals.md, The daily-note line.

import { type App, moment, normalizePath, TFile } from 'obsidian';
import { readingLine, withReadingLine } from './daily-note-line';
import type { HistoryHub } from './history-hub';

/** What the line needs from the plugin. */
interface DailyNotePlugin {
  app: App;
  history: HistoryHub;
  settings: { historyEnabled?: boolean; historyDailyNote?: boolean };
}

/** The Daily notes core plugin's settings, or null while it is off. */
interface DailyNoteOptions {
  folder?: string;
  format?: string;
}

const DEFAULT_FORMAT = 'YYYY-MM-DD';

/** As much of a moment as this uses. */
interface MomentLike {
  format(fmt: string): string;
}

/** Obsidian's moment, which its typings give as the module and not the function it is. Read when called. */
const momentAt = (input: string, format: string): MomentLike =>
  (moment as unknown as (input: string, format: string) => MomentLike)(input, format);

/** The Daily notes core plugin's settings, or null while it is off. It is undocumented, hence the guarded cast. */
function dailyNoteOptions(app: App): DailyNoteOptions | null {
  const plugin = (
    app as unknown as {
      internalPlugins?: {
        getPluginById(id: string): { enabled?: boolean; instance?: { options?: DailyNoteOptions } } | null;
      };
    }
  ).internalPlugins?.getPluginById('daily-notes');
  return plugin?.enabled ? (plugin.instance?.options ?? {}) : null;
}

/**
 * Write the book's line in each date's daily note, while the line is on and the Daily notes core plugin is too. A
 * date with less than a minute of the book writes nothing.
 *
 * **Only a note that is there already gets the line.** The setting is shared, so every device that reads writes the
 * line. If each one made the day's note when it had none, two devices could each make it before sync, and sync would
 * be left with two notes for one day, or a conflict.
 */
export async function writeDailyNoteLines(
  plugin: DailyNotePlugin,
  book: TFile,
  title: string,
  dates: readonly string[]
): Promise<void> {
  if (plugin.settings.historyEnabled !== true || plugin.settings.historyDailyNote !== true) return;
  const options = dailyNoteOptions(plugin.app);
  if (!options) return;
  for (const date of dates) {
    const note = plugin.app.vault.getAbstractFileByPath(dailyNotePath(options, date));
    if (!(note instanceof TFile)) continue;
    const { readSec, listenSec } = plugin.history.bookDayOn(book.path, date);
    const link = plugin.app.fileManager.generateMarkdownLink(book, note.path, undefined, title || book.basename);
    const line = readingLine(readSec, listenSec, link);
    if (!line) continue;
    await plugin.app.vault.process(note, (text) => withReadingLine(text, link, line) ?? text);
  }
}

/** Where a date's daily note is: the folder, then the date in the note format, which may hold folders of its own. */
function dailyNotePath(options: DailyNoteOptions, date: string): string {
  const name = momentAt(date, 'YYYY-MM-DD').format(options.format?.trim() || DEFAULT_FORMAT);
  return normalizePath(`${options.folder?.trim() ?? ''}/${name}.md`);
}
