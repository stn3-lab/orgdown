/**
 * Journal bucket resolution (ADR-0007).
 *
 * The Inbox is a directory of plain-text files, one per period, mirroring
 * Emacs' `org-journal`. This module is the single definition of how an instant
 * maps to a bucket and how a bucket maps to a workspace path, so the writer and
 * the reader can never disagree.
 *
 * All arithmetic is in local time, matching how a user reads their own journal:
 * "today" means the local day, not the UTC day.
 */

import { ATTACHMENTS_DIRECTORY } from './attachments.ts';
import { isReportablePath } from '../workspace/unreadable.ts';

/** Period covered by one journal file. */
export type JournalGranularity = 'daily' | 'weekly' | 'monthly' | 'yearly';

/**
 * Granularity a workspace uses until the user chooses otherwise.
 *
 * Weekly bounds both the file count and the rewrite cost for a log that
 * accumulates every day, while staying fine enough to read as a journal.
 * See ADR-0007 for why this deviates from `org-journal`'s `daily` default.
 */
export const DEFAULT_JOURNAL_GRANULARITY: JournalGranularity = 'weekly';

/** Every granularity a workspace may be configured with. */
const GRANULARITIES: readonly JournalGranularity[] = ['daily', 'weekly', 'monthly', 'yearly'];

/**
 * Narrows a value to a granularity.
 *
 * Exported because more than one reader has to answer "is this workspace
 * configured with something we understand": the application parsing its
 * settings, and the bridge picking a bucket for a capture made while no window
 * is open. A second list would be a second answer.
 *
 * @param value - Value to test.
 * @returns `true` when the value names a granularity.
 */
export const isJournalGranularity = (value: unknown): value is JournalGranularity =>
  typeof value === 'string' && (GRANULARITIES as readonly string[]).includes(value);

/** A single journal file. */
export interface JournalBucket {
  /** Period granularity of this bucket. */
  readonly granularity: JournalGranularity;
  /**
   * Canonical id: the first day of the period as `YYYY-MM-DD`.
   *
   * Every granularity uses the same shape, so the id sorts chronologically as
   * plain text and needs exactly one parser.
   */
  readonly id: string;
  /** Workspace-relative path, e.g. `journal/2026/2026-09-13.org`. */
  readonly path: string;
  /** Inclusive local start of the period. */
  readonly start: Date;
}

/** Top-level directory holding every journal bucket. */
export const JOURNAL_DIRECTORY = 'journal';

/** File extension for journal buckets. */
const JOURNAL_EXTENSION = '.org';

/** Bucket ids are always the first day of the period. */
const BUCKET_ID_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const pad = (value: number, length = 2): string => String(value).padStart(length, '0');

const startOfLocalDay = (date: Date): Date =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

/**
 * Returns the first day of the period containing an instant.
 *
 * Weeks start on Monday, following ISO-8601, which is what `org-journal` and
 * Org's own week semantics use.
 *
 * @param instant - Moment to place, interpreted in local time.
 * @param granularity - Workspace journal granularity.
 * @returns Local midnight of the period's first day.
 */
const startOfPeriod = (instant: Date, granularity: JournalGranularity): Date => {
  const start = startOfLocalDay(instant);

  switch (granularity) {
    case 'daily':
      return start;
    case 'weekly':
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      return start;
    case 'monthly':
      return new Date(start.getFullYear(), start.getMonth(), 1);
    case 'yearly':
      return new Date(start.getFullYear(), 0, 1);
  }
};

/**
 * Formats a day as `YYYY-MM-DD` in local time.
 * @param date - Local date.
 * @returns The canonical id.
 */
const formatDay = (date: Date): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/**
 * Resolves the bucket that contains an instant.
 * @param instant - Moment to place, interpreted in local time.
 * @param granularity - Workspace journal granularity.
 * @returns The bucket for that instant.
 */
export const resolveJournalBucket = (
  instant: Date,
  granularity: JournalGranularity,
): JournalBucket => {
  const start = startOfPeriod(instant, granularity);
  const id = formatDay(start);

  return {
    granularity,
    id,
    start,
    // The directory is the calendar year of the first day, so a week that
    // begins in late December belongs to the earlier year.
    path: `${JOURNAL_DIRECTORY}/${start.getFullYear()}/${id}${JOURNAL_EXTENSION}`,
  };
};

/**
 * Reconstructs a bucket from a workspace path.
 *
 * **A file named for a real day is a bucket, whatever the workspace is set to**
 * (`ADR-0186`). The granularity decides where a *new* bucket goes
 * ({@link resolveJournalBucket}); it is the wrong instrument for deciding which
 * files are readable, because the files outlive the setting: a journal written
 * while this workspace was `daily` keeps its daily names, and a file that is
 * only readable while a setting says so is text the application hides from the
 * person who wrote it (`ADR-0002`).
 *
 * What is still refused: a name that is not a day (`journal/2026/scratch.org`),
 * a day that does not exist (`2026-02-30` — the `Date` constructor rolls those
 * over, so the result is compared back), and a path that is not
 * `journal/<year>/<file>.org`. The directory's year is **not** compared against
 * the name: moving a file between year folders by hand must not make its
 * contents disappear either.
 *
 * The returned bucket is the workspace's own when the day happens to be the
 * period's first day under the current setting, and `daily` otherwise — a file
 * named for one day is appended to as a one-day file (`journal/file.ts`).
 *
 * @param path - Workspace-relative path, e.g. `journal/2026/2026-09-13.org`.
 * @param granularity - Granularity the workspace is configured with.
 * @returns The bucket, or `null` when the path is not a journal bucket.
 */
export const parseJournalBucketPath = (
  path: string,
  granularity: JournalGranularity,
): JournalBucket | null => {
  const bucket = resolveDayNamedFile(path, granularity);

  return bucket;
};

/**
 * Reads a path as a journal file named for a day.
 *
 * The single place that decides "is this name a day": the reader
 * ({@link parseJournalBucketPath}) and the report of what could not be read
 * ({@link unreadableJournalFiles}) have to agree, or a file would be both
 * unreadable and unmentioned.
 *
 * @param path - Workspace-relative path.
 * @param granularity - Granularity the workspace is configured with.
 * @returns The bucket, or `null` when the name is not a day.
 */
const resolveDayNamedFile = (
  path: string,
  granularity: JournalGranularity,
): JournalBucket | null => {
  const segments = path.split('/');
  if (segments.length !== 3 || segments[0] !== JOURNAL_DIRECTORY) {
    return null;
  }
  if (!/^\d{4}$/u.test(segments[1])) {
    return null;
  }

  const fileName = segments[2];
  if (!fileName.endsWith(JOURNAL_EXTENSION)) {
    return null;
  }

  const id = fileName.slice(0, -JOURNAL_EXTENSION.length);
  const match = BUCKET_ID_PATTERN.exec(id);
  if (match === null) {
    return null;
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const start = new Date(year, month - 1, day);
  if (
    start.getFullYear() !== year ||
    start.getMonth() !== month - 1 ||
    start.getDate() !== day
  ) {
    return null;
  }

  const bucket: JournalBucket = {
    granularity: resolveJournalBucket(start, granularity).path === path ? granularity : 'daily',
    id,
    path,
    start,
  };

  return bucket;
};

/**
 * Files in the journal directory that the journal view cannot read (`ADR-0188`).
 *
 * The Inbox is a view over `journal/`, and a view that cannot read a file must
 * say so rather than leave the text invisible (`ADR-0002`, `ADR-0186`). Two
 * kinds of file are **not** reported, because they are read by something else:
 *
 * * anything under `journal/attachments/` — attachments are read as bytes and
 *   rendered by their own surfaces (`F-CI-002`);
 * * a file whose name begins with a dot — the system's own files, not text
 *   somebody wrote.
 *
 * @param paths - Every path the workspace's journal directory holds.
 * @returns The paths nothing in the application will show a reader.
 */
export const unreadableJournalFiles = (paths: readonly string[]): readonly string[] =>
  paths.filter(
    (path) =>
      path.startsWith(`${JOURNAL_DIRECTORY}/`) &&
      !path.startsWith(`${ATTACHMENTS_DIRECTORY}/`) &&
      isReportablePath(path) &&
      resolveDayNamedFile(path, DEFAULT_JOURNAL_GRANULARITY) === null,
  );

/**
 * Orders buckets newest first.
 * @param a - Left bucket.
 * @param b - Right bucket.
 * @returns Negative when `a` is newer, positive when older, zero when equal.
 */
export const compareJournalBucketsDescending = (a: JournalBucket, b: JournalBucket): number =>
  b.id.localeCompare(a.id);

/**
 * Deduplicates and sorts a set of journal paths newest first.
 * @param paths - Workspace-relative paths, possibly including non-bucket files.
 * @param granularity - Granularity the workspace is configured with.
 * @returns Buckets newest first.
 */
export const toJournalBucketsDescending = (
  paths: readonly string[],
  granularity: JournalGranularity,
): readonly JournalBucket[] => {
  const buckets = new Map<string, JournalBucket>();
  for (const path of paths) {
    const bucket = parseJournalBucketPath(path, granularity);
    if (bucket !== null) {
      buckets.set(bucket.path, bucket);
    }
  }
  return [...buckets.values()].sort(compareJournalBucketsDescending);
};
