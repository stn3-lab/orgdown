import type { NoteStatus } from '@orgdown/orgdown-core';

/**
 * How far along a document is, as the interface talks about it (`ADR-0027`).
 *
 * The value in the file is one word (`draft`); the bucket adds the one case the
 * file cannot spell — a document that says nothing about its state. That is not
 * a draft: it is the absence of a claim, and the list has to be able to show it.
 */

/** The buckets a note falls into when the list is narrowed by state. */
export type NoteStatusBucket = NoteStatus | 'unstated';

/** Every bucket, in the order a document moves through them. */
export const NOTE_STATUS_BUCKETS: readonly NoteStatusBucket[] = [
  'draft',
  'shaping',
  'published',
  'unstated',
];

/** What each bucket is called in the interface. */
export const NOTE_STATUS_LABELS: Readonly<Record<NoteStatusBucket, string>> = {
  draft: '草稿',
  shaping: '成形中',
  published: '已发布',
  unstated: '未声明',
};

/** Which bucket a note is in. */
export const statusBucketOf = (note: { readonly status: NoteStatus | null }): NoteStatusBucket =>
  note.status ?? 'unstated';

/**
 * How to name a note's state on a chip.
 * @param status - The status the file declares, or `null`.
 * @returns The label to show.
 */
export const statusLabelOf = (status: NoteStatus | null): string =>
  NOTE_STATUS_LABELS[status ?? 'unstated'];

/** Whether a value names a bucket. */
export const isNoteStatusBucket = (value: string): value is NoteStatusBucket =>
  (NOTE_STATUS_BUCKETS as readonly string[]).includes(value);
