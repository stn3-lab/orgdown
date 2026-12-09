/**
 * Journal entries and the writes that edit them.
 *
 * Every write is a read-modify-write of a single bucket, and the underlying
 * operations are line-range edits, so unrelated content is never touched
 * (`ADR-0007` decision 4). Tag writes are the exception that spans files on
 * purpose: one action in the interface is one step in the undo history, however
 * many files it touches (`ADR-0016`).
 */

import {
  JOURNAL_DIRECTORY,
  NOTE_DIRECTORY,
  appendHeadlineTag,
  appendJournalEntry,
  applyStep,
  bucketForEntry,
  createJournalEntry,
  localDayOf,
  moveJournalEntry,
  notePath,
  parseNoteFile,
  removeJournalEntry,
  renameTagsIn,
  replaceNoteBody,
  resolveJournalBucket,
  setJournalEntryPlanning,
  tagNameFrom,
  toJournalBucketsDescending,
  unreadableJournalFiles,
  updateJournalEntry,
  type ReferenceKind,
  type UndoableEdit,
} from '@orgdown/orgdown-core';
import {
  SEARCH_LIMIT,
  type JournalRepository,
} from './journal-types';
import { searchEntries } from './journal-search';
import type { JournalContext } from './journal-context';

/**
 * Adds a tag to the end of a document's first line.
 *
 * The same edit the timeline makes when one suggested tag is accepted
 * (`features/journal-block`'s `acceptTag`), so there is one behaviour rather
 * than two: an entry's first line is what it says, and the tag belongs with it.
 * It is also safe for the lines below — an entry's properties drawer keeps its
 * own line and is untouched.
 *
 * @param content - The entry's content.
 * @param name - Bare tag name.
 * @returns The content, with the tag appended.
 */
const tagFirstLine = (content: string, name: string): string => {
  return appendHeadlineTag(content, name);
};

/**
 * Adds a tag to the end of a document's last non-empty line.
 *
 * A note's first line is usually a heading, and a tag appended to a heading
 * would read as a claim about the structure rather than about the note; the end
 * of the body is where a reader adds a word to the whole of it. Trailing blank
 * lines are left exactly as they were, so the file comes back byte-identical
 * apart from the tag.
 *
 * @param body - The note's body, without its properties.
 * @param name - Bare tag name.
 * @returns The body, with the tag appended.
 */
const tagLastLine = (body: string, name: string): string => {
  const lines = body.split('\n');
  let index = lines.length - 1;
  while (index >= 0 && (lines[index] ?? '').trim() === '') {
    index -= 1;
  }
  if (index < 0) {
    return `#${name}`;
  }
  lines[index] = `${lines[index]} #${name}`;
  return lines.join('\n');
};

/**
 * Builds the entry and tag commands.
 * @param context - The repository's shared state.
 * @returns Bucket reads, entry writes, undo and tag writes.
 */
export const createEntryCommands = (
  context: JournalContext,
): Pick<
  JournalRepository,
  | 'listBuckets'
  | 'unreadableFiles'
  | 'readEntries'
  | 'search'
  | 'capture'
  | 'update'
  | 'updatePlanning'
  | 'remove'
  | 'move'
  | 'undo'
  | 'redo'
  | 'addTagTo'
  | 'addTagsTo'
  | 'renameTag'
> => {
  /**
   * Adds a set of tags to a set of documents, as one action.
   *
   * Shared by the two entry points that mean the same thing: marking what a
   * suggestion offered (`addTagTo`) and carrying out a rule the user wrote
   * (`addTagsTo`). The order of the tags is the order they appear in the line —
   * the caller's, which for a rule is the order the user typed them.
   *
   * @param targets - Documents to mark, by family and id.
   * @param tags - Bare tag names, without the `#`; duplicates and blanks fall away.
   * @returns Paths that changed.
   */
  const addTags = async (
    targets: readonly { readonly kind: ReferenceKind; readonly id: string }[],
    tags: readonly string[],
  ): Promise<readonly string[]> => {
    const names = [...new Set(tags.map((tag) => tagNameFrom(tag)))].filter((name) => name !== '');
    if (names.length === 0 || targets.length === 0) {
      return [];
    }

    const { entries } = await context.readSnapshot();
    const edits: UndoableEdit[] = [];

    /*
     * A bucket holds several entries, so the ids are grouped by file: each file
     * is read once and rewritten once, which is also the only way the parts
     * nobody asked about come back byte-identical.
     */
    const byBucket = new Map<string, readonly string[]>();
    for (const target of targets) {
      if (target.kind !== 'journal') {
        continue;
      }
      const ref = entries.find((candidate) => candidate.entry.id === target.id);
      if (ref === undefined) {
        continue;
      }
      byBucket.set(ref.bucket.path, [...(byBucket.get(ref.bucket.path) ?? []), target.id]);
    }

    for (const [path, ids] of byBucket) {
      const before = (await context.storage.readText(path)) ?? '';
      let after = before;
      for (const id of ids) {
        const ref = entries.find((candidate) => candidate.entry.id === id);
        if (ref === undefined) {
          continue;
        }
        /*
         * Each tag in turn, on what the last one wrote: an entry's line is
         * rewritten once, so two tags are two words on one line rather than two
         * descriptions of the same entry.
         */
        const content = names.reduce((text, name) => tagFirstLine(text, name), ref.entry.content);
        after = updateJournalEntry(after, id, content, context.now());
      }
      if (after !== before) {
        edits.push({ path, before, after });
      }
    }

    for (const target of targets) {
      if (target.kind !== 'note') {
        continue;
      }
      const path = notePath(target.id);
      const before = await context.storage.readText(path);
      if (before === null) {
        continue;
      }
      const parsed = parseNoteFile(path, before);
      if (parsed === null) {
        continue;
      }
      const body = names.reduce((text, name) => tagLastLine(text, name), parsed.body);
      const next = replaceNoteBody(before, path, body);
      if (next !== null && next !== before) {
        edits.push({ path, before, after: next });
      }
    }

    if (edits.length === 0) {
      return [];
    }

    for (const edit of edits) {
      await context.storage.writeText(edit.path, edit.after ?? '');
    }
    // One action, one step: see ADR-0016.
    context.history.recordAll(edits);
    context.signals.touched();
    return edits.map((edit) => edit.path);
  };

  return {
    listBuckets: async () =>
      toJournalBucketsDescending(
        await context.storage.list(JOURNAL_DIRECTORY),
        context.granularity,
      ),

    unreadableFiles: async () =>
      unreadableJournalFiles(await context.storage.list(JOURNAL_DIRECTORY)),

    readEntries: context.readBuckets,

    search: (query, limit = SEARCH_LIMIT) => searchEntries(context, query, limit),

    capture: async (content, captureContext = {}, options = {}) => {
      /*
       * Every field is passed on unconditionally: the file writer is what
       * decides a missing fact is an absent property rather than an empty one
       * (`ADR-0012` §1), so this layer has no normalisation of its own to keep
       * in step with the bridge and the shell.
       *
       * `options` exists for the calendar, which writes an appointment into the
       * day it is *about* rather than into today: an event on the 22nd belongs in
       * the 22nd's bucket, whatever day the user is typing on.
       */
      const draft = createJournalEntry(content, {
        now: options.at ?? context.now(),
        sourceUrl: captureContext.sourceUrl ?? null,
        capturedFrom: captureContext.capturedFrom ?? null,
        capturedApp: captureContext.capturedApp ?? null,
        capturedWindow: captureContext.capturedWindow ?? null,
        proposedBy: captureContext.proposedBy ?? null,
        calendarUid: captureContext.calendarUid ?? null,
      });
      if (draft === null) {
        return null;
      }
      const bucket =
        options.day === undefined
          ? bucketForEntry(draft, context.granularity)
          : resolveJournalBucket(new Date(`${options.day}T00:00:00`), context.granularity);
      const text = await context.readBucketText(bucket);
      await context.writeWithHistory(bucket.path, appendJournalEntry(text, draft, bucket));
      /*
       * The day the entry belongs to, by the rule the writer used to choose the
       * bucket (`localDayOf`) — not `options.day` or "today", either of which
       * would be a different answer for an appointment written into another day.
       */
      return { id: draft.id, bucket: bucket.path, day: localDayOf(draft.createdAt) };
    },

    update: async (ref, content) => {
      const text = await context.readBucketText(ref.bucket);
      await context.writeWithHistory(
        ref.bucket.path,
        updateJournalEntry(text, ref.entry.id, content, context.now()),
      );
    },

    updatePlanning: async (ref, planning) => {
      const text = await context.readBucketText(ref.bucket);
      await context.writeWithHistory(
        ref.bucket.path,
        setJournalEntryPlanning(text, ref.entry.id, planning, context.now()),
      );
    },

    remove: async (ref) => {
      const text = await context.readBucketText(ref.bucket);
      await context.writeWithHistory(ref.bucket.path, removeJournalEntry(text, ref.entry.id));
    },

    move: async (ref, direction) => {
      const text = await context.readBucketText(ref.bucket);
      await context.writeWithHistory(
        ref.bucket.path,
        moveJournalEntry(text, ref.entry.id, direction),
      );
    },

    undo: async () => {
      const step = context.history.undo();
      if (step === null) {
        return false;
      }
      await applyStep(context.storage, step, 'before');
      // An undo is a write: the snapshot it contradicts has to go.
      context.signals.touched();
      return true;
    },

    redo: async () => {
      const step = context.history.redo();
      if (step === null) {
        return false;
      }
      await applyStep(context.storage, step, 'after');
      context.signals.touched();
      return true;
    },

    addTagTo: (targets, tag) => addTags(targets, [tag]),

    addTagsTo: (targets, tags) => addTags(targets, tags),

    renameTag: async (from, to) => {
      const { entries } = await context.readSnapshot();
      const paths = [
        // A bucket holds several entries, so it is listed once (the snapshot
        // already knows which files exist).
        ...new Set(entries.map((ref) => ref.bucket.path)),
        ...(await context.storage.list(NOTE_DIRECTORY)),
      ];
      const edits: UndoableEdit[] = [];

      /*
       * Every file is read and rewritten on its own rather than per document:
       * a bucket holds several entries, and rewriting it once is both cheaper
       * and the only way the file comes back byte-identical outside the tags.
       */
      for (const path of paths) {
        const text = await context.storage.readText(path);
        if (text === null) {
          continue;
        }
        const next = renameTagsIn(text, from, to);
        if (next !== text) {
          edits.push({ path, before: text, after: next });
        }
      }

      if (edits.length === 0) {
        return [];
      }

      for (const edit of edits) {
        await context.storage.writeText(edit.path, edit.after ?? '');
      }
      // One action, one step: see ADR-0016.
      context.history.recordAll(edits);
      context.signals.touched();
      return edits.map((edit) => edit.path);
    },
  };
};
