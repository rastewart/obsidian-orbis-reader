// Reading lists: a Library collection with a date to finish it by, such as five books by June. Pure, so the rules can
// be pinned by tests. See docs/design/reading-streaks-and-goals.md, Reading lists.
//
// A book counts as read when its title note says `reading_status: read` with a `date_read` from the goal's first day
// to its last. So a print book with no file counts too, once it's marked read. The members are the collection's now,
// so the list grows or shrinks when its filters change.

import { matchesCollection } from './library/collection';
import { parseRecordDate } from './library/dates';
import { type Frontmatter, parseRecord } from './library/record';
import type { LibraryCollection } from './settings';

/** A collection's reading goal: the first day books read count from, and the day to finish by. ISO days. */
export interface ReadingGoal {
  from: string;
  by: string;
}

/** What a reading list needs to know about one of its books. */
export interface ListMember {
  status: string | null;
  dateRead: string;
}

/** One reading list, counted. */
export interface ReadingListSum {
  id: string;
  name: string;
  goal: ReadingGoal;
  read: number;
  total: number;
}

/** A note, as much of it as gathering needs. */
interface ListCandidate {
  path: string;
  tags: string[];
  frontmatter: Frontmatter | null;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A read date as far as it was written: `2026`, `2026-06` or `2026-06-14`, or null when it isn't a date. A partial
 * date is compared at its own precision, so a book read in `2027` counts toward a list running through 2027.
 */
export function datePart(value: string): string | null {
  const date = parseRecordDate(value);
  if (!date) return null;
  const iso = `${date.year}-${pad(date.month)}-${pad(date.day)}`;
  return iso.slice(0, date.precision === 'year' ? 4 : date.precision === 'month' ? 7 : 10);
}

/** Whether a book was read for the goal: marked read, with a read date from its first day to its last. */
export function readInGoal(member: ListMember, goal: ReadingGoal): boolean {
  if (member.status !== 'read') return false;
  const part = datePart(member.dateRead);
  if (!part) return false;
  return part >= goal.from.slice(0, part.length) && part <= goal.by.slice(0, part.length);
}

/** A goal from the dialog's two dates, or null when they don't make one. An empty first day is today. */
export function validGoal(from: string, by: string, today: string): ReadingGoal | null {
  const start = from || today;
  if (!ISO_DAY.test(start) || !ISO_DAY.test(by) || start > by) return null;
  return { from: start, by };
}

/** Where a list stands: every book read, its date passed, or still going. A list with no books is never met. */
export function listState(sum: ReadingListSum, today: string): 'met' | 'passed' | 'open' {
  if (sum.total > 0 && sum.read >= sum.total) return 'met';
  return today > sum.goal.by ? 'passed' : 'open';
}

/** Whether a book just marked read met the list, on or before its date. `before` counts the book as not read. */
export function listCrossed(before: ReadingListSum | undefined, after: ReadingListSum, today: string): boolean {
  if (today > after.goal.by || listState(after, today) !== 'met') return false;
  return !before || listState(before, today) !== 'met';
}

/** Whether a collection has a goal of the right shape. A synced file damaged by hand has none. */
export const hasReadingGoal = (c: LibraryCollection): boolean =>
  typeof c.readingGoal?.from === 'string' && typeof c.readingGoal.by === 'string';

/**
 * Each title collection with a reading goal, counted over the notes given. `override` says what one note holds
 * instead of what its frontmatter says, for a book marked read before the metadata cache has caught up.
 */
export function readingListsOf(
  collections: readonly LibraryCollection[],
  candidates: readonly ListCandidate[],
  override?: { path: string; member: ListMember }
): ReadingListSum[] {
  const lists = collections.filter((c) => hasReadingGoal(c) && (c.species ?? 'title') === 'title');
  return lists.map((collection) => {
    const members: ListMember[] = [];
    for (const note of candidates) {
      if (!matchesCollection(collection, note)) continue;
      const record = parseRecord(note.path, note.frontmatter);
      if (record) members.push(note.path === override?.path ? override.member : record);
    }
    return listSum(collection, members);
  });
}

/** A collection's reading list, counted over its members. Its goal must be set. */
export function listSum(collection: LibraryCollection, members: readonly ListMember[]): ReadingListSum {
  const goal = collection.readingGoal as ReadingGoal;
  const read = members.filter((m) => readInGoal(m, goal)).length;
  return { id: collection.id, name: collection.name, goal, read, total: members.length };
}
