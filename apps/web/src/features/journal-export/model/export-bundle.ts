import type { ExportBundle as ExportedBundle } from '@orgdown/orgdown-export';
import { resolveIncludes, type IncludeReader } from '@orgdown/orgdown-core';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';

/**
 * A note as an exporter renders it.
 *
 * The full body, not a summary: an export is the document the user curated on
 * screen, and a note that appeared in a result list should leave as itself.
 */
export interface ExportedNote {
  /** Slug, used as the note's address. */
  readonly slug: string;
  /** Title from `#+TITLE:`, or the slug. */
  readonly title: string;
  /** Everything after the title line. */
  readonly body: string;
}

/**
 * Everything an export contains.
 *
 * One value rather than two parameters because the two kinds travel together:
 * the waterfall holds entries, a search holds entries *and* notes, and an
 * exporter should not have to be told which case it is in.
 */
export interface ExportBundle {
  /** Journal entries, in the order they appear on screen. */
  readonly entries: readonly JournalEntryRef[];
  /** Notes, rendered after the entries. */
  readonly notes: readonly ExportedNote[];
}

/**
 * Reports whether there is anything to export.
 * @param bundle - What would be written.
 * @returns `true` when the document would be empty.
 */
export const isEmptyBundle = (bundle: ExportBundle): boolean =>
  bundle.entries.length === 0 && bundle.notes.length === 0;

/**
 * The same bundle, in the shape a renderer takes.
 *
 * The application's bundle is app-shaped: an entry reference carries the bucket
 * it lives in, which is how a day-less entry is grouped. The renderers live in
 * `@orgdown/orgdown-export` and know nothing about buckets, so that fallback is
 * resolved here — once, rather than in each renderer.
 *
 * @param bundle - What the page is exporting.
 * @returns Entries and notes as a renderer wants them.
 */
export const toExportedBundle = (bundle: ExportBundle): ExportedBundle => ({
  entries: bundle.entries.map((ref) => ({
    day: ref.entry.day === '' ? ref.bucket.id : ref.entry.day,
    content: ref.entry.content,
  })),
  notes: bundle.notes.map((note) => ({ title: note.title, body: note.body })),
});

/**
 * The same bundle with every `#+INCLUDE:` expanded (`F-OE-006` US5, `ADR-0168`).
 *
 * One step for **every** journal export — Markdown, HTML, the book and the
 * printed PDF all go through this bundle — for the same reason the note's own
 * export resolves: what is on screen is what leaves, and a passage an entry
 * embeds is part of what is on screen. A directive that cannot be expanded stays
 * as written, which is what the reader shows too.
 *
 * @param bundle - What the page is exporting.
 * @param read - Reads a workspace file.
 * @returns The bundle, with the entries and notes resolved.
 */
export const withResolvedIncludes = async (
  bundle: ExportBundle,
  read: IncludeReader,
): Promise<ExportBundle> => {
  const entries = await Promise.all(
    bundle.entries.map(async (ref) => ({
      ...ref,
      entry: { ...ref.entry, content: (await resolveIncludes(ref.entry.content, read)).text },
    })),
  );
  const notes = await Promise.all(
    bundle.notes.map(async (note) => ({ ...note, body: (await resolveIncludes(note.body, read)).text })),
  );
  return { entries, notes };
};
