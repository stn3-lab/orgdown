import { describe, expect, it } from 'vitest';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import {
  composeJournalVirtualDocument,
  journalEntriesInTimelineOrder,
  mapJournalVirtualChange,
} from './journal-virtual-document';

const refOf = (
  id: string,
  content: string,
  createdAt: string,
  day: string,
  bucketId = day,
  headlineLevel = 2,
): JournalEntryRef =>
  ({
    bucket: {
      id: bucketId,
      path: `journal/${bucketId.slice(0, 4)}/${bucketId}.org`,
    },
    entry: {
      id,
      content,
      headlineLevel,
      createdAt,
      updatedAt: createdAt,
      day,
      properties: new Map(),
    },
  }) as unknown as JournalEntryRef;

describe('journalVirtualDocument ordering', () => {
  it('orders records in one bucket by capture time instead of file order', () => {
    const later = refOf(
      'later',
      'July 30',
      '2026-07-30T14:30:00.000+08:00',
      '2026-07-30',
      '2026-07-27',
    );
    const earlier = refOf(
      'earlier',
      'July 27',
      '2026-07-27T06:00:00.000+08:00',
      '2026-07-27',
      '2026-07-27',
    );

    expect(
      journalEntriesInTimelineOrder([later, earlier]).map(
        (ref) => ref.entry.id,
      ),
    ).toEqual(['earlier', 'later']);
  });

  it('merges buckets into one strict capture-time timeline', () => {
    const entries = [
      refOf(
        'third',
        'Third',
        '2026-07-27T12:00:00.000+08:00',
        '2026-07-27',
        '2026-07-27',
      ),
      refOf(
        'first',
        'First',
        '2026-07-26T08:00:00.000+08:00',
        '2026-07-26',
        '2026-07-26',
      ),
      refOf(
        'second',
        'Second',
        '2026-07-27T09:00:00.000+08:00',
        '2026-07-27',
        '2026-07-26',
      ),
    ];

    expect(
      journalEntriesInTimelineOrder(entries).map((ref) => ref.entry.id),
    ).toEqual(['first', 'second', 'third']);
  });

  it('keeps carrier order for equal capture times', () => {
    const createdAt = '2026-07-27T09:00:00.000+08:00';
    const entries = [
      refOf('b', 'B', createdAt, '2026-07-27'),
      refOf('a', 'A', createdAt, '2026-07-27'),
    ];

    expect(
      journalEntriesInTimelineOrder(entries).map((ref) => ref.entry.id),
    ).toEqual(['b', 'a']);
  });

  it('splices source text without injecting display headings', () => {
    const document = composeJournalVirtualDocument(
      [
        refOf(
          'daily',
          'Daily entry',
          '2026-07-27T06:00:00.000+08:00',
          '2026-07-27',
          '2026-07-27',
          1,
        ),
        refOf(
          'weekly',
          'Weekly entry',
          '2026-07-27T07:00:00.000+08:00',
          '2026-07-27',
          '2026-07-27',
          3,
        ),
      ],
      'file',
    );

    expect(document.text).toBe('Daily entry\n\nWeekly entry');
    expect(
      document.segments.map(
        (segment) => segment.from,
      ),
    ).toEqual([0, 13]);
  });

  it('preserves stars that are part of the source text', () => {
    const document = composeJournalVirtualDocument([
      refOf(
        'source-heading',
        '* 11:12 MDP Info\n\nBody',
        '2026-07-27T03:12:00.000Z',
        '2026-07-27',
      ),
    ]);

    expect(document.text).toBe('* 11:12 MDP Info\n\nBody');
    expect(document.segments[0]?.to).toBe(document.text.length);
  });

  it('builds day ranges from the ordered segments', () => {
    const document = composeJournalVirtualDocument([
      refOf(
        'later',
        'Later',
        '2026-07-30T14:30:00.000+08:00',
        '2026-07-30',
        '2026-07-27',
      ),
      refOf(
        'earlier',
        'Earlier',
        '2026-07-27T06:00:00.000+08:00',
        '2026-07-27',
        '2026-07-27',
      ),
    ]);

    expect(document.days.map((day) => day.day)).toEqual([
      '2026-07-27',
      '2026-07-30',
    ]);
    expect(document.days.map((day) => day.segments.length)).toEqual([1, 1]);
    expect(document.days[0]?.from).toBe(document.segments[0]?.from);
    expect(document.days[1]?.to).toBe(document.segments[1]?.to);
  });

  it('maps an edit back to only the entry whose range changed', () => {
    const first = refOf(
      'first',
      'First',
      '2026-07-27T06:00:00.000+08:00',
      '2026-07-27',
    );
    const second = refOf(
      'second',
      'Second',
      '2026-07-27T07:00:00.000+08:00',
      '2026-07-27',
    );
    const document = composeJournalVirtualDocument([first, second]);
    const from = document.segments[1]?.from ?? 0;
    const value = `${document.text.slice(0, from)}Revised${document.text.slice(
      from + 'Second'.length,
    )}`;

    const mapped = mapJournalVirtualChange(
      document,
      (start, end) => value.slice(start, end),
      [
        {
          fromA: from,
          toA: from + 'Second'.length,
          fromB: from,
          toB: from + 'Revised'.length,
        },
      ],
    );

    expect(mapped.changed).toEqual([
      { ref: second, content: 'Revised' },
    ]);
    expect(mapped.segments[0]).toEqual(document.segments[0]);
  });
});
