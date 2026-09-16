import { describe, expect, it } from 'vitest';
import { appendJournalEntry, createJournalEntry, documentId, resolveJournalBucket } from '@orgdown/orgdown-core';
import type { JournalEntryRef, WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { buildReview, groupByDay } from './review';

/** An entry, as the repository would hand it over. */
const entry = (id: string, day: string, content: string): JournalEntryRef => {
  const [year, month, date] = day.split('-').map(Number);
  const bucket = resolveJournalBucket(new Date(year as number, (month as number) - 1, date as number), 'weekly');
  const draft = createJournalEntry(content, {
    id,
    now: new Date(year as number, (month as number) - 1, date as number, 9, 15).toISOString(),
  });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  return { bucket, entry: { ...draft, properties: new Map(), day, planning: null } };
};

/** A task living in an entry. */
const taskIn = (id: string): WorkspaceTask => ({
  kind: 'journal',
  id,
  label: 'label',
  day: '2026-09-14',
  steps: [],
  task: {
    text: 'something to do',
    done: false,
    partial: false,
    state: 'open',
    keyword: null,
    lineIndex: 1,
    kind: 'checkbox',
    priority: null,
    scheduled: null,
    deadline: null,
        closed: null,
    parked: false,
    parentLineIndex: null,
  },
});

describe('buildReview', () => {
  it('counts a record as used when something points at it, or when it carries work', () => {
    const entries = [
      entry('linked', '2026-09-14', '读完了那一章'),
      entry('worked', '2026-09-14', '买燕麦奶\n- [ ] 去超市'),
      entry('bare', '2026-09-14', '通勤路上想到的'),
    ];
    const backlinks = new Map([[documentId('journal', 'linked'), 2]]);

    const review = buildReview(entries, [taskIn('worked')], backlinks, {
      weekStart: '2026-09-14',
    });

    // The two that have a backlink or a task are not on the list; the one that
    // is only a record is.
    expect(review.unused.map((row) => row.id)).toEqual(['bare']);
    expect(review.total).toBe(3);
    expect(review.thisWeek).toBe(3);
    expect(review.thisWeekUnused).toBe(1);
  });

  it('counts nothing at all as nothing at all', () => {
    /*
     * `ADR-0181`: the page needs to tell "nothing here yet" from "everything here
     * has a home", and `total` is what makes that answerable.
     */
    const review = buildReview([], [], new Map(), { weekStart: '2026-09-14' });

    expect(review).toEqual({ total: 0, thisWeek: 0, thisWeekUnused: 0, unused: [] });
  });

  it('counts the week from its first day, and everything else as older', () => {
    const entries = [
      entry('this-week', '2026-09-14', '今天的想法'),
      entry('last-week', '2026-09-07', '上周的想法'),
    ];

    const review = buildReview(entries, [], new Map(), { weekStart: '2026-09-14' });

    expect(review.thisWeek).toBe(1);
    expect(review.unused.map((row) => row.id)).toEqual(['this-week', 'last-week']);
  });

  it('describes the record the way a reader would read it', () => {
    const review = buildReview(
      [entry('a', '2026-09-14', '标题\n正文第一行\n正文第二行')],
      [],
      new Map(),
      { weekStart: '2026-09-14' },
    );
    const [row] = review.unused;

    expect(row?.headline).toBe('标题');
    expect(row?.snippet).toBe('正文第一行 正文第二行');
    expect(row?.time).toBe('09:15');
    expect(row?.backlinks).toBe(0);
    expect(row?.hasTask).toBe(false);
  });

  it('keeps the newest day first, the way the timeline reads', () => {
    const groups = groupByDay([
      { id: 'b', day: '2026-09-14', time: '10:00', headline: 'later', snippet: '', backlinks: 0, hasTask: false },
      { id: 'a', day: '2026-09-14', time: '09:00', headline: 'earlier', snippet: '', backlinks: 0, hasTask: false },
      { id: 'c', day: '2026-09-07', time: '09:00', headline: 'last week', snippet: '', backlinks: 0, hasTask: false },
    ]);

    expect(groups.map((group) => [group.day, group.entries.length])).toEqual([
      ['2026-09-14', 2],
      ['2026-09-07', 1],
    ]);
    expect(groups[0]?.entries.map((row) => row.id)).toEqual(['b', 'a']);
  });
});

describe('the fixture builder', () => {
  it('round-trips through the journal writer, so the fixtures are real files', () => {
    const ref = entry('a', '2026-09-14', '标题');
    const written = appendJournalEntry('', ref.entry, ref.bucket);

    expect(written).toContain('标题');
    expect(written).toContain(':ID: a');
  });
});
