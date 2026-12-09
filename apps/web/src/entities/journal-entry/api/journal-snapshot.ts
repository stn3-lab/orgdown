/**
 * The one snapshot every read is answered from.
 *
 * Search, tasks, tags, the link graph and every index helper read the workspace
 * once and share the result, so a keystroke never re-reads it. The snapshot is a
 * cache, not a store: `ADR-0002` allows it to be dropped and rebuilt from the
 * text at any time, which is exactly what a write does.
 */

import {
  JOURNAL_DIRECTORY,
  NOTE_DIRECTORY,
  documentId,
  lineOfOffset,
  lineTextOf,
  parseNoteFile,
  parsePlanningLine,
  parseReference,
  readDocumentProperties,
  readJournalEntries,
  readTodoKeywords,
  referencesInText,
  extractTagTokens,
  extractTags,
  notePath,
  toJournalBucketsDescending,
  type JournalBucket,
  type JournalGranularity,
  type NoteIdentity,
} from '@orgdown/orgdown-core';
import { buildBacklinkIndex, type BacklinkIndex } from '@orgdown/orgdown-index';
import type { StoragePort } from '@/shared/lib/storage';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { ChangeSignal } from '@/shared/lib/workspace/change-signal';
import type { IndexedDocument, JournalEntryRef } from './journal-types';

/** Everything a read of the workspace can answer from. */
export interface JournalSnapshot {
  readonly revision: number;
  readonly entries: readonly JournalEntryRef[];
  readonly documents: readonly IndexedDocument[];
  readonly links: BacklinkIndex;
  /** The notes, for resolving a name written in a link (`ADR-0153`). */
  readonly noteIdentities: readonly NoteIdentity[];
}

/** Reads the snapshot and the bucket-level answers it is built from. */
export interface SnapshotReader {
  readSnapshot(): Promise<JournalSnapshot>;
  readBuckets(buckets: readonly JournalBucket[]): Promise<readonly JournalEntryRef[]>;
  readBucketText(bucket: JournalBucket): Promise<string>;
  dayOfFile(path: string): Promise<string>;
}

/**
 * Reads a document's tags with the context its first line carries.
 *
 * A journal entry is serialized as a headline, but its editable content begins
 * after the stars. A note's body has no such context, so `:word:` on its first
 * line remains prose.
 *
 * @param document - Indexed document to scan.
 * @returns Tag names in the text's first-seen order, deduplicated.
 */
export const tagsOfDocument = (document: IndexedDocument): readonly string[] =>
  extractTags(document.text, {
    firstLineIsHeadlineFragment: document.kind === 'journal',
  });

/**
 * Reads a document's tags with their written spelling and the same context.
 *
 * @param document - Indexed document to scan.
 * @returns Tag names and the spelling each was written with.
 */
export const tagTokensOfDocument = (document: IndexedDocument) =>
  extractTagTokens(document.text, {
    firstLineIsHeadlineFragment: document.kind === 'journal',
  });

/**
 * Takes the part of an entry a list can show.
 * @param content - Entry content.
 * @returns The first line with text, or a placeholder when there is none.
 */
export const firstLineOf = (content: string): string => {
  const line = content.split('\n').find((candidate) => candidate.trim() !== '');
  return line === undefined ? '(空)' : line.trim();
};

/**
 * Where a document links to a target, for a backlink row (`ADR-0061`).
 *
 * The first place it does: a document that points here four times is still one
 * backlink, and the reader is deciding whether to follow it, not reading all
 * four sentences. When the text no longer contains the reference — the index is
 * rebuilt on write, but a document can be edited between a read and this one —
 * the row keeps its label and says nothing about a line rather than pointing at
 * one that does not exist.
 *
 * @param text - The source document's text.
 * @param target - Namespaced id being pointed at.
 * @param noteIdentities - Every note in the workspace (`ADR-0153`), so a name
 *   link is matched by the same rule the graph uses.
 * @returns The line and its text, or a line-less answer.
 */
export const contextOf = (
  text: string,
  target: string,
  noteIdentities: readonly NoteIdentity[] = [],
): { readonly line: number; readonly context: string } | { readonly line: null; readonly context: '' } => {
  for (const occurrence of referencesInText(text, noteIdentities)) {
    const parsed = parseReference(occurrence.reference);
    if (parsed !== null && documentId(parsed.kind, parsed.id) === target) {
      const line = lineOfOffset(text, occurrence.index);
      return { line, context: lineTextOf(text, line).trim() };
    }
  }
  return { line: null, context: '' };
};

/**
 * The namespaced ids a document points at.
 *
 * The link graph, the query engine and the revisit material all need this, and
 * each needs it to mean the same thing, so it is written once here rather than
 * three times with three chances to differ (`ADR-0002`: one format, one
 * implementation).
 *
 * @param text - The document's own text.
 * @param noteIdentities - Every note in the workspace, so a link written as a
 *   name finds the note whose title is that name (`ADR-0153`).
 * @returns `journal:<id>` / `note:<slug>`, in the order they are written.
 */
export const targetsOf = (
  text: string,
  noteIdentities: readonly NoteIdentity[] = [],
): readonly string[] => [
  ...new Set(
    referencesInText(text, noteIdentities)
      .map((occurrence) => parseReference(occurrence.reference))
      .filter((parsed) => parsed !== null)
      .map((parsed) => documentId(parsed.kind, parsed.id)),
  ),
];

/**
 * Every note's identity, as resolving a written name needs it (`ADR-0153`).
 *
 * Taken from the snapshot rather than from a second read of `notes/`: the title
 * a link is compared against has to be the same title the rest of the snapshot
 * shows, or the graph and the page would disagree about what a note is called.
 *
 * @param documents - The snapshot's documents.
 * @returns The notes, in the order the snapshot lists them.
 */
export const noteIdentitiesOf = (documents: readonly IndexedDocument[]): readonly NoteIdentity[] =>
  documents
    .filter((document) => document.kind === 'note')
    .map((document) => ({
      slug: document.id,
      title: document.label,
      subtitle: document.subtitle ?? null,
      aliases: document.aliases ?? [],
    }));

/** How much of a document travels as its snippet. */
export const SNIPPET_LENGTH = 200;

/**
 * The opening of a document, flattened for a prompt.
 *
 * Newlines become spaces because the prompt formats documents one per paragraph,
 * and whitespace runs are collapsed because a document that begins with a table
 * would otherwise spend its whole snippet on pipes.
 *
 * @param text - The document's body or content.
 * @returns One line, at most {@link SNIPPET_LENGTH} characters.
 */
export const snippetOfText = (text: string): string => {
  const flat = text.replace(/\s+/gu, ' ').trim();
  return flat.length <= SNIPPET_LENGTH ? flat : `${flat.slice(0, SNIPPET_LENGTH)}…`;
};

/**
 * Creates the snapshot reader over a storage port.
 *
 * @param storage - Workspace carrier.
 * @param granularity - Journal granularity from the workspace settings.
 * @param signals - Change counter shared with every other writer.
 * @returns The reader, with its cache closed over.
 */
export const createSnapshotReader = (
  storage: StoragePort,
  granularity: JournalGranularity,
  signals: ChangeSignal,
): SnapshotReader => {
  /**
   * The local day a file was last written, `YYYY-MM-DD`, or `''`.
   *
   * Asked of the carrier rather than remembered: a folder reports the file's
   * own `lastModified`, so an edit made in Emacs counts, and a carrier with no
   * answer is allowed to say so (`ADR-0020`).
   *
   * @param path - Workspace-relative path.
   * @returns The day, or `''` when nobody can say.
   */
  const dayOfFile = async (path: string): Promise<string> => {
    const at = await storage.modifiedAt?.(path);
    return at === undefined || at === null ? '' : toLocalDay(new Date(at));
  };

  const readBucketText = async (bucket: JournalBucket): Promise<string> =>
    (await storage.readText(bucket.path)) ?? '';

  const readBuckets = async (
    buckets: readonly JournalBucket[],
  ): Promise<readonly JournalEntryRef[]> => {
    const groups = await Promise.all(
      buckets.map(async (bucket) => {
        const entries = readJournalEntries(await readBucketText(bucket));
        return entries.map((entry): JournalEntryRef => ({ bucket, entry }));
      }),
    );

    /*
     * Deliberately not sorted by timestamp. New blocks are written newest-first
     * and manual reordering is respected, so re-sorting here would make "move
     * up" appear to do nothing.
     */
    return groups.flat();
  };

  /** The cache the first read fills. */
  let snapshot: JournalSnapshot | null = null;

  /** Builds the snapshot on first use and reuses it until a write. */
  const readSnapshot = async (): Promise<JournalSnapshot> => {
    /*
     * Reuse only while nothing has written. Comparing the revision rather than
     * clearing the cache on write is what lets another writer — a note edit, an
     * undo — invalidate a snapshot it does not own.
     */
    if (snapshot !== null && snapshot.revision === signals.revision) {
      return snapshot;
    }

    const buckets = toJournalBucketsDescending(
      await storage.list(JOURNAL_DIRECTORY),
      granularity,
    );
    const entries = await readBuckets(buckets);

    /*
     * Notes are part of the graph, not a separate island. "Promote to note"
     * writes a reference back to the entry it came from, and that reference only
     * means something if the note is read as a source.
     */
    const notePaths = await storage.list(NOTE_DIRECTORY);
    const notes = await Promise.all(
      notePaths.map(async (path) => {
        const text = (await storage.readText(path)) ?? '';
        const note = parseNoteFile(path, text);
        /*
         * The properties come from the whole file, not the body: `#+TITLE:` and
         * anything else in the preamble are properties of the note too, and a
         * `prop:` query should find them (`F-OE-014` US14.2).
         */
        return note === null
          ? null
          : { note, properties: readDocumentProperties(text), source: text };
      }),
    );

    const documents: readonly IndexedDocument[] = [
      ...entries.map((ref): IndexedDocument => ({
        kind: 'journal',
        id: ref.entry.id,
        path: ref.bucket.path,
        label: firstLineOf(ref.entry.content),
        day: ref.entry.day === '' ? ref.bucket.id : ref.entry.day,
        text: ref.entry.content,
        sourceText: ref.entry.content,
        taskKeywords: readTodoKeywords(ref.entry.content),
        properties: ref.entry.properties,
        planning: ref.entry.planning === null ? null : parsePlanningLine(ref.entry.planning),
      })),
      ...notes.flatMap((parsed): IndexedDocument[] =>
        parsed === null
          ? []
          : [
              {
                kind: 'note',
                id: parsed.note.slug,
                path: notePath(parsed.note.slug),
                label: parsed.note.title,
                day: '',
                /*
                 * The body, not the file: `#+TITLE:` and friends are metadata,
                 * and a search snippet made of metadata explains nothing.
                 */
                text: parsed.note.body,
                sourceText: parsed.source,
                taskKeywords: readTodoKeywords(parsed.source),
                properties: parsed.properties,
                aliases: parsed.note.aliases,
                subtitle: parsed.note.subtitle,
                // A note's planning lines are body lines, already in `text`.
                planning: null,
              },
            ],
      ),
    ];

    /*
     * Read once per snapshot: every document's targets are resolved against the
     * same list of notes, and resolving is what makes `[[读书笔记]]` point at the
     * file whose title that is (`ADR-0153`).
     */
    const noteIdentities = noteIdentitiesOf(documents);
    const links = buildBacklinkIndex(
      documents.map((document) => ({
        id: documentId(document.kind, document.id),
        targets: targetsOf(document.sourceText, noteIdentities),
      })),
    );

    snapshot = { revision: signals.revision, entries, documents, links, noteIdentities };
    return snapshot;
  };

  return { readSnapshot, readBuckets, readBucketText, dayOfFile };
};
