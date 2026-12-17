// The daily-note line, without Obsidian: what a book's line says, where it goes in the note, when it is changed and
// when it is left alone, and a new note filled from the daily note template.
//
// Pure, so every rule can be tested on a note's text. `history-daily-note.ts` reads and writes the note. See
// docs/design/reading-history.md, The daily-note line.

import { formatDuration } from './history-format';
import { t } from './i18n';

/** Less than this in a day writes no line. */
const LINE_MIN_SEC = 60;

/** A book's line for a day: `- Read 34 min in [[Book]]`, with listening said apart. Null under a minute in all. */
export function readingLine(readSec: number, listenSec: number, link: string): string | null {
  if (readSec + listenSec < LINE_MIN_SEC) return null;
  if (listenSec < LINE_MIN_SEC)
    return t('history.note_read', { time: formatDuration(readSec + listenSec), book: link });
  if (readSec < LINE_MIN_SEC) return t('history.note_listened', { time: formatDuration(listenSec), book: link });
  return t('history.note_both', { read: formatDuration(readSec), listen: formatDuration(listenSec), book: link });
}

/** Stand-ins for a time and the book's link in a line's template, while it is made into a pattern. */
const TIME_TOKEN = 'ORBISTIMETOKEN';
const BOOK_TOKEN = 'ORBISBOOKTOKEN';

const escapeRegex = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Whether a line is one this wrote for the book, any time in it: not changed by the reader since. */
function isOurLine(line: string, link: string): boolean {
  const keys = ['history.note_read', 'history.note_listened', 'history.note_both'] as const;
  return keys.some((key) => {
    const template = t(key, { time: TIME_TOKEN, read: TIME_TOKEN, listen: TIME_TOKEN, book: BOOK_TOKEN });
    const pattern = escapeRegex(template).split(TIME_TOKEN).join('.+?').split(BOOK_TOKEN).join(escapeRegex(link));
    return new RegExp(`^${pattern}\\s*$`).test(line);
  });
}

/** A heading line's level and text, or null when the line isn't a heading. */
function headingOf(line: string): { level: number; text: string } | null {
  const m = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
  return m ? { level: m[1].length, text: m[2] } : null;
}

/**
 * The note with the book's line in it, or null when it needs no change. **A line with the book's link is the book's
 * line**: one this wrote is replaced, and one the reader changed is left alone, with no second line added. A new line
 * goes at the end of the note's **Reading** heading, at any level, or under a new one at the end of the note.
 */
export function withReadingLine(text: string, link: string, line: string): string | null {
  const lines = text.split('\n');
  const at = lines.findIndex((l) => l.includes(link));
  if (at >= 0) {
    if (!isOurLine(lines[at], link) || lines[at].trimEnd() === line) return null;
    lines[at] = line;
    return lines.join('\n');
  }
  const heading = t('history.note_heading');
  const start = lines.findIndex((l) => headingOf(l)?.text === heading);
  if (start < 0) {
    const body = text.replace(/\s+$/, '');
    return `${body}${body ? '\n\n' : ''}## ${heading}\n\n${line}\n`;
  }
  const level = headingOf(lines[start])?.level ?? 2;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    const h = headingOf(lines[i]);
    if (h && h.level <= level) {
      end = i;
      break;
    }
  }
  // After the section's last line with anything on it, so a blank line before the next heading stays.
  let last = end - 1;
  while (last > start && !lines[last].trim()) last--;
  const gap = last === start ? [''] : [];
  lines.splice(last + 1, 0, ...gap, line);
  return lines.join('\n');
}

/**
 * A new daily note's text from the daily note template, as the Daily notes core plugin fills it: `{{date}}` and
 * `{{time}}`, each with an optional format such as `{{date:dddd}}`, and `{{title}}`, the note's name.
 */
export function fillDailyTemplate(
  template: string,
  opts: { format(fmt: string): string; dateFormat: string; title: string }
): string {
  return template
    .replace(/{{\s*title\s*}}/gi, opts.title)
    .replace(/{{\s*(date|time)\s*(?::(.*?))?\s*}}/gi, (_m, kind: string, fmt?: string) =>
      opts.format(fmt?.trim() || (kind.toLowerCase() === 'date' ? opts.dateFormat : 'HH:mm'))
    );
}
