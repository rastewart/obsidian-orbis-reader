// What the book sources page says about a failure, and about each book in a download's report.

import { t } from '../i18n';
import type { SourceFailure } from './client';
import type { DownloadOutcome } from './download';

/** What a failure says to the reader. One string each, because each has a different next step. */
const FAILURE_MESSAGES: Record<SourceFailure, Parameters<typeof t>[0]> = {
  unreachable: 'sources.failed_unreachable',
  'requires-authentication': 'sources.failed_requires_authentication',
  unauthorized: 'sources.failed_unauthorized',
  forbidden: 'sources.failed_forbidden',
  'not-found': 'sources.failed_not_found',
  unavailable: 'sources.failed_unavailable',
  'rate-limited': 'sources.failed_rate_limited',
  'server-error': 'sources.failed_server',
  'too-large': 'sources.failed_too_large',
  unreadable: 'sources.failed_unreadable',
  'not-opds': 'sources.failed_not_opds',
  'private-address': 'sources.failed_private_address',
};

/**
 * What became of one book, in the words the report shows.
 *
 * **The path is the point.** "Saved" says nothing a reader can act on; "Saved to Library/Downloads/Sample Book - Jane
 * Doe.epub" tells them where the thing now lives, which is the question a download leaves behind. A skipped book
 * says where the copy it found already is, for the same reason.
 */
export function reportLine(outcome: DownloadOutcome): string {
  if (outcome.kind === 'saved') {
    return outcome.notePath
      ? t('sources.report_saved_cataloged', { path: outcome.path })
      : t('sources.report_saved', { path: outcome.path });
  }
  if (outcome.kind === 'skipped') return t('sources.report_skipped', { path: outcome.path });
  // The server's own words after ours, as a browse failure has them — see `failureText`. A vault's error is not a
  // server's, so it follows bare.
  if (outcome.reason !== 'write-failed') {
    return t('sources.report_failed', { reason: failureText({ reason: outcome.reason, detail: outcome.detail }) });
  }
  const write = t('sources.failed_write');
  return t('sources.report_failed', { reason: outcome.detail ? `${write}\n${outcome.detail}` : write });
}

/**
 * What to tell the reader about a failure: our sentence, and the server's own if it gave one.
 *
 * **A server that asks for credentials usually says why.** Standard Ebooks answers its OPDS feed with
 * `realm="Enter your Patrons Circle email address and leave the password empty."` — which names the membership and the
 * odd blank-password shape, neither of which we could have known. Ours first, because it says what happened; theirs
 * second, because it says what to do.
 *
 * **Labeled as theirs.** The line is whatever sits in front of the feed chose to write — a sentence from Standard
 * Ebooks, a bare name from a reverse proxy — and a bare name on a line of its own read as a stray heading.
 */
export function failureText(result: { reason: SourceFailure; detail?: string }): string {
  const ours = t(FAILURE_MESSAGES[result.reason]);
  return result.detail ? `${ours}\n${t('sources.source_says', { words: result.detail })}` : ours;
}
