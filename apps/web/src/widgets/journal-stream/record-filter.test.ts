import { describe, expect, it } from 'vitest';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { countRecordFilters, matchesRecordFilter } from './record-filter';

/** A record with only the fields the filter reads. */
const ref = (content: string, source: { url?: string; from?: string } = {}): JournalEntryRef =>
  ({
    bucket: { id: '2026-10-29', path: 'journal/2026-W44.org', label: '' },
    entry: {
      id: content,
      content,
      day: '2026-10-29',
      sourceUrl: source.url ?? null,
      capturedFrom: source.from ?? null,
    },
  }) as unknown as JournalEntryRef;

describe('record filter', () => {
  it('reads a to-do from the checkbox, which is the mark the row draws', () => {
    expect(matchesRecordFilter(ref('- [ ] 写周报'), 'next')).toBe(true);
    expect(matchesRecordFilter(ref('- [X] 写周报'), 'next')).toBe(true);
    expect(matchesRecordFilter(ref('  1. 不是复选框'), 'next')).toBe(false);
    expect(matchesRecordFilter(ref('普通记录'), 'next')).toBe(false);
  });

  it('reads a source from the two fields a capture remembers', () => {
    expect(matchesRecordFilter(ref('读到的一句', { url: 'https://example.com' }), 'source')).toBe(
      true,
    );
    expect(matchesRecordFilter(ref('读到这里', { from: 'orgdown://note/x' }), 'source')).toBe(true);
    expect(matchesRecordFilter(ref('自己写的'), 'source')).toBe(false);
  });

  it('keeps everything under 全部', () => {
    expect(matchesRecordFilter(ref('- [ ] 写周报'), 'all')).toBe(true);
    expect(matchesRecordFilter(ref('普通记录'), 'all')).toBe(true);
  });

  it('counts each kind, including the records that are both', () => {
    const counts = countRecordFilters([
      ref('- [ ] 写周报'),
      ref('读到的一句', { url: 'https://example.com' }),
      ref('- [ ] 读这一页', { from: 'orgdown://note/y' }),
      ref('普通记录'),
    ]);

    // A checkbox line that was also captured has both marks; the tags are
    // independent readings of the same record, not a taxonomy with one answer.
    expect(counts).toEqual({ all: 4, next: 2, source: 2 });
  });
});
