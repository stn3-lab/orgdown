import { describe, expect, it } from 'vitest';
import { parseNoteFile, type Note } from '@orgdown/orgdown-core';
import { notesDueForReview, reviewLateness } from './due-notes';

/** A note, as the workspace reads one from its file. */
const note = (slug: string, review: string | null): Note => ({
  slug,
  title: slug,
  body: '正文',
  status: null,
  audience: null,
  aliases: [],
  review,
  output: null,
  outputBy: null,
});

/*
 * The list a `#+REVIEW:` line asks for (`ADR-0213`). What matters: the author's
 * day decides, lateness is kept rather than dropped, and nothing pretends to
 * know whether a note was read.
 */
describe('the notes whose day has come', () => {
  it('takes the ones due today or earlier, oldest first', () => {
    const due = notesDueForReview(
      [note('future', '2026-11-01'), note('today', '2026-10-01'), note('old', '2026-09-01'), note('none', null)],
      '2026-10-01',
    );

    expect(due.map((one) => one.slug)).toEqual(['old', 'today']);
  });

  it('says nothing about a workspace with no such line', () => {
    expect(notesDueForReview([note('a', null), note('b', null)], '2026-10-01')).toEqual([]);
  });

  it('keeps a late one and says how late', () => {
    // Late is not expired: the author asked to see it, and they still mean it.
    expect(reviewLateness('2026-10-01', '2026-10-01')).toBe('今天');
    expect(reviewLateness('2026-09-30', '2026-10-01')).toBe('昨天');
    expect(reviewLateness('2026-09-21', '2026-10-01')).toBe('10 天前');
  });

  it('reads the line out of the file, through the note', () => {
    const parsed = parseNoteFile('notes/x.org', '#+TITLE: x\n#+REVIEW: 2026-10-01\n\n正文');

    expect(parsed === null ? [] : notesDueForReview([parsed], '2026-10-01').map((one) => one.slug)).toEqual([
      'x',
    ]);
  });
});
