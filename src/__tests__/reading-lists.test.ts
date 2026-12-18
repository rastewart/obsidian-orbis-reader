import { describe, expect, it } from 'vitest';
import { goalDraft, goalToSave } from '../collection-goal';
import { listLine, widgetListLine } from '../history-lists';
import {
  hasReadingGoal,
  listCrossed,
  listState,
  listSum,
  type ReadingListSum,
  readInGoal,
  readingListsOf,
  validGoal,
} from '../reading-lists';
import { type LibraryCollection, RULE_FIELD_TAG } from '../settings';

const GOAL = { from: '2027-01-01', by: '2027-06-30' };
const sum = (read: number, total: number, goal = GOAL): ReadingListSum => ({
  id: 'c',
  name: 'List',
  goal,
  read,
  total,
});

const list = (over: Partial<LibraryCollection> = {}): LibraryCollection => ({
  id: 'list',
  name: 'Five by June',
  ruleSets: [{ match: 'all', rules: [{ field: RULE_FIELD_TAG, op: 'is', value: 'list' }] }],
  readingGoal: GOAL,
  ...over,
});

/** A title note in the list, with its status and read date. */
const note = (path: string, status: string, dateRead = '', tags = ['list']) => ({
  path,
  tags,
  frontmatter: { orbis_note: 'title', title: path, reading_status: status, date_read: dateRead },
});

describe('readInGoal', () => {
  it('counts a book marked read with a read date from the first day to the last', () => {
    expect(readInGoal({ status: 'read', dateRead: '2027-01-01' }, GOAL)).toBe(true);
    expect(readInGoal({ status: 'read', dateRead: '2027-06-30' }, GOAL)).toBe(true);
    expect(readInGoal({ status: 'read', dateRead: '2027-03-14T20:15' }, GOAL)).toBe(true);
  });

  it('leaves out a book read outside the dates, not marked read, or with no date', () => {
    expect(readInGoal({ status: 'read', dateRead: '2026-12-31' }, GOAL)).toBe(false);
    expect(readInGoal({ status: 'read', dateRead: '2027-07-01' }, GOAL)).toBe(false);
    expect(readInGoal({ status: 'reading', dateRead: '2027-03-01' }, GOAL)).toBe(false);
    expect(readInGoal({ status: 'read', dateRead: '' }, GOAL)).toBe(false);
    expect(readInGoal({ status: 'read', dateRead: '03/14/2027' }, GOAL)).toBe(false);
  });

  it('compares a partial date at its own precision', () => {
    expect(readInGoal({ status: 'read', dateRead: '2027' }, GOAL)).toBe(true);
    expect(readInGoal({ status: 'read', dateRead: '2027-06' }, GOAL)).toBe(true);
    expect(readInGoal({ status: 'read', dateRead: '2027-07' }, GOAL)).toBe(false);
    expect(readInGoal({ status: 'read', dateRead: '2026' }, GOAL)).toBe(false);
  });
});

describe('validGoal and the dialog draft', () => {
  it('needs a finish-by date on or after the first day, which is today when empty', () => {
    expect(validGoal('', '2027-06-30', '2026-12-17')).toEqual({ from: '2026-12-17', by: '2027-06-30' });
    expect(validGoal('2027-01-01', '2027-01-01', '2026-12-17')).toEqual({ from: '2027-01-01', by: '2027-01-01' });
    expect(validGoal('2027-02-01', '2027-01-01', '2026-12-17')).toBeNull();
    expect(validGoal('', '', '2026-12-17')).toBeNull();
    expect(validGoal('', '2026-12-01', '2026-12-17')).toBeNull();
  });

  it('saves no goal for two empty dates, and refuses dates that make none', () => {
    const now = new Date(2026, 11, 17, 12).getTime();
    expect(goalToSave({ from: '', by: '' }, now)).toBeUndefined();
    expect(goalToSave({ from: '', by: '2027-06-30' }, now)).toEqual({ from: '2026-12-17', by: '2027-06-30' });
    expect(goalToSave({ from: '2027-01-01', by: '' }, now)).toBeNull();
    expect(goalDraft(undefined)).toEqual({ from: '', by: '' });
    expect(goalDraft(GOAL)).toEqual(GOAL);
  });
});

describe('listState and listCrossed', () => {
  it('is met once every book is read, passed after its date, and never met with no books', () => {
    expect(listState(sum(5, 5), '2027-03-01')).toBe('met');
    expect(listState(sum(5, 5), '2027-08-01')).toBe('met');
    expect(listState(sum(3, 5), '2027-03-01')).toBe('open');
    expect(listState(sum(3, 5), '2027-07-01')).toBe('passed');
    expect(listState(sum(0, 0), '2027-03-01')).toBe('open');
  });

  it('crosses only when the book read makes it met, on or before its date', () => {
    expect(listCrossed(sum(4, 5), sum(5, 5), '2027-03-01')).toBe(true);
    expect(listCrossed(sum(4, 5), sum(5, 5), '2027-06-30')).toBe(true);
    expect(listCrossed(sum(5, 5), sum(5, 5), '2027-03-01')).toBe(false);
    expect(listCrossed(sum(3, 5), sum(4, 5), '2027-03-01')).toBe(false);
    expect(listCrossed(sum(4, 5), sum(5, 5), '2027-07-01')).toBe(false);
    expect(listCrossed(undefined, sum(1, 1), '2027-03-01')).toBe(true);
  });
});

describe('readingListsOf', () => {
  const notes = [
    note('a.md', 'read', '2027-02-01'),
    note('b.md', 'read', '2026-11-01'),
    note('c.md', 'reading'),
    note('d.md', 'read', '2027-02-01', ['other']),
    { path: 'e.md', tags: ['list'], frontmatter: { title: 'Not a title note', reading_status: 'read' } },
  ];

  it('counts the title notes on each collection with a goal, and the ones read for it', () => {
    expect(readingListsOf([list()], notes)).toEqual([
      { id: 'list', name: 'Five by June', goal: GOAL, read: 1, total: 3 },
    ]);
  });

  it('leaves out collections with no goal, a damaged goal, or reading records', () => {
    const damaged = list({ id: 'bad', readingGoal: { from: 2027, by: null } as unknown as typeof GOAL });
    const records = list({ id: 'records', species: 'reading_record' });
    const none = list({ id: 'none', readingGoal: undefined });
    expect(readingListsOf([damaged, records, none], notes)).toEqual([]);
    expect(hasReadingGoal(damaged)).toBe(false);
  });

  it('counts one note as the override says, for a status the cache has not caught up with', () => {
    const read = { path: 'c.md', member: { status: 'read', dateRead: '2027-03-01' } };
    expect(readingListsOf([list()], notes, read)[0].read).toBe(2);
    const unread = { path: 'a.md', member: { status: null, dateRead: '' } };
    expect(readingListsOf([list()], notes, unread)[0].read).toBe(0);
  });

  it('counts a widget’s records the same way', () => {
    const members = [
      { status: 'read', dateRead: '2027-02-01' },
      { status: 'read', dateRead: '2028-01-01' },
    ];
    expect(listSum(list(), members)).toMatchObject({ read: 1, total: 2 });
  });
});

describe('listLine', () => {
  it('says books read, books left and the date, and ✓ once met', () => {
    const open = listLine(sum(3, 5), '2027-03-01');
    expect(open.text).toMatch(/^3 of 5 read · 2 left by /);
    expect(open.met).toBe(false);
    expect(listLine(sum(5, 5), '2027-03-01')).toEqual({ text: '5 of 5 read', met: true });
    expect(listLine(sum(3, 5), '2027-07-01').text).toMatch(/^3 of 5 read · .+ passed$/);
    expect(listLine(sum(0, 0), '2027-03-01').text).toMatch(/^No books yet · by /);
  });

  it('gives the year only when the date is not this year', () => {
    expect(listLine(sum(1, 2), '2027-03-01').text).not.toMatch(/2027/);
    expect(listLine(sum(1, 2), '2026-12-17').text).toMatch(/2027/);
  });
});

describe('widgetListLine', () => {
  it('is the list’s line with ✓ once met, and nothing without a goal', () => {
    const read = { status: 'read', dateRead: '2027-02-01' };
    expect(widgetListLine(list({ readingGoal: { from: '2027-01-01', by: '2099-12-31' } }), [read])).toBe(
      '1 of 1 read · ✓ met'
    );
    expect(widgetListLine(list({ readingGoal: undefined }), [read])).toBeUndefined();
    expect(widgetListLine(null, [read])).toBeUndefined();
  });
});
