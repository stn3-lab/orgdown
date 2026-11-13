import { describe, expect, it } from 'vitest';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import {
  appendJournalVirtualDocument,
  composeJournalVirtualDocument,
  journalVirtualContents,
  mapJournalVirtualChange,
  prependJournalVirtualDocument,
} from './journal-virtual-document';

const refOf = (
  id: string,
  content: string,
  headlineLevel = 2,
): JournalEntryRef =>
  ({
    bucket: {
      id: '2026-11-12',
      path: 'journal/2026/2026-11-12.org',
    },
    entry: {
      id,
      content,
      headlineLevel,
      createdAt: '2026-11-12T01:00:00.000Z',
      updatedAt: '2026-11-12T01:00:00.000Z',
      day: '2026-11-12',
      properties: new Map(),
    },
  }) as unknown as JournalEntryRef;

describe('journalVirtualDocument operations', () => {
  const first = refOf('first', '09:00 First record');
  const second = refOf('second', '09:05 Second record\n\nA second paragraph');

  it('composes entries at one visual heading level with stable ranges', () => {
    const document = composeJournalVirtualDocument([first, second]);

    expect(document.text).toBe(
      [
        '* 09:00 First record',
        '',
        '* 09:05 Second record',
        '',
        'A second paragraph',
      ].join('\n'),
    );
    expect(document.segments).toHaveLength(2);
    expect(document.text.slice(
      document.segments[0]?.from ?? 0,
      document.segments[0]?.to ?? 0,
    )).toBe('* 09:00 First record');
    expect(document.text.slice(
      document.segments[1]?.from ?? 0,
      document.segments[1]?.to ?? 0,
    )).toBe('* 09:05 Second record\n\nA second paragraph');
  });

  it('maps an edit to only the entry that contains it', () => {
    const document = composeJournalVirtualDocument([first, second]);
    const start = document.text.indexOf('First record');
    const change = {
      fromA: start,
      toA: start + 'First record'.length,
      fromB: start,
      toB: start + 'First thought'.length,
    };
    const value = `${document.text.slice(0, start)}First thought${document.text.slice(
      change.toA,
    )}`;

    const result = mapJournalVirtualChange(
      document,
      (from, to) => value.slice(from, to),
      [change],
    );

    expect(result.changed).toEqual([
      { ref: first, content: '09:00 First thought' },
    ]);
    expect(
      value.slice(
        result.segments[1]?.from ?? 0,
        result.segments[1]?.to ?? 0,
      ),
    ).toBe('* 09:05 Second record\n\nA second paragraph');
  });

  it('maps a transaction spanning two entries to both buckets', () => {
    const document = composeJournalVirtualDocument([first, second]);
    const firstFrom = document.text.indexOf('First record');
    const secondFrom = document.text.indexOf('Second record');
    const firstReplacement = 'First revised';
    const secondReplacement = 'Second revised';
    const firstDelta = firstReplacement.length - 'First record'.length;
    const value =
      `${document.text.slice(0, firstFrom)}First revised` +
      `${document.text.slice(
        firstFrom + 'First record'.length,
        secondFrom,
      )}Second revised` +
      document.text.slice(secondFrom + 'Second record'.length);

    const result = mapJournalVirtualChange(
      document,
      (from, to) => value.slice(from, to),
      [
        {
          fromA: firstFrom,
          toA: firstFrom + 'First record'.length,
          fromB: firstFrom,
          toB: firstFrom + 'First revised'.length,
        },
        {
          fromA: secondFrom,
          toA: secondFrom + 'Second record'.length,
          fromB: secondFrom + firstDelta,
          toB: secondFrom + firstDelta + secondReplacement.length,
        },
      ],
    );

    expect(result.changed.map((item) => item.ref.entry.id)).toEqual([
      'first',
      'second',
    ]);
    expect(result.changed[0]?.content).toBe('09:00 First revised');
    expect(result.changed[1]?.content).toBe(
      '09:05 Second revised\n\nA second paragraph',
    );
  });

  it('prepends older history without changing existing entry values', () => {
    const current = composeJournalVirtualDocument([first, second]);
    const older = refOf('older', '08:00 Older record');
    const next = prependJournalVirtualDocument(current, current.text, [older]);
    const contents = journalVirtualContents(
      next,
      (from, to) => next.text.slice(from, to),
    );

    expect(next.segments.map((segment) => segment.ref.entry.id)).toEqual([
      'older',
      'first',
      'second',
    ]);
    expect(contents.map((item) => item.content)).toEqual([
      '08:00 Older record',
      '09:00 First record',
      '09:05 Second record\n\nA second paragraph',
    ]);
  });

  it('appends newer history without changing existing entry values', () => {
    const current = composeJournalVirtualDocument([first, second]);
    const newer = refOf('newer', '10:00 Newer record');
    const next = appendJournalVirtualDocument(current, current.text, [newer]);
    const contents = journalVirtualContents(
      next,
      (from, to) => next.text.slice(from, to),
    );

    expect(next.segments.map((segment) => segment.ref.entry.id)).toEqual([
      'first',
      'second',
      'newer',
    ]);
    expect(contents.map((item) => item.content)).toEqual([
      '09:00 First record',
      '09:05 Second record\n\nA second paragraph',
      '10:00 Newer record',
    ]);
  });
});
