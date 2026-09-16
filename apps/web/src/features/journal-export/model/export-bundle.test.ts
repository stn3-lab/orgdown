import { describe, expect, it } from 'vitest';
import {
  appendJournalEntry,
  createJournalEntry,
  readJournalEntries,
  resolveJournalBucket,
} from '@orgdown/orgdown-core';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import { toExportedBundle, withResolvedIncludes, type ExportBundle } from './export-bundle';

/**
 * An entry reference, written the way the application writes one.
 *
 * Built through the journal's own functions rather than as an object literal:
 * an entry is what the file says it is (`ADR-0002`), and a fixture that made one
 * up would be a second definition of the shape to keep in step.
 *
 * @param content - What the entry says.
 * @returns The reference the waterfall would hand over.
 */
const entryOf = (content: string): JournalEntryRef => {
  const at = new Date(2026, 8, 7, 9, 15);
  const bucket = resolveJournalBucket(at, 'weekly');
  const draft = createJournalEntry(content, { id: 'entry-1', now: at.toISOString() });
  if (draft === null) {
    throw new Error('Fixture content must not be empty.');
  }
  const entry = readJournalEntries(appendJournalEntry('', draft, bucket))[0];
  if (entry === undefined) {
    throw new Error('Fixture entry must be readable.');
  }
  return { bucket, entry };
};

/** A reader over a fixed set of files. */
const files = (contents: Readonly<Record<string, string>>) => (path: string) =>
  Promise.resolve(contents[path] ?? null);

describe('a bundle on its way out', () => {
  it('has every include expanded, for every exporter that takes it', () => {
    /*
     * `ADR-0169`: the waterfall's exports (Markdown, HTML, the book, the printed
     * PDF) all hand their bundle through this one step, so "what is on screen is
     * what leaves" is one rule rather than four — and an entry that embeds
     * another note's block is part of what is on screen.
     */
    const bundle: ExportBundle = {
      entries: [entryOf('今天读了一段。\n#+INCLUDE: "notes/间隔重复.org"\n就这样。')],
      notes: [{ slug: 'a', title: 'A', body: '笔记开头。\n#+INCLUDE: "notes/片段.md"' }],
    };

    return withResolvedIncludes(
      bundle,
      files({
        'notes/间隔重复.org': '#+TITLE: 间隔重复\n\n忘记不是失败。',
        'notes/片段.md': '一段话。',
      }),
    ).then((resolved) => {
      expect(resolved.entries[0]?.entry.content).toBe('今天读了一段。\n忘记不是失败。\n就这样。');
      expect(resolved.notes[0]?.body).toBe('笔记开头。\n一段话。');
      // The bundle is otherwise untouched: the exports still get the buckets and
      // the days they group by.
      expect(resolved.entries[0]?.bucket.id).toBe('2026-09-07');
      expect(toExportedBundle(resolved).entries[0]?.content).toContain('忘记不是失败。');
    });
  });

  it('leaves a directive nobody can expand exactly where it was written', () => {
    const bundle: ExportBundle = {
      entries: [entryOf('#+INCLUDE: "notes/gone.org"')],
      notes: [],
    };

    return withResolvedIncludes(bundle, files({})).then((resolved) => {
      expect(resolved.entries[0]?.entry.content).toBe('#+INCLUDE: "notes/gone.org"');
    });
  });

  it('leaves a bundle with nothing to resolve alone', async () => {
    const bundle: ExportBundle = { entries: [entryOf('只有一句话。')], notes: [] };

    const resolved = await withResolvedIncludes(bundle, files({}));

    expect(resolved.entries[0]?.entry.content).toBe('只有一句话。');
  });
});
