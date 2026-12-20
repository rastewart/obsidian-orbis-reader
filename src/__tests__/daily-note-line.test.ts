import { describe, expect, it } from 'vitest';
import { readingLine, withReadingLine } from '../daily-note-line';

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
});
