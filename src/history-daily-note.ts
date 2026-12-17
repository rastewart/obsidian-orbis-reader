// The daily-note line: each day's reading of a book written to that day's daily note, when the book closes and at
// midnight.
//
// Follows the Daily notes core plugin's folder, date format and template, and does nothing while that plugin is off.
// The time is the book's across every device, from the hub. The rules for the line are in `daily-note-line.ts`. See
// docs/design/reading-history.md, The daily-note line.

import { type App, moment, normalizePath, TFile } from 'obsidian';
import { fillDailyTemplate, readingLine, withReadingLine } from './daily-note-line';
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
  template?: string;
}

const DEFAULT_FORMAT = 'YYYY-MM-DD';

/** As much of a moment as this uses. */
interface MomentLike {
  format(fmt: string): string;
  hour(): number;
  minute(): number;
  set(to: { hour: number; minute: number }): MomentLike;
}

/** Obsidian's moment, which its typings give as the module and not the function it is. Read when called. */
const momentAt = (input?: string, format?: string): MomentLike =>
  (moment as unknown as (input?: string, format?: string) => MomentLike)(input, format);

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
 * date with less than a minute of the book writes nothing. A note that isn't there yet is made from the template.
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
    const { readSec, listenSec } = plugin.history.bookDayOn(book.path, date);
    const notePath = dailyNotePath(options, date);
    const link = plugin.app.fileManager.generateMarkdownLink(book, notePath, undefined, title || book.basename);
    const line = readingLine(readSec, listenSec, link);
    if (!line) continue;
    const note = await dailyNote(plugin.app, options, date, notePath);
    await plugin.app.vault.process(note, (text) => withReadingLine(text, link, line) ?? text);
  }
}

/** Where a date's daily note is: the folder, then the date in the note format, which may hold folders of its own. */
function dailyNotePath(options: DailyNoteOptions, date: string): string {
  const name = momentAt(date, 'YYYY-MM-DD').format(options.format?.trim() || DEFAULT_FORMAT);
  return normalizePath(`${options.folder?.trim() ?? ''}/${name}.md`);
}

/** A date's daily note, made from the template, with its folders, when it isn't there yet. */
async function dailyNote(app: App, options: DailyNoteOptions, date: string, notePath: string): Promise<TFile> {
  const held = app.vault.getAbstractFileByPath(notePath);
  if (held instanceof TFile) return held;
  const folder = notePath.split('/').slice(0, -1).join('/');
  if (folder && !app.vault.getAbstractFileByPath(folder)) await app.vault.createFolder(folder);
  return app.vault.create(notePath, await templateText(app, options, date, notePath));
}

/** The daily note template filled for a date, or nothing when there is none. */
async function templateText(app: App, options: DailyNoteOptions, date: string, notePath: string): Promise<string> {
  const name = options.template?.trim();
  if (!name) return '';
  const file = app.metadataCache.getFirstLinkpathDest(name, '') ?? app.vault.getAbstractFileByPath(`${name}.md`);
  if (!(file instanceof TFile)) return '';
  const now = momentAt();
  const when = momentAt(date, 'YYYY-MM-DD').set({ hour: now.hour(), minute: now.minute() });
  return fillDailyTemplate(await app.vault.read(file), {
    format: (fmt) => when.format(fmt),
    dateFormat: options.format?.trim() || DEFAULT_FORMAT,
    title: notePath.split('/').pop()?.replace(/\.md$/, '') ?? date,
  });
}
