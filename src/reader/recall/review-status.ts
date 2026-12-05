// An entry's status in words: the review card's top line, the Recall list tab's rows, and when each answer brings the
// entry back. The numbers are `statusOf` and `daysAfter` (src/recall/schedule.ts).
//
// See docs/design/look-up-recall-list.md, Reviewing when the reader likes.

import { t } from '../../i18n';
import type { RecallStatus } from '../../recall/schedule';

/**
 * The card's status, a line each: *Last review: 2 days ago*, then *Review frequency: Every 4 days*. The box is not
 * named.
 */
export function statusLines(status: RecallStatus): [string, string] {
  const ago = status.lastDaysAgo;
  const last =
    ago === null
      ? t('recall.status_never')
      : ago === 0
        ? t('recall.status_today')
        : ago === 1
          ? t('recall.status_yesterday')
          : t('recall.status_days_ago', { n: String(ago) });
  const every =
    status.every === 1 ? t('recall.status_daily') : t('recall.status_every_days', { n: String(status.every) });
  return [t('recall.status_last', { when: last }), t('recall.status_frequency', { every })];
}

/** A Recall list tab row's status: *New*, *Due now*, *Due tomorrow* or *Due in 4 days*. */
export function rowStatus(status: RecallStatus): string {
  if (status.lastDaysAgo === null) return t('recall.status_new');
  if (status.dueIn <= 0) return t('recall.status_due');
  return status.dueIn === 1 ? t('recall.status_due_tomorrow') : t('recall.status_due_in', { n: String(status.dueIn) });
}

/** When an answer brings the entry back, under the answer's name: *Tomorrow*, or *In 4 days*. */
export function backIn(days: number): string {
  return days === 1 ? t('recall.back_tomorrow') : t('recall.back_in_days', { n: String(days) });
}
