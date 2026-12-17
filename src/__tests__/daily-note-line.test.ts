import { describe, expect, it } from 'vitest';
import { fillDailyTemplate, readingLine, withReadingLine } from '../daily-note-line';
import { reminderDue, reminderTimes } from '../history-reminder';

const LINK = '[[sample.epub|Sample Book]]';

describe('the daily-note line', () => {
  it('says the time, with listening apart, and nothing under a minute', () => {
    expect(readingLine(2040, 0, LINK)).toBe(`- Read 34 min in ${LINK}`);
    expect(readingLine(2040, 30, LINK)).toBe(`- Read 34 min in ${LINK}`);
    expect(readingLine(0, 600, LINK)).toBe(`- Listened 10 min in ${LINK}`);
    expect(readingLine(1800, 600, LINK)).toBe(`- Read 30 min and listened 10 min in ${LINK}`);
    expect(readingLine(59, 0, LINK)).toBeNull();
  });

  it('goes under a new Reading heading at the end of a note without one', () => {
    expect(withReadingLine('', LINK, `- Read 5 min in ${LINK}`)).toBe(`## Reading\n\n- Read 5 min in ${LINK}\n`);
    expect(withReadingLine('# Thursday\n\nWent out.\n\n', LINK, `- Read 5 min in ${LINK}`)).toBe(
      `# Thursday\n\nWent out.\n\n## Reading\n\n- Read 5 min in ${LINK}\n`
    );
  });

  it('goes at the end of the Reading section, at any level, before the next heading', () => {
    const note = '# Day\n\n### Reading\n- Read 3 min in [[other.epub|Other]]\n\n### Later\nText\n';
    expect(withReadingLine(note, LINK, `- Read 5 min in ${LINK}`)).toBe(
      `# Day\n\n### Reading\n- Read 3 min in [[other.epub|Other]]\n- Read 5 min in ${LINK}\n\n### Later\nText\n`
    );
    expect(withReadingLine('## Reading\n\n## Notes\n', LINK, 'x')).toBe('## Reading\n\nx\n\n## Notes\n');
  });

  it('replaces its own line in place, and leaves a line the reader changed', () => {
    const note = `## Reading\n- Read 5 min in ${LINK}\n## Notes\n`;
    expect(withReadingLine(note, LINK, `- Read 20 min in ${LINK}`)).toBe(
      `## Reading\n- Read 20 min in ${LINK}\n## Notes\n`
    );
    expect(withReadingLine(note, LINK, `- Read 5 min in ${LINK}`)).toBeNull();
    expect(withReadingLine(`- Loved the ending of ${LINK}\n`, LINK, `- Read 20 min in ${LINK}`)).toBeNull();
  });

  it('fills a new note from the daily note template', () => {
    const format = (fmt: string) => `<${fmt}>`;
    const filled = fillDailyTemplate('# {{title}}\n{{date}} {{date:dddd}} {{ time }} {{time:h a}}', {
      format,
      dateFormat: 'YYYY-MM-DD',
      title: '2026-12-17',
    });
    expect(filled).toBe('# 2026-12-17\n<YYYY-MM-DD> <dddd> <HH:mm> <h a>');
  });
});

describe('the reminder', () => {
  const at = (h: number, m = 0) => new Date(2026, 11, 17, h, m);
  const due = (over: Partial<Parameters<typeof reminderDue>[0]>) =>
    reminderDue({ time: '18:00', now: at(18, 30), goalMin: 30, sec: 12 * 60, remindedOn: null, ...over });

  it('says the minutes left once the time has passed and the goal isn’t met', () => {
    expect(due({})).toBe(18);
    expect(due({ sec: 29 * 60 + 1 })).toBe(1);
  });

  it('is not due before the time, with no time or goal, with the goal met, or a second time today', () => {
    expect(due({ now: at(17, 59) })).toBeNull();
    expect(due({ time: '' })).toBeNull();
    expect(due({ goalMin: 0 })).toBeNull();
    expect(due({ sec: 30 * 60 })).toBeNull();
    expect(due({ remindedOn: '2026-12-17' })).toBeNull();
    expect(due({ remindedOn: '2026-12-16' })).toBe(18);
  });

  it('can be set every half hour from 6:00 to 23:30', () => {
    const times = reminderTimes();
    expect(times[0]).toBe('06:00');
    expect(times.at(-1)).toBe('23:30');
    expect(times).toHaveLength(36);
  });
});
