import { describe, expect, it } from 'vitest';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { exportToHtmlDocument } from './export-to-html';

/**
 * Builds a reference fixture.
 * @param day - Local day, `YYYY-MM-DD`.
 * @param content - Entry content.
 * @param id - Entry identifier.
 * @returns The reference.
 */
const refOf = (day: string, content: string, id: string): JournalEntryRef => {
  const [year, month, date] = day.split('-').map(Number);
  const at = new Date(year, month - 1, date, 9, 0).toISOString();
  return {
    bucket: resolveJournalBucket(new Date(year, month - 1, date), 'weekly'),
    entry: {
      id,
      content,
      createdAt: at,
      updatedAt: at,
      sourceUrl: null,
      capturedFrom: null,
      capturedApp: null,
      capturedWindow: null,
      proposedBy: null,
      calendarUid: null,
      properties: new Map(),
      planning: null,
      day,
      headlineLevel: 1,
    },
  };
};

describe('exportToHtmlDocument', () => {
  it('produces a standalone document with a heading per day', () => {
    const html = exportToHtmlDocument(
      {
        entries: [refOf('2026-09-07', 'first thought', 'a'), refOf('2026-09-08', 'second thought', 'b')],
        notes: [],
      },
      'OrgDown 日记',
    );

    expect(html.startsWith('<!doctype html>')).toBe(true);
    expect(html).toContain('<h1>OrgDown 日记</h1>');
    expect(html).toContain('<h2>2026年9月7日 周一</h2>');
    expect(html).toContain('<h2>2026年9月8日 周二</h2>');
  });

  it('renders entry content as Org rather than as plain text', () => {
    const html = exportToHtmlDocument(
      { entries: [refOf('2026-09-07', 'shopping\n- [ ] oat milk', 'a')], notes: [] },
      'OrgDown 日记',
    );

    // The checkbox is the point: an exporter that only escaped text would lose
    // the structure the user typed.
    expect(html).toContain('<input type="checkbox" disabled="disabled" />');
    expect(html).toContain('<li>');
  });

  it('renders a matched note as a section of its own', () => {
    const html = exportToHtmlDocument(
      {
        entries: [],
        notes: [{ slug: 'reading', title: 'Reading notes', body: '- [x] 读完了《人月神话》' }],
      },
      '搜索：人月神话',
    );

    expect(html).toContain('<h2>Reading notes</h2>');
    expect(html).toContain('<input type="checkbox" disabled="disabled" checked="checked" />');
  });

  it('escapes a title that is trying to be markup', () => {
    const html = exportToHtmlDocument({ entries: [], notes: [] }, '<script>alert(1)</script>');

    expect(html).toContain('<title>&lt;script&gt;alert(1)&lt;/script&gt;</title>');
    expect(html).not.toContain('<script>alert(1)</script>');
  });

  it('escapes a note title too', () => {
    const html = exportToHtmlDocument(
      { entries: [], notes: [{ slug: 'x', title: '<b>x</b>', body: '' }] },
      'Notes',
    );

    expect(html).toContain('<h2>&lt;b&gt;x&lt;/b&gt;</h2>');
  });

  it('handles an empty selection', () => {
    expect(exportToHtmlDocument({ entries: [], notes: [] }, 'Empty')).toContain('<h1>Empty</h1>');
  });
});
