import { describe, expect, it } from 'vitest';
import { resolveJournalBucket } from '@orgdown/orgdown-core';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { exportToMarkdown } from './export-to-markdown';
import type { ExportBundle } from './export-bundle';

/*
 * The renderer's own tests live with the renderer, in
 * `packages/orgdown-export/src/markdown.test.ts`. What is left here is the part
 * this module actually does: turning the application's bundle — whose entries
 * carry the bucket they live in — into the days and texts a renderer takes.
 */

/** Builds an entry reference, with or without a day of its own. */
const refOf = (day: string, content: string): JournalEntryRef => {
  const at = new Date(2026, 8, 7, 9, 0);
  return {
    bucket: resolveJournalBucket(at, 'weekly'),
    entry: {
      id: 'entry-1',
      content,
      createdAt: at.toISOString(),
      updatedAt: at.toISOString(),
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

const bundleOf = (refs: readonly JournalEntryRef[]): ExportBundle => ({ entries: refs, notes: [] });

describe('exportToMarkdown, as the application calls it', () => {
  it('groups an entry that has no day of its own by its bucket', () => {
    const markdown = exportToMarkdown(bundleOf([refOf('', '一条没有日期的记录')]), '日记');

    // The bucket is what the waterfall would have shown it under, so the export
    // has to group it the same way.
    expect(markdown).toContain('## 2026年9月7日 周一');
    expect(markdown).toContain('- 一条没有日期的记录');
  });

  it('passes the entry text through to the renderer untouched', () => {
    const markdown = exportToMarkdown(bundleOf([refOf('2026-09-07', '* 标题\n- [ ] 一件事')]), '日记');

    expect(markdown).toContain('- # 标题');
    expect(markdown).toContain('  - [ ] 一件事');
  });
});
