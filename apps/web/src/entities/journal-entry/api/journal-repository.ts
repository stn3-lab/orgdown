import {
  JOURNAL_DIRECTORY,
  NOTE_DIRECTORY,
  appendHeadlineTag,
  appendJournalEntry,
  applyStep,
  bucketForEntry,
  createUndoStack,
  createJournalEntry,
  documentId,
  discardClock,
  lineOfOffset,
  lineTextOf,
  referencesInText,
  extractTagTokens,
  extractTags,
  extractTasks,
  findHeadingByAnchor,
  localDayOf,
  moveJournalEntry,
  notePath,
  parseNoteFile,
  parseOrgDocument,
  parseDocumentId,
  parseReference,
  parsePlanningLine,
  readDocumentProperties,
  readClockIntervals,
  readTodoKeywords,
  readJournalEntries,
  readStamps,
  removeJournalEntry,
  renameTagsIn,
  resolveJournalBucket,
  replaceNoteBody,
  tagNameFrom,
  runningClockOf,
  subtreeClockMinutes,
  setJournalEntryPlanning,
  taskClockRange,
  toJournalBucketsDescending,
  unreadableJournalFiles,
  updateJournalEntry,
  writeClockInterval,
  type OrgClockInterval,
  type NoteIdentity,
  type TaskPlanningLine,
  type TodoKeywordSet,
  type JournalBucket,
  type JournalEntry,
  type JournalGranularity,
  type ReferenceKind,
  type UndoStack,
  type UndoableEdit,
} from '@orgdown/orgdown-core';
import {
  agentView,
  buildBacklinkIndex,
  buildTagIndex,
  buildTaskList,
  findFolded,
  findNeighbourhood,
  findRelated,
  foldForMatch,
  parseQuery,
  queryDocuments,
  searchDocuments,
  type BacklinkIndex,
  type DocumentMatch,
  type QueryDocument,
  type RelatedEntry,
  type TagSummary,
  type TaskListEntry,
} from '@orgdown/orgdown-index';
import type { OrgTask } from '@orgdown/orgdown-core';
import type { StoragePort } from '@/shared/lib/storage';
import { createChangeSignal, type ChangeSignal } from '@/shared/lib/workspace/change-signal';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { searchTermsOf } from '@/shared/lib/text/search-terms';
import { timeByTag, type DocumentTime, type TaggedTime } from '../model/time-by-tag';
import {
  findMentions,
  linkMentionIn,
  type Mention,
} from '@/entities/journal-entry/model/mentions';

/** An entry together with the bucket file that holds it. */
export interface JournalEntryRef {
  readonly bucket: JournalBucket;
  readonly entry: JournalEntry;
}

/**
 * A task together with where it lives.
 *
 * A checkbox is a task wherever it was written, so this is either an entry or a
 * note. The view groups one by day and the other by note, and this shape keeps
 * both in a single list without pretending a note has a day.
 */
export interface WorkspaceTask {
  /** Whether the task lives in the journal or in a note. */
  readonly kind: ReferenceKind;
  /** Entry identifier, or note slug. */
  readonly id: string;
  /** First line of the entry, or the note's title: what the task is filed under. */
  readonly label: string;
  /**
   * Local day for a journal entry, `YYYY-MM-DD`; `''` for a note.
   *
   * Carried rather than re-derived: the index already resolved the
   * bucket-id fallback for entries without a day, and a second implementation
   * in a view would eventually disagree with it.
   */
  readonly day: string;
  readonly task: OrgTask;
  /**
   * Steps of this task (`F-TPM-001`, modelled on Microsoft To Do).
   *
   * Each is a checkbox indented under the task's own, so it is part of that
   * task rather than a task of its own.
   */
  readonly steps: readonly OrgTask[];
}

/** Tasks gathered from the whole workspace. */
export interface WorkspaceTaskList {
  readonly open: readonly WorkspaceTask[];
  readonly done: readonly WorkspaceTask[];
  readonly total: number;
}

/**
 * The task a clock is running on (`F-TPM-007` AC1.5).
 *
 * The answer is read out of the files: a clock that is running is a `CLOCK:`
 * line with no end, so there is no second place to ask and nothing to keep in
 * step (`ADR-0028`).
 */
export interface WorkspaceClock {
  /** Which family the task is written in. */
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** Label of the document the task is written in. */
  readonly label: string;
  /** Local day of a journal entry, `''` for a note. */
  readonly day: string;
  /** The task it belongs to. */
  readonly task: OrgTask;
  /** The interval that has not ended. */
  readonly clock: OrgClockInterval;
}

/**
 * Key for one task's recorded time.
 *
 * Totals are read per document, while a list holds tasks from all of them, so
 * the two sides of the view need one way to name a task. The kind is part of the
 * key because an entry id and a note slug can be the same string.
 *
 * @param kind - Which family the task is written in.
 * @param id - Entry identifier or note slug.
 * @param lineIndex - Zero-based line of the task within its document.
 * @returns The key.
 */
export const taskClockKey = (
  kind: ReferenceKind,
  id: string,
  lineIndex: number,
): string => `${kind}:${id}#${lineIndex}`;

/**
 * One task, named the way a clock edit needs it.
 *
 * A clock line belongs to a task in a document, and the document's own
 * coordinates are what the writers take: the entry's content for a journal
 * entry, the note's body for a note (`ADR-0028`).
 */
export interface ClockRef {
  readonly kind: ReferenceKind;
  readonly id: string;
  /** Zero-based line of the task's heading within that document. */
  readonly taskLine: number;
}

/**
 * One interval somebody recorded, with what it was recorded against
 * (`F-OI-006`, `ADR-0028`).
 *
 * The second half of a calendar: the tasks say what was planned, these say what
 * happened. Read from the `CLOCK:` lines themselves, so an interval Emacs
 * recorded is on the same footing as one recorded here.
 */
export interface WorkspaceClockRecord {
  /** Which family the document belongs to. */
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** Label of the document, for a record that belongs to no task. */
  readonly label: string;
  /** The task it was recorded against, or the document's label. */
  readonly text: string;
  /** When it started. */
  readonly startedAt: Date;
  /** When it stopped, or `null` while it runs. */
  readonly endedAt: Date | null;
  /** Minutes it covers, measured up to `now` while it runs. */
  readonly minutes: number;
  /** Whether it has no end yet. */
  readonly running: boolean;
}

/**
 * One timestamp that names an hour, with what it was written under
 * (`F-OI-006`).
 *
 * `<2026-09-14 Mon 09:30-10:30>` is how Org writes an appointment, and it is the
 * calendar's fourth source beside `SCHEDULED:`, `DEADLINE:` and the clock lines.
 * The heading above it names it, because a timestamp on its own says when but
 * not what.
 */
export interface WorkspaceStampRecord {
  /** Which family the document belongs to. */
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** Label of the document. */
  readonly label: string;
  /** The heading it was written under, or its own line when there is none. */
  readonly title: string;
  /** Local day it names, `YYYY-MM-DD`. */
  readonly day: string;
  /** Minutes after midnight it starts. */
  readonly startMinutes: number;
  /** Minutes after midnight it ends, when the stamp names a range. */
  readonly endMinutes: number | null;
  /** Zero-based line the stamp was written on. */
  readonly lineIndex: number;
  /**
   * The calendar identity the document keeps, when it has one (`ADR-0148`).
   *
   * Carried on the stamp record because the calendar is where it matters: a
   * subscribed event that has been kept as a record is one this workspace can
   * hand back to a subscriber under the same `UID`, and the day list says so
   * rather than offering to keep it twice.
   */
  readonly calendarUid: string | null;
  /**
   * Zero-based column the stamp starts at.
   *
   * The calendar moves an event by rewriting this stamp, and a line can hold
   * more than one — `from <a> until <b>` — so the position is what tells them
   * apart.
   */
  readonly column: number;
}

/** One document, as an index an agent can be shown (`F-IA-003`). */
export interface DocumentIndexEntry {
  /** Which family it belongs to. */
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** First line of an entry, or a note's title. */
  readonly title: string;
  /** Its opening, cut so an index of a workspace still fits in a prompt. */
  readonly snippet: string;
}

/** A document that references another one (`F-OE-009`). */
export interface BacklinkSource {
  /** Family the source belongs to. */
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** First line of the entry, or the note's title: something to recognise. */
  readonly label: string;
  /** Local day of a journal entry; `''` for a note. */
  readonly day: string;
  /**
   * Zero-based line in the source that links here, or `null`.
   *
   * A backlink says "this document points at you"; the line says *where*, which
   * is what a reader needs to judge whether it is worth following
   * (`ADR-0061`). `null` when the source no longer contains the link — a
   * document can have been edited since the index was built, and inventing a
   * line for it would be inventing text.
   */
  readonly line: number | null;
  /** The sentence the link is in, or `''` when the line is unknown. */
  readonly context: string;
}

/**
 * One document, as a surface that shows a piece of it needs it (`ADR-0056`).
 *
 * The hover preview asks "what is on the other end of this link" and has to
 * answer before the pointer moves on. It needs a name, something to read, and
 * which family it came from — not the whole document, and not every document.
 */
export interface PreviewDocument {
  /** Which family the document belongs to. */
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** First line of an entry, or the note's title. */
  readonly label: string;
  /** Local day of an entry; `''` for a note. */
  readonly day: string;
  /** A note's body, or an entry's content. */
  readonly text: string;
}

/**
 * What was around a capture when the user made it (`F-CI-004`, `ADR-0012` §1).
 *
 * One optional object rather than a row of positional strings: a capture is
 * usually made from nowhere in particular, and then none of these are set. The
 * desktop shell fills in the application and window; the application fills in
 * the document a selection came from; a URL is inferred from the text itself.
 */
export interface CaptureContext {
  /** URL the capture is about, usually found in the text. */
  readonly sourceUrl?: string | null;
  /** Document the capture was taken from, as an `orgdown://` reference. */
  readonly capturedFrom?: string | null;
  /** Identity of the application that was in front (`ADR-0012` stage C2). */
  readonly capturedApp?: string | null;
  /** Title of the window that was in front (`ADR-0012` stage C2). */
  readonly capturedWindow?: string | null;
  /**
   * The plugin proposing this entry, by id (`ADR-0161`).
   *
   * Written only when the application appends an entry on a plugin's behalf
   * (`ADR-0036`): the entry is still the user's text, and it is also a sentence
   * somebody else's program suggested.
   */
  readonly proposedBy?: string | null;
  /**
   * The calendar event this record was copied from (`ADR-0148`).
   *
   * The feed's own identifier, kept in the entry's drawer so publishing this
   * workspace hands it back verbatim and a subscriber updates the event it
   * already has (`ADR-0037` §3).
   */
  readonly calendarUid?: string | null;
}

/** A document the expansion starts from (`F-IA-003`). */
export interface ExpansionSeed {
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
}

/** How much is in the workspace, for the sidebar's summary (`F-DP-004`). */
export interface WorkspaceStats {
  /** Journal entries. */
  readonly entries: number;
  /** Distinct days an entry was written on. */
  readonly days: number;
  /**
   * Characters across entries and notes, whitespace excluded.
   *
   * Characters rather than "words": a word count that splits on spaces reports
   * a Chinese paragraph as one word, which is worse than useless.
   */
  readonly characters: number;
}

/**
 * One day of the journal, as the statistics page counts it (`F-DP-004`).
 *
 * Counted from the same snapshot as everything else rather than by re-reading
 * the files: a dashboard that disagrees with the waterfall would be worse than
 * no dashboard.
 */
export interface WorkspaceDay {
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Entries written that day. */
  readonly entries: number;
  /** Characters written that day, ignoring whitespace. */
  readonly characters: number;
}

/** What the statistics page is built from (`F-DP-004`). */
export interface WorkspaceActivity {
  /** Days that have entries, oldest first. */
  readonly days: readonly WorkspaceDay[];
  /** The tag vocabulary, most used first. */
  readonly tags: readonly TagSummary[];
}

/**
 * One document, as the rules about it see it (`F-IA-005` US5 and US2).
 *
 * Everything here is something the workspace already knows: when the document
 * says it was written, what it was marked with, what it points at, what points
 * at it, whether it still carries open work, and its own words. Nothing is a
 * visit, a click or an impression — the application keeps no such record, and
 * inventing one would be a second store of derived state (`ADR-0002`).
 *
 * Two features read this and each keeps its own rules (`features/insights` and
 * `features/emerging-themes`): what is shared is the walk and the facts, not the
 * judgement about them.
 */
export interface DocumentMaterial {
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** `journal:<id>` or `note:<slug>`: what a reference and the graph call it. */
  readonly key: string;
  readonly title: string;
  /** Its opening, cut so a list of these still fits in a prompt. */
  readonly snippet: string;
  /**
   * Local day the document was written, `YYYY-MM-DD`, or `''` when nobody can
   * say.
   *
   * An entry carries its own day. A note has no day in the file, so it is the
   * file's own modification time — and a carrier that cannot report one leaves
   * this empty, which is why every age-based rule has to answer for that case
   * rather than treat it as "today".
   */
  readonly day: string;
  readonly tags: readonly string[];
  /** The document's own words, for a rule that counts them (`F-IA-005` US2). */
  readonly text: string;
  /** Namespaced ids this document points at. */
  readonly references: readonly string[];
  /** How many documents point at this one. */
  readonly backlinks: number;
  /** How many of its own checkboxes are still open. */
  readonly openTasks: number;
}

/** A workspace document as the link graph sees it. */
interface IndexedDocument {
  readonly kind: ReferenceKind;
  readonly id: string;
  readonly label: string;
  /**
   * The file this document lives in, as the workspace writes it.
   *
   * A note is its own file; an entry is one of several inside its bucket, which
   * is what `path:` means here — the answer to "what did I write in that file",
   * entry by entry (`ADR-0049`).
   */
  readonly path: string;
  readonly day: string;
  /** Reading text scanned for search, tags and task content. */
  readonly text: string;
  /**
   * Complete source text whose offsets the editor and source surfaces use.
   *
   * Notes keep their file preamble out of `text` for reading and search, but a
   * citation point in CodeMirror lives on a line of the complete file. Link
   * coordinates therefore come from this projection.
   */
  readonly sourceText: string;
  /**
   * The TODO vocabulary declared by the document's full source.
   *
   * A note's `text` is its body projection, which deliberately excludes the
   * contiguous file header. The declaration may live there, so task extraction
   * needs this separately from the text whose line numbers the interface uses.
   */
  readonly taskKeywords: TodoKeywordSet;
  /**
   * The dates this document's tasks inherit, from its planning line
   * (`F-TPM-001`).
   *
   * A journal entry keeps its `SCHEDULED:`/`DEADLINE:` line above the properties
   * drawer, outside the content the task list reads — so it is carried here and
   * handed to the tasks that have none of their own. In a note the planning line
   * is an ordinary body line, so it is already part of `text` and this is `null`.
   */
  readonly planning: TaskPlanningLine | null;
  /**
   * What the document's property drawer and keywords say (`F-OE-014` US14.2).
   *
   * Read once, with the rest of the snapshot: an entry's drawer is parsed out of
   * its bucket, and a note's keywords out of its file, so a `prop:` query never
   * has to read anything again.
   */
  readonly properties: ReadonlyMap<string, string>;
  /**
   * The other names a note answers to (`#+ALIASES:`, `ADR-0196`).
   *
   * A note-only fact, like the day of an entry: the resolver needs it beside the
   * title (`{@link noteIdentitiesOf}`), and reading it here means one read of the
   * file per snapshot rather than one per link.
   */
  readonly aliases?: readonly string[];
  /** The note's optional display subtitle. */
  readonly subtitle?: string | null;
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
const tagsOfDocument = (document: IndexedDocument): readonly string[] =>
  extractTags(document.text, {
    firstLineIsHeadlineFragment: document.kind === 'journal',
  });

/**
 * Reads a document's tags with their written spelling and the same context.
 *
 * @param document - Indexed document to scan.
 * @returns Tag names and the spelling each was written with.
 */
const tagTokensOfDocument = (document: IndexedDocument) =>
  extractTagTokens(document.text, {
    firstLineIsHeadlineFragment: document.kind === 'journal',
  });

/**
 * One document a query matched, as a plan needs to describe it (`F-IA-002`).
 *
 * A plan is read by a person deciding whether to let a rule touch their writing,
 * so it carries the things that decision needs: what the document is called,
 * where it lives (several entries share one bucket file, and "how many files"
 * is the number a one-line summary cannot be honest about), and the tags it
 * already has, so "this one gains nothing" can be said rather than counted as
 * work.
 */
export interface RuleMatch {
  /** Which family the document belongs to. */
  readonly kind: ReferenceKind;
  /** Entry identifier or note slug. */
  readonly id: string;
  /** Note title, or the entry's first line. */
  readonly title: string;
  /** The file that holds it — `notes/reading.org`, `journal/2026/2026-09-14.org`. */
  readonly path: string;
  /** Local day, `YYYY-MM-DD`, or `''` for a note. */
  readonly day: string;
  /** Tags the document mentions, bare names without `#`. */
  readonly tags: readonly string[];
}

/**
 * Reads and edits the journal directory.
 *
 * Every write is a read-modify-write of a single bucket, and the underlying
 * operations are line-range edits, so unrelated content is never touched
 * (ADR-0007 decision 4).
 */
export interface JournalRepository {
  /** Lists buckets newest first. */
  listBuckets(): Promise<readonly JournalBucket[]>;
  /**
   * Files in `journal/` this view cannot read (`ADR-0188`).
   *
   * The Inbox is a view over a directory, and a view that cannot read a file has
   * to say so: a leftover `journal/2026/scratch.org` is somebody's text, and the
   * timeline is the surface where they would look for it. Attachments are not
   * reported — they are read, by their own surfaces.
   *
   * @returns Workspace-relative paths, in the order the carrier lists them.
   */
  unreadableFiles(): Promise<readonly string[]>;
  /**
   * Reads entries from the given buckets, newest first.
   * @param buckets - Buckets to read.
   */
  readEntries(buckets: readonly JournalBucket[]): Promise<readonly JournalEntryRef[]>;
  /**
   * Finds entries whose content or day matches a query.
   *
   * A linear scan of every bucket: correct and dependency-free, but it reads
   * the whole journal. A rebuildable index replaces it when `F-IA-003` lands,
   * which is what ADR-0002 allows for a derived view.
   *
   * @param query - Case-insensitive substring, matched against content and day.
   * @param limit - Maximum number of results; defaults to {@link SEARCH_LIMIT}.
   */
  search(query: string, limit?: number): Promise<readonly JournalEntryRef[]>;
  /**
   * Finds notes whose title or body matches (`F-IA-003`).
   *
   * Separate from {@link JournalRepository.search} because a note is not a
   * journal entry: it has no day, no bucket and no place in the waterfall, so it
   * cannot be rendered as one. What the two share is the workspace they are read
   * from and the snapshot that makes reading it once enough.
   *
   * @param query - Free text; matched case-insensitively.
   * @param limit - Maximum matches.
   * @returns Matches, each with the line that matched.
   */
  searchNotes(query: string, limit?: number): Promise<readonly DocumentMatch[]>;
  /**
   * One document, by what a reference calls it (`F-OE-009`, `ADR-0056`).
   *
   * Both families come from the same snapshot the link graph is built from, so
   * asking about one document costs no extra read — which is what makes it
   * affordable to ask on a hover, before the pointer has moved on.
   *
   * @param kind - Which family the document belongs to.
   * @param id - Entry identifier or note slug.
   * @returns The document, or `null` when nothing has that name. A reference to
   *   a file somebody deleted is a stale link, not an error.
   */
  documentById(kind: ReferenceKind, id: string): Promise<PreviewDocument | null>;
  /**
   * Every document, as an index (`F-IA-003`).
   *
   * The question this answers is the one a substring cannot: "which of my notes
   * is *about* this, even though it never uses the word". Answering it needs a
   * reader rather than an index, so the index is what gets *shown* to one — the
   * user's own agent — and the shape here is exactly what a prompt can carry:
   * what it is called, where it is, and how it opens.
   *
   * Which part of a large workspace that is, is `agentView`'s answer
   * (`ADR-0176`): **the notes first**, then what the question mentions, then the
   * rest newest-first. It used to be the front of the index, which meant the
   * notes — the curated layer — were the first thing a big workspace pushed out
   * of the prompt.
   *
   * @param options - How many documents may be sent, and what the question is
   *   about (`about`), so the part that mentions it can lead.
   * @returns The index, ordered for the question, at most `limit` of them.
   */
  indexDocuments(options?: {
    readonly limit?: number;
    readonly about?: string;
  }): Promise<readonly DocumentIndexEntry[]>;
  /**
   * Reads the documents a stored answer named, whatever their age.
   *
   * The sibling of {@link indexDocuments} for the other question: that one
   * offers the part of a large workspace that fits in a prompt, this one fetches
   * **named** documents. A remembered answer resolves its ids through here
   * because it was *about those documents* — asking the capped index instead
   * meant an answer at the edge of a big workspace quietly lost a row
   * (`ADR-0170`'s re-resolution rule, `ADR-0176`).
   *
   * @param keys - Namespaced ids, `note:<slug>` or `journal:<id>`.
   * @returns The documents that exist, in the order asked for; unknown keys are
   *   a stale reference and are left out.
   */
  documentsByKeys(keys: readonly string[]): Promise<readonly DocumentIndexEntry[]>;
  /**
   * Finds entries and notes for a query that may carry filters (`F-OE-014`).
   *
   * Plain words go through the two scans above, unchanged. A query with a
   * filter — `tag:work`, `todo:open`, `due:week`, `after:`, `in:note`,
   * `has:image` — is answered by the query engine over one namespaced list of
   * documents, because a filter has to see the workspace as a whole to mean
   * anything.
   *
   * @param query - What the user typed.
   * @param limit - Maximum matches across both kinds.
   * @returns Entries and notes, in document order.
   */
  queryWorkspace(
    query: string,
    limit?: number,
  ): Promise<{
    readonly entries: readonly JournalEntryRef[];
    readonly notes: readonly DocumentMatch[];
  }>;
  /**
   * How many documents a query matches (`F-OE-014`).
   *
   * The views in the rail show a count, and a count that stopped at the search
   * limit would be a number nobody could trust. This is the same engine with
   * nothing capped and nothing kept: matches are counted, not returned.
   *
   * @param query - What the user typed.
   * @returns How many documents it matches.
   */
  countMatches(query: string): Promise<number>;
  /**
   * Everything a query matches, with what a plan needs (`F-IA-002` AC27).
   *
   * The batch half of the automatic rules (`ADR-0119`): a rule written today can
   * be run over what is *already written*, and `ADR-0075`'s shape — a plan first,
   * then the write — needs to know what it would touch before it touches it:
   * which documents, what each one is called, where each one lives (several
   * entries share a bucket file, and "how many files" is the part a one-line
   * summary cannot be honest about), and the tags each already carries, so a
   * document that would gain nothing can be left alone and counted separately.
   *
   * Uncapped, unlike the search box: a plan for "the documents that match" has to
   * be a plan for all of them, or the number the user reads is a lie.
   *
   * @param query - What the user typed, in the search box's language.
   * @returns The matching documents, in the order the engine ranked them.
   */
  matchingDocuments(query: string): Promise<readonly RuleMatch[]>;
  /**
   * Appends a capture to the bucket containing its timestamp.
   * @param content - Text typed by the user.
   * @param context - What was around the capture: the document it came from
   *   (`F-CI-004` US-CI-004.7), the application in front, the window title, and
   *   the URL the text mentions. Omitted for a capture made from nowhere in
   *   particular, which is the common case and writes no properties at all.
   * @returns Where the entry landed, or `null` when there was nothing to store.
   *   The writer knows, and a caller that wants to act on the new entry — put
   *   it on today's list, suggest tags for it, tell a plugin about it
   *   (`ADR-0134`) — should not have to read the bucket back to find out what it
   *   just wrote. `day` is the entry's own local day, which is not always today:
   *   the calendar writes an appointment into the day it is *about* (`ADR-0028`).
   */
  capture(
    content: string,
    context?: CaptureContext,
    options?: {
      /** Local day, `YYYY-MM-DD`, whose bucket to write into. Defaults to today. */
      readonly day?: string;
      /** ISO timestamp to record as the capture's time. Defaults to now. */
      readonly at?: string;
    },
  ): Promise<{ readonly id: string; readonly bucket: string; readonly day: string } | null>;
  /**
   * Replaces an entry's content.
   * @param ref - Entry and its bucket.
   * @param content - Replacement content.
   */
  update(ref: JournalEntryRef, content: string): Promise<void>;
  /**
   * Replaces the planning line under an entry's headline (`F-TPM-001`).
   *
   * Separate from {@link JournalRepository.update} because the two lines are
   * different lines in the file: the content starts after the properties drawer,
   * and the planning line lives **above** it, which is the only place Org reads a
   * date from. Passing `null` removes the line.
   *
   * @param ref - Entry and its bucket.
   * @param planning - `SCHEDULED: … DEADLINE: …`, or `null` for none.
   */
  updatePlanning(ref: JournalEntryRef, planning: string | null): Promise<void>;
  /**
   * Deletes an entry.
   * @param ref - Entry and its bucket.
   */
  remove(ref: JournalEntryRef): Promise<void>;
  /**
   * Moves an entry past its neighbouring sibling in the same day.
   * @param ref - Entry and its bucket.
   * @param direction - Direction to move.
   */
  move(ref: JournalEntryRef, direction: 'up' | 'down'): Promise<void>;
  /**
   * Reverts the most recent write (`F-OE-016`).
   * @returns `true` when something was reverted.
   */
  undo(): Promise<boolean>;
  /**
   * Re-applies the most recently undone write.
   * @returns `true` when something was re-applied.
   */
  redo(): Promise<boolean>;
  /**
   * How many documents reference each document (`F-OE-009`).
   *
   * Keyed by {@link documentId}, because the graph now spans the whole
   * workspace: a note that quotes an entry counts, and an entry that points at
   * a note counts, with the two families kept apart.
   *
   * Targets with no backlinks are absent rather than mapped to zero.
   */
  backlinkCounts(): Promise<ReadonlyMap<string, number>>;
  /**
   * The documents that reference one document, with labels for a list.
   *
   * @param kind - Family the target belongs to.
   * @param id - Entry identifier or note slug.
   * @returns The sources, in the order the index first saw them.
   */
  backlinksFor(
    kind: ReferenceKind,
    id: string,
  ): Promise<readonly BacklinkSource[]>;
  /**
   * The documents one document points at.
   *
   * The other direction of {@link JournalRepository.backlinksFor}: a note that
   * quotes an entry needs to say so, or the reference it holds is only visible by
   * reading the raw text.
   *
   * @param kind - Family the source belongs to.
   * @param id - Entry identifier or note slug.
   * @returns The targets, in the order the text mentions them.
   */
  referencesFrom(kind: ReferenceKind, id: string): Promise<readonly BacklinkSource[]>;
  /**
   * Documents that mention a note in plain text without linking to it
   * (`F-OE-009`).
   *
   * The other half of the link graph, and the more useful half while nothing
   * has been linked yet: "间隔重复" written in three entries and linked from none
   * of them is a connection the user has not made. Documents that already link
   * here are left out — the link graph has those.
   *
   * @param slug - Note slug.
   * @param title - The phrase to look for, which is the note's title.
   * @returns Mentions in document order, one per document.
   */
  mentionSourcesFor(slug: string, title: string): Promise<readonly Mention[]>;
  /**
   * Turns one plain-text mention into a link (`F-OE-009`).
   *
   * The user asked for this one row, so it is a write — through the same
   * history as every other edit — and it is refused when the text has moved on
   * since the mention was listed.
   *
   * @param mention - The mention to link, as {@link JournalRepository.mentionSourcesFor} reported it.
   * @param reference - Reference URI to write.
   * @returns `true` when a file changed.
   */
  linkMention(mention: Mention, reference: string): Promise<boolean>;
  /**
   * Renames a tag everywhere it is written (`F-OE-010`).
   *
   * A tag is not stored; it is a word in the files. Renaming one therefore
   * means rewriting every file that carries it, and every one of those writes
   * belongs to a single action (`ADR-0016`) — an undo that stepped back one
   * file at a time would not be an undo of what the user did.
   *
   * @param from - Tag, or namespace, to rename.
   * @param to - New name.
   * @returns Paths that changed, empty when nothing carried the tag.
   */
  renameTag(from: string, to: string): Promise<readonly string[]>;
  /**
   * Renames several tags at once, as one action (`ADR-0016`).
   *
   * What accepting a suggested hierarchy does (`F-IA-002` US5, `ADR-0087`): a group
   * is one decision by the user, so it is one write to undo, however many tags it
   * moves. Each file is read and rewritten **once** with every pair applied to it,
   * which is also the only way the parts nobody asked about come back byte-identical.
   *
   * A pair that renames a tag to itself, or that names an empty tag, is skipped
   * rather than failing the batch.
   *
   * @param renames - The tags to move, in the order they should be applied.
   * @returns Paths that changed.
   */
  renameTags(
    renames: readonly { readonly from: string; readonly to: string }[],
  ): Promise<readonly string[]>;
  /**
   * Writes one tag onto several documents at once (`F-IA-005` US2, AC13).
   *
   * The one write a theme proposal leads to: the user has read the suggested
   * name, changed it if it was wrong, and said yes — and only then does anything
   * happen (`ADR-0071`: the rule is the program's, the judgement is the agent's,
   * and the write is the user's).
   *
   * One step in the history for the whole batch, like a tag rename, because
   * "I accepted a suggestion" is one decision and undoing it should be one
   * `Cmd+Z`. A target that no longer exists is skipped rather than failing the
   * batch: the documents came from a snapshot the user was looking at, and a
   * file deleted in between is not a reason to refuse the rest.
   *
   * @param targets - Documents to mark, by family and id.
   * @param tag - Bare tag name, without the `#`.
   * @returns Paths that changed.
   */
  addTagTo(
    targets: readonly { readonly kind: ReferenceKind; readonly id: string }[],
    tag: string,
  ): Promise<readonly string[]>;
  /**
   * Adds several tags in one action (`F-IA-002` US-IA-002.4).
   *
   * A rule that says "anything about the standup belongs with 会议 and 待跟进"
   * is **one** decision, so it is one `Cmd+Z`, exactly as accepting a group of
   * tags is (`ADR-0087`). The tags are applied to each target in the order the
   * caller gave them, and a tag the document already has changes nothing —
   * adding `#会议` twice is still one `#会议`.
   *
   * @param targets - Documents to mark, by family and id.
   * @param tags - Bare tag names, without the `#`.
   * @returns Paths that changed.
   */
  addTagsTo(
    targets: readonly { readonly kind: ReferenceKind; readonly id: string }[],
    tags: readonly string[],
  ): Promise<readonly string[]>;
  /**
   * Whether one document answers a query (`F-OE-014`, `F-IA-002`).
   *
   * The same engine, the same syntax and the same clock as the search box, asked
   * about a single document — which is what lets a rule be a query the user
   * could have typed into the box and tried before saving it. Plain words are
   * matched by {@link searchDocuments}, exactly as a search is, so `会议` in a
   * rule means what `会议` in the box means.
   *
   * @param target - The document, by family and id.
   * @param query - What the user typed.
   * @returns `true` when the document matches.
   */
  matchesQuery(
    target: { readonly kind: ReferenceKind; readonly id: string },
    query: string,
  ): Promise<boolean>;
  /**
   * Counts for the sidebar's summary (`F-DP-004`).
   *
   * Derived from the same snapshot as everything else, so opening the app does
   * not read the workspace twice.
   *
   * @returns Entries, distinct days, and characters.
   */
  stats(): Promise<WorkspaceStats>;
  /**
   * Every checkbox item in the journal (`F-TPM-001`).
   *
   * The tasks stay where they were written — toggling one writes back to its
   * entry — so this is a view rather than a second place tasks can live.
   */
  tasks(): Promise<WorkspaceTaskList>;
  /**
   * The clock that is running, wherever it is (`F-TPM-007` AC1.5).
   *
   * One at a time is the rule (`ADR-0028`): starting a clock stops the previous
   * one, so a workspace that can hold many tasks still holds at most one running
   * clock, and this answers with it or with nothing.
   *
   * @returns The running clock and the task it belongs to, or `null`.
   */
  runningClock(): Promise<WorkspaceClock | null>;
  /**
   * How much time is recorded against each task (`F-TPM-007` AC5.2).
   *
   * Derived from the `CLOCK:` lines on every read, never stored twice: a task
   * with no clock lines is absent rather than mapped to zero, and a running clock
   * counts up to `now`.
   *
   * @param options - `now` for a running clock's elapsed time.
   * @returns Minutes per task, keyed with {@link taskClockKey}.
   */
  clockTotals(options?: { readonly now?: Date }): Promise<ReadonlyMap<string, number>>;
  /**
   * What each headline's **whole subtree** recorded — Org's `CLOCKSUM`
   * (`F-TPM-007`, `ADR-0189`).
   *
   * Keyed like {@link clockTotals}, and only for headlines that have something
   * recorded below them: a child headline is a task of its own here (`tasks.ts`),
   * so a parent row's own total is not the number "how long did this workstream
   * take". The sum is over the document — a heading in another file is not a
   * child — and a run that has not ended counts to `now`, like every other
   * reading of a running clock.
   *
   * Every entry is `>=` the same key in {@link clockTotals}, which is what makes
   * the pair readable: the second number includes the first.
   *
   * @param options - `now` for a running interval's time so far.
   * @returns Minutes by task key, tasks with nothing under them absent.
   */
  clockSubtreeTotals(options?: { readonly now?: Date }): Promise<ReadonlyMap<string, number>>;
  /**
   * Every interval recorded between two local days (`F-OI-006`).
   *
   * The range is half-open — `from` included, `to` excluded — which is how a
   * month is asked for: `{ from: '2026-09-01', to: '2026-10-01' }`. An interval
   * is filed under the day it **starts** on, so a session that ran past midnight
   * belongs to the evening it began in rather than being split in two.
   *
   * @param range - Local days, `YYYY-MM-DD`.
   * @param options - `now` for a running interval's time so far.
   * @returns The records, in the order the documents are read.
   */
  clockRecords(
    range: { readonly from: string; readonly to: string },
    options?: { readonly now?: Date },
  ): Promise<readonly WorkspaceClockRecord[]>;
  /**
   * Where the recorded time of a range went, by tag (`F-TPM-007`, `ADR-0184`).
   *
   * A clock is filed under a task in a document, and the document carries the
   * tags the user gave it: those are the two facts this adds up. An interval
   * counts under **every** tag of its document (an hour on a note filed under
   * two tags is not half an hour of each), which is why the rows do not add up to
   * the total and why the surface says so; time in a document with no tags is its
   * own row rather than dropped.
   *
   * The interval's own day decides which range it belongs to, exactly as
   * {@link clockRecords} does — a session that ran past midnight stays with the
   * evening it began in.
   *
   * @param range - Local days, `YYYY-MM-DD`; `from` included, `to` excluded.
   * @param options - `now` for a running interval's time so far.
   * @returns Rows, longest first.
   */
  clockByTag(
    range: { readonly from: string; readonly to: string },
    options?: { readonly now?: Date },
  ): Promise<readonly TaggedTime[]>;
  /**
   * Re-files one recorded interval under another task (`F-TPM-007`, `ADR-0182`).
   *
   * The common mistake a clock makes is being started on the wrong thing — you
   * opened the timer on 周回顾 and worked on 技术调研. The two writes that fix it
   * (a line out of one document, the same line into another) are one action, so
   * they are one step in the undo history: undoing half of it would leave a
   * recorded hour belonging to nothing.
   *
   * The interval's **times do not change** — that is what 「改时间」 is for — and
   * neither does which line of its task it hangs under: it is filed under the
   * target's own `:LOGBOOK:`, exactly as if it had been recorded there.
   *
   * @param from - The task it is recorded under now, and its line.
   * @param to - The task it should be recorded under, and that task's line.
   * @param clockLine - Zero-based line of the `CLOCK:` line, in the source
   *   document's own coordinates (an entry's content, a note's body).
   * @returns `true` when something was written.
   */
  moveClock(
    from: ClockRef,
    to: ClockRef,
    clockLine: number,
  ): Promise<boolean>;
  /**
   * Every timestamp that names an hour, between two local days (`F-OI-006`).
   *
   * This is the calendar's appointment source: a moment Org wrote in the text,
   * rather than a task's date. Stamps on `CLOCK:` lines and on planning lines are
   * left out — those are already drawn from the clock records and the task dates,
   * and reading them twice would put the same fact on the day twice.
   *
   * @param range - Local days, `YYYY-MM-DD`; `from` included, `to` excluded.
   * @returns The stamps, in the order the documents are read.
   */
  calendarStamps(range: {
    readonly from: string;
    readonly to: string;
  }): Promise<readonly WorkspaceStampRecord[]>;
  /**
   * The tag vocabulary of the journal (`F-OE-010`).
   *
   * Most used first, so the list is useful before it is complete.
   */
  tags(): Promise<readonly TagSummary[]>;
  /**
   * Per-day counts and the tag vocabulary, for the statistics page
   * (`F-DP-004`).
   *
   * One call rather than two so a dashboard draws from one snapshot: entries
   * counted here and entries counted there would eventually disagree, and the
   * page has no way to tell which is right.
   */
  activity(): Promise<WorkspaceActivity>;
  /**
   * Every document, with the facts a rule about it may read (`F-IA-005`).
   *
   * A separate method from {@link JournalRepository.indexDocuments} because the
   * two answer different questions: an index says *what* a document is, for an
   * agent to read; this says how the workspace already stands around each one —
   * how old it is, what it is marked with, what points at it — so a rule can be
   * stated in the interface rather than in a prompt.
   *
   * @returns The material, in document order. Nothing is capped: the oldest
   *   documents are the ones the rules are looking for, so a limit over "newest
   *   first" would throw away exactly the answer.
   */
  documentMaterial(): Promise<readonly DocumentMaterial[]>;
  /**
   * Every note's slug and title, for resolving a name written in a link
   * (`ADR-0153`).
   *
   * Taken from the snapshot the graph is already built from, so asking for it
   * costs nothing beyond the read that links need anyway — and so the title a
   * link is compared against is the same title every other view shows.
   *
   * @returns The notes in the workspace.
   */
  noteIdentities(): Promise<readonly NoteIdentity[]>;
  /**
   * What each entry is related to, and why (`F-IA-005`).
   *
   * Entries with no suggestions are absent rather than mapped to an empty list.
   */
  related(): Promise<ReadonlyMap<string, readonly RelatedEntry[]>>;
  /**
   * Documents next to these ones, reached through the user's own edges
   * (`F-IA-003` concept expansion).
   *
   * A substring scan cannot find the note that says the same thing in different
   * words. The tags and links the user made can: they are the connections they
   * meant, and the documents at the other end of them are candidates for
   * "about this" even though they never spell it.
   *
   * @param seeds - Documents the search already found.
   * @param limit - How many to offer; a short list is read carefully.
   * @returns Entries and notes, strongest connection first.
   */
  neighbourhood(
    seeds: readonly ExpansionSeed[],
    limit?: number,
  ): Promise<{
    readonly entries: readonly JournalEntryRef[];
    readonly notes: readonly DocumentMatch[];
  }>;
}

/** Options accepted by {@link createJournalRepository}. */
export interface JournalRepositoryOptions {
  /** Injectable clock, so tests do not depend on wall-clock time. */
  readonly now?: () => string;
  /**
   * Edit history to record into.
   *
   * Injected so the workspace can share one history between the journal and the
   * notes: undo is about what the user just did, not about which file kind it
   * happened to touch.
   */
  readonly history?: UndoStack;
  /**
   * Change counter shared with every other writer in the workspace.
   *
   * A derived view is only trustworthy while nothing has written, and "nothing"
   * includes the note repository and an undo. Injecting the counter is what makes
   * one repository notice another's write.
   */
  readonly signals?: ChangeSignal;
}

/** Default cap on search results, so a broad query cannot flood the view. */
export const SEARCH_LIMIT = 50;

/**
 * Gives the tasks of a document the dates the document itself carries.
 *
 * A task that wrote its own planning line keeps it; everything else inherits the
 * document's, which for a journal entry is the line above its properties drawer.
 *
 * @param tasks - Tasks read from the document's text.
 * @param planning - The dates the document states, or `null`.
 * @returns The tasks, dated.
 */
const withInheritedDates = (
  tasks: readonly OrgTask[],
  planning: TaskPlanningLine | null,
): readonly OrgTask[] =>
  planning === null
    ? tasks
    : tasks.map((task) =>
        task.scheduled !== null || task.deadline !== null
          ? task
          : {
              ...task,
              scheduled: planning.scheduled,
              deadline: planning.deadline,
            },
      );

/**
 * Takes the part of an entry a list can show.
 * @param content - Entry content.
 * @returns The first line with text, or a placeholder when there is none.
 */
const firstLineOf = (content: string): string => {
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
const contextOf = (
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
 * Creates a repository over a storage port.
 * @param storage - Workspace carrier.
 * @param granularity - Journal granularity from the workspace settings.
 * @param options - Injectable clock.
 * @returns The repository.
 */
/**
 * How many documents an index shown to an agent carries.
 *
 * A workspace of a few hundred documents fits in one prompt; one of a few
 * thousand does not, and a prompt that would cost a fortune to answer is worse
 * than an honest partial answer (`F-IA-003`). The caller says which part it
 * read.
 */
const INDEX_LIMIT = 200;

/**
 * How many tags the time report shows.
 *
 * A sidebar list, not a spreadsheet: past a dozen rows the answer to "where did
 * this month go" is no longer readable at a glance, and the tags below the cut
 * are the ones that got a few minutes each.
 */
const TIME_BY_TAG_LIMIT = 12;

/** How much of a document travels as its snippet. */
const SNIPPET_LENGTH = 200;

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
const snippetOfText = (text: string): string => {
  const flat = text.replace(/\s+/gu, ' ').trim();
  return flat.length <= SNIPPET_LENGTH ? flat : `${flat.slice(0, SNIPPET_LENGTH)}…`;
};

/**
 * The namespaced ids a document points at.
 *
 * Four callers need this — the link graph, the query engine, the neighbourhood
 * walk and the revisit material — and each of them needs it to mean the same
 * thing, so it is written once here rather than four times with four chances to
 * differ (`ADR-0002`: one format, one implementation).
 *
 * @param text - The document's own text.
 * @param noteIdentities - Every note in the workspace, so a link written as a
 *   name finds the note whose title is that name (`ADR-0153`).
 * @returns `journal:<id>` / `note:<slug>`, in the order they are written.
 */
const targetsOf = (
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
const noteIdentitiesOf = (documents: readonly IndexedDocument[]): readonly NoteIdentity[] =>
  documents
    .filter((document) => document.kind === 'note')
    .map((document) => ({
      slug: document.id,
      title: document.label,
      subtitle: document.subtitle ?? null,
      aliases: document.aliases ?? [],
    }));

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
 * Finds the same heading in a text whose line numbers have shifted.
 *
 * Used when a clock moves from one task to another **inside one document**: the
 * removal above has already moved the target's line, and a line number is not a
 * name. The heading's own text is, so it is looked up by ordinal — the second
 * 「* TODO 读资料」 stays the second one.
 *
 * @param before - The document as the caller read it.
 * @param after - The document after the removal.
 * @param line - Zero-based line of the heading in `before`.
 * @returns Its line in `after`, or `null` when it is gone.
 */
const relocateHeading = (before: string, after: string, line: number): number | null => {
  const linesBefore = before.split('\n');
  const wanted = linesBefore[line];
  if (wanted === undefined) {
    return null;
  }
  const ordinal = linesBefore.slice(0, line).filter((candidate) => candidate === wanted).length;
  let seen = 0;
  for (const [index, candidate] of after.split('\n').entries()) {
    if (candidate !== wanted) {
      continue;
    }
    if (seen === ordinal) {
      return index;
    }
    seen += 1;
  }
  return null;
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

export const createJournalRepository = (
  storage: StoragePort,
  granularity: JournalGranularity,
  options: JournalRepositoryOptions = {},
): JournalRepository => {
  const now = options.now ?? (() => new Date().toISOString());
  /*
   * Ephemeral, in-memory history. It is not persisted and not a source of
   * truth: losing it costs the ability to step backwards, nothing more
   * (ADR-0002). A repository built without one starts empty, which is what a
   * test wants and what a fresh workspace gets.
   */
  const history = options.history ?? createUndoStack();
  /** Writes made anywhere in the workspace, so a snapshot can tell when it is old. */
  const signals = options.signals ?? createChangeSignal();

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

  /**
   * The document a task's clocks are written in, and how to turn an edit of it
   * into a file write (`F-TPM-007`, `ADR-0182`).
   *
   * A clock line's index counts in the text the writers take — an entry's content
   * for a journal entry, a note's body for a note (`ADR-0028`) — and moving one
   * between two tasks needs both halves of that: the text to edit, and the file
   * that edit lands in. Answered here rather than in the interface because
   * "which document is this task in" is the same question the totals already ask.
   */
  const clockDocument = async (
    ref: ClockRef,
  ): Promise<
    | {
        readonly path: string;
        readonly text: string;
        readonly keywords: TodoKeywordSet;
        /** The file's contents after replacing that text, or `null` when it cannot be. */
        readonly fileFor: (next: string) => string | null;
      }
    | null
  > => {
    if (ref.kind === 'note') {
      const path = notePath(ref.id);
      const file = await storage.readText(path);
      if (file === null) {
        return null;
      }
      const note = parseNoteFile(path, file);
      return note === null
        ? null
        : {
            path,
            text: note.body,
            keywords: readTodoKeywords(file),
            fileFor: (next) => replaceNoteBody(file, path, next),
          };
    }

    const buckets = toJournalBucketsDescending(await storage.list(JOURNAL_DIRECTORY), granularity);
    for (const bucket of buckets) {
      const text = await readBucketText(bucket);
      const entry = readJournalEntries(text).find((candidate) => candidate.id === ref.id);
      if (entry !== undefined) {
        return {
          path: bucket.path,
          text: entry.content,
          keywords: readTodoKeywords(text),
          fileFor: (next) => updateJournalEntry(text, entry.id, next, now()),
        };
      }
    }
    return null;
  };

  /*
   * One snapshot serves search, tasks, tags and the link graph, so a keystroke
   * never re-reads the workspace. It is a cache, not a store: ADR-0002 allows it
   * to be dropped and rebuilt from the text at any time, which is exactly what a
   * write does.
   */
  let snapshot:
    | {
        readonly revision: number;
        readonly entries: readonly JournalEntryRef[];
        readonly documents: readonly IndexedDocument[];
        readonly links: BacklinkIndex;
        /** The notes, for resolving a name written in a link (`ADR-0153`). */
        readonly noteIdentities: readonly NoteIdentity[];
      }
    | null = null;

  /**
   * Writes a file and records the step needed to undo it.
   * @param path - Workspace-relative file path.
   * @param next - New contents.
   */
  const writeWithHistory = async (path: string, next: string): Promise<void> => {
    // Read verbatim: `null` means the file did not exist, and an undo of the
    // write that created it has to remove the file rather than empty it.
    const before = await storage.readText(path);
    if (before === next) {
      return;
    }
    await storage.writeText(path, next);
    history.record({ path, before, after: next });
    // The text changed, so every derived answer built so far is stale.
    signals.touched();
  };

  /**
   * Writes several files as **one** step (`ADR-0016`).
   *
   * One action in the interface is one thing to undo, and an action that touches
   * two documents is not two actions: re-filing a recorded interval under
   * another task removes a line from one file and writes it into another
   * (`ADR-0182`), and undoing that one file at a time is not undoable in any
   * sense a user would recognise.
   *
   * @param writes - Paths and their new contents, in the order they were made.
   * @returns Whether anything changed.
   */
  const writeAllWithHistory = async (
    writes: readonly { readonly path: string; readonly next: string }[],
  ): Promise<boolean> => {
    const edits: { readonly path: string; readonly before: string | null; readonly after: string }[] =
      [];
    for (const write of writes) {
      const before = await storage.readText(write.path);
      if (before === write.next) {
        continue;
      }
      edits.push({ path: write.path, before, after: write.next });
    }
    if (edits.length === 0) {
      return false;
    }
    for (const edit of edits) {
      await storage.writeText(edit.path, edit.after);
    }
    history.recordAll(edits);
    signals.touched();
    return true;
  };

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

  /** Builds the snapshot on first use and reuses it until a write. */
 const readSnapshot = async (): Promise<{
    readonly entries: readonly JournalEntryRef[];
    readonly documents: readonly IndexedDocument[];
    readonly links: BacklinkIndex;
    /** The notes, for resolving a name written in a link (`ADR-0153`). */
    readonly noteIdentities: readonly NoteIdentity[];
  }> => {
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

  /**
   * Shapes the snapshot's documents for the query engine.
   *
   * Extracting tags, tasks and references is parsing, which is core's job, and
   * it happens here — on the filtered path only, so plain typing never pays for
   * it. The search and the count share this one function: a view whose number
   * disagreed with what opening it lists would be worse than no number.
   *
   * @param documents - The snapshot's documents.
   * @param links - The link graph built from them.
   * @param noteIdentities - The notes, for resolving a name written in a link.
   * @returns Documents the query engine can read.
   */
  const toQueryDocuments = (
    documents: readonly IndexedDocument[],
    links: BacklinkIndex,
    noteIdentities: readonly NoteIdentity[],
  ): readonly QueryDocument[] =>
    documents.map((document) => {
      const id = documentId(document.kind, document.id);
      const tasks = extractTasks(document.text, document.taskKeywords).map((task) => ({
        done: task.done,
        due: task.deadline?.day ?? task.scheduled?.day ?? null,
      }));
      return {
        id,
        title: document.label,
        text: document.text,
        path: document.path,
        kind: document.kind,
        // A note has no day; `dateFilterMatches` reads a missing day as "not
        // applicable", which is why the field is only set when there is one.
        ...(document.day === '' ? {} : { day: document.day }),
        tags: tagsOfDocument(document),
        tasks,
        // The graph, so a query can ask about the ends of it (`F-OE-014`
        // US14.3): what points at this, what does it point at, and does any of
        // it point at nothing.
        targets: targetsOf(document.sourceText, noteIdentities),
        backlinks: links.backlinksFor(id),
        // The drawer facts travel with the document, so a `prop:` query is
        // answered from the same snapshot every other view uses.
        properties: document.properties,
      };
    });

  /**
   * Builds the tag vocabulary.
   *
   * Shared by the vocabulary method and the statistics page so the two cannot
   * count tags differently (`F-OE-010`, `F-DP-004`).
   *
   * @returns Tags, most used first.
   */
  const readTags = async (): Promise<readonly TagSummary[]> => {
    const { documents } = await readSnapshot();
    return buildTagIndex(
      documents.map((document) => ({
        // A document id, not an entry id: the vocabulary spans the workspace,
        // and a note's tags are as real as an entry's.
        entryId: documentId(document.kind, document.id),
        tags: tagTokensOfDocument(document),
      })),
    ).tags;
  };

  /**
   * Finds entries whose content, day or id contains the words.
   * @param query - What to look for.
   * @param limit - Maximum matches.
   * @returns Matching entries.
   */
  const searchEntries = async (
    query: string,
    limit: number,
  ): Promise<readonly JournalEntryRef[]> => {
    const needle = foldForMatch(query);
    if (needle === '') {
      return [];
    }

    // Filtering the snapshot keeps typing cheap: the journal is read once per
    // change, not once per keystroke.
    return (await readSnapshot())
      .entries
      .filter(
        (ref) =>
          /*
           * The same fold the workspace search uses (`ADR-0171`): a query typed
           * with the space an IME inserts, or with full-width punctuation, has
           * to find the entry that holds the phrase written the other way.
           */
          findFolded(ref.entry.content, needle) !== null ||
          foldForMatch(ref.entry.day).includes(needle) ||
          /*
           * Matching the id makes an entry addressable: the id is stable and
           * unique, so a suggestion can point at exactly one entry without a
           * block-reference scheme existing yet.
           */
          foldForMatch(ref.entry.id).includes(needle),
      )
      .slice(0, limit);
  };

  /**
   * Finds notes whose title or body contains the words.
   * @param query - What to look for.
   * @param limit - Maximum matches.
   * @returns Matching notes.
   */
  const searchNotes = async (query: string, limit: number): Promise<readonly DocumentMatch[]> => {
    const { documents } = await readSnapshot();
    return searchDocuments(
      documents
        .filter((document) => document.kind === 'note')
        .map((document) => ({
          id: document.id,
          title: document.label,
          text: document.text,
        })),
      query,
      limit,
    );
  };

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

    const { entries } = await readSnapshot();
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
      const before = (await storage.readText(path)) ?? '';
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
        after = updateJournalEntry(after, id, content, now());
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
      const before = await storage.readText(path);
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
      await storage.writeText(edit.path, edit.after ?? '');
    }
    // One action, one step: see ADR-0016.
    history.recordAll(edits);
    signals.touched();
    return edits.map((edit) => edit.path);
  };

  return {
    listBuckets: async () =>
      toJournalBucketsDescending(await storage.list(JOURNAL_DIRECTORY), granularity),

    unreadableFiles: async () =>
      unreadableJournalFiles(await storage.list(JOURNAL_DIRECTORY)),

    readEntries: readBuckets,

    search: (query, limit = SEARCH_LIMIT) => searchEntries(query, limit),

    searchNotes: (query, limit = SEARCH_LIMIT) => searchNotes(query, limit),

    countMatches: async (query) => {
      const parsed = parseQuery(query);
      if (parsed.plain) {
        // The plain case is the same two scans the box runs, uncapped: a view's
        // number has to be the number of things opening it would list.
        const [entries, notes] = await Promise.all([
          searchEntries(query, Number.MAX_SAFE_INTEGER),
          searchNotes(query, Number.MAX_SAFE_INTEGER),
        ]);
        return entries.length + notes.length;
      }

      const { documents, links, noteIdentities } = await readSnapshot();
      return queryDocuments(toQueryDocuments(documents, links, noteIdentities), query, {
        today: toLocalDay(new Date(now())),
      }).length;
    },

    matchingDocuments: async (query) => {
      if (query.trim() === '') {
        return [];
      }

      const { documents, links, noteIdentities } = await readSnapshot();
      const indexed = toQueryDocuments(documents, links, noteIdentities);
      /*
       * The same engine a rule is judged by (`matchesQuery`), asked about all of
       * them at once rather than one at a time: a plan and a rule cannot disagree
       * about what a condition means if they ask the same question.
       */
      const matches = queryDocuments(indexed, query, {
        today: toLocalDay(new Date(now())),
      });
      const byId = new Map(indexed.map((document) => [document.id, document]));

      return matches.flatMap((match): RuleMatch[] => {
        const document = byId.get(match.id);
        const parsed = parseDocumentId(match.id);
        if (document === undefined || parsed === null) {
          return [];
        }
        return [
          {
            kind: parsed.kind,
            id: parsed.id,
            title: match.title,
            path: document.path ?? '',
            day: document.day ?? '',
            tags: document.tags ?? [],
          },
        ];
      });
    },

    queryWorkspace: async (query, limit = SEARCH_LIMIT) => {
      const parsed = parseQuery(query);
      if (parsed.plain) {
        // The plain case is the old path exactly: two scans over one snapshot.
        const [entries, notes] = await Promise.all([
          searchEntries(query, limit),
          searchNotes(query, limit),
        ]);
        return { entries, notes };
      }

      const { entries, documents, links, noteIdentities } = await readSnapshot();
      /*
       * A filter needs to see each document the way the query engine does, and
       * extracting that is parsing — which is core's job. It happens here, on
       * the filtered path only, so plain typing never pays for it.
       */
      const indexed = toQueryDocuments(documents, links, noteIdentities);

      // The same clock the captures use, so "due:week" means the same week as
      // everything else in this workspace.
      const matches = queryDocuments(indexed, query, { today: toLocalDay(new Date(now())), limit });
      const matchedEntryIds = new Set(
        matches
          .map((match) => parseDocumentId(match.id))
          .filter((parsedId) => parsedId?.kind === 'journal')
          .map((parsedId) => parsedId?.id),
      );

      return {
        entries: entries.filter((ref) => matchedEntryIds.has(ref.entry.id)),
        notes: matches.flatMap((match) => {
          const parsedId = parseDocumentId(match.id);
          return parsedId?.kind === 'note'
            ? [{ id: parsedId.id, title: match.title, snippet: match.snippet }]
            : [];
        }),
      };
    },

    capture: async (content, context = {}, options = {}) => {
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
        now: options.at ?? now(),
        sourceUrl: context.sourceUrl ?? null,
        capturedFrom: context.capturedFrom ?? null,
        capturedApp: context.capturedApp ?? null,
        capturedWindow: context.capturedWindow ?? null,
        proposedBy: context.proposedBy ?? null,
        calendarUid: context.calendarUid ?? null,
      });
      if (draft === null) {
        return null;
      }
      const bucket =
        options.day === undefined
          ? bucketForEntry(draft, granularity)
          : resolveJournalBucket(new Date(`${options.day}T00:00:00`), granularity);
      const text = await readBucketText(bucket);
      await writeWithHistory(bucket.path, appendJournalEntry(text, draft, bucket));
      /*
       * The day the entry belongs to, by the rule the writer used to choose the
       * bucket (`localDayOf`) — not `options.day` or "today", either of which
       * would be a different answer for an appointment written into another day.
       */
      return { id: draft.id, bucket: bucket.path, day: localDayOf(draft.createdAt) };
    },

    update: async (ref, content) => {
      const text = await readBucketText(ref.bucket);
      await writeWithHistory(ref.bucket.path, updateJournalEntry(text, ref.entry.id, content, now()));
    },

    moveClock: async (from, to, clockLine) => {
      if (from.kind === to.kind && from.id === to.id && from.taskLine === to.taskLine) {
        return false;
      }

      const source = await clockDocument(from);
      const target = await clockDocument(to);
      if (source === null || target === null) {
        return false;
      }

      const interval = readClockIntervals(source.text).find(
        (candidate) => candidate.lineIndex === clockLine,
      );
      if (interval === undefined || interval.endedAt === null) {
        // A clock that is still running is not a record to file elsewhere: it is
        // what the running-clock button stops.
        return false;
      }

      const cleared = discardClock(source.text, clockLine);
      if (cleared === source.text) {
        return false;
      }
      /*
       * The target's own line, checked before anything is written: a picker's
       * list was read a moment ago, and filing an hour under a paragraph because
       * a line moved in between is a write nobody could explain afterwards.
       *
       * When both tasks are in one document the removal above has already moved
       * the target's line, so it is found again by **what it says**: the heading
       * the caller named, at the same ordinal as the one it named (two identical
       * headings in a file are still two headings).
       */
      const sameFile = source.path === target.path;
      const targetBody = sameFile ? cleared : target.text;
      const targetLine = sameFile
        ? relocateHeading(target.text, cleared, to.taskLine)
        : to.taskLine;
      /*
       * "A line a clock may be filed under" is the workspace's own idea of a
       * task, asked of the reader the list uses (`extractTasks`) rather than
       * guessed at with a pattern: a task is a heading **or a checkbox line**,
       * and a guard that only knew about headings refused every checkbox task —
       * which is what half the journal's tasks are.
       */
      const isTask =
        targetLine !== null &&
        extractTasks(targetBody, target.keywords).some(
          (task) => task.lineIndex === targetLine,
        );
      if (targetLine === null || !isTask) {
        return false;
      }
      const filed = writeClockInterval(
        targetBody,
        targetLine,
        null,
        interval.startedAt,
        interval.endedAt,
      );
      if (filed === targetBody) {
        return false;
      }

      /*
       * Two tasks in one document are one write: there the second edit works on
       * the first's output, so the file is composed once and never written half
       * way through.
       */
      const writes: { readonly path: string; readonly next: string }[] = [];
      const sourceFile = source.fileFor(sameFile ? filed : cleared);
      if (sourceFile !== null) {
        writes.push({ path: source.path, next: sourceFile });
      }
      if (!sameFile) {
        const targetFile = target.fileFor(filed);
        if (targetFile !== null) {
          writes.push({ path: target.path, next: targetFile });
        }
      }
      return writeAllWithHistory(writes);
    },

    updatePlanning: async (ref, planning) => {
      const text = await readBucketText(ref.bucket);
      await writeWithHistory(
        ref.bucket.path,
        setJournalEntryPlanning(text, ref.entry.id, planning, now()),
      );
    },

    remove: async (ref) => {
      const text = await readBucketText(ref.bucket);
      await writeWithHistory(ref.bucket.path, removeJournalEntry(text, ref.entry.id));
    },

    move: async (ref, direction) => {
      const text = await readBucketText(ref.bucket);
      await writeWithHistory(ref.bucket.path, moveJournalEntry(text, ref.entry.id, direction));
    },

    undo: async () => {
      const step = history.undo();
      if (step === null) {
        return false;
      }
      await applyStep(storage, step, 'before');
      // An undo is a write: the snapshot it contradicts has to go.
      signals.touched();
      return true;
    },

    redo: async () => {
      const step = history.redo();
      if (step === null) {
        return false;
      }
      await applyStep(storage, step, 'after');
      signals.touched();
      return true;
    },

    backlinkCounts: async () => {
      const { documents, links } = await readSnapshot();
      const counts = new Map<string, number>();
      for (const document of documents) {
        const count = links.countFor(documentId(document.kind, document.id));
        if (count > 0) {
          counts.set(documentId(document.kind, document.id), count);
        }
      }
      return counts;
    },

    indexDocuments: async (options = {}) => {
      const { documents } = await readSnapshot();
      const about = options.about?.trim() ?? '';
      /*
       * `about` is reduced the same way a question is everywhere else
       * (`shared/lib/text/search-terms.ts`): one rule for "what is this asking
       * about", so the chat and the index cannot disagree.
       */
      const view = agentView(
        /*
         * `agentView` speaks of a document's `title` and the index holds a
         * `label` (an entry's first line is not a title); this is the adapter,
         * not a second opinion about what either means.
         */
        documents.map((document) => ({ ...document, title: document.label })),
        {
          terms: about === '' ? [] : searchTermsOf(about),
          limit: options.limit ?? INDEX_LIMIT,
        },
      );
      return view.map((document) => ({
        kind: document.kind,
        id: document.id,
        title: document.label,
        snippet: snippetOfText(document.text),
      }));
    },

    documentsByKeys: async (keys) => {
      const { documents } = await readSnapshot();
      const byKey = new Map(
        documents.map((document) => [documentId(document.kind, document.id), document] as const),
      );
      return keys.flatMap((key): readonly DocumentIndexEntry[] => {
        const document = byKey.get(key);
        return document === undefined
          ? []
          : [
              {
                kind: document.kind,
                id: document.id,
                title: document.label,
                snippet: snippetOfText(document.text),
              },
            ];
      });
    },

    documentById: async (kind, id) => {
      const { documents } = await readSnapshot();
      const found = documents.find(
        (document) => document.kind === kind && document.id === id,
      );
      return found === undefined
        ? null
        : {
            kind: found.kind,
            id: found.id,
            label: found.label,
            day: found.day,
            text: found.text,
          };
    },

    backlinksFor: async (kind, id) => {
      const { documents, links, noteIdentities } = await readSnapshot();
      const byId = new Map(
        documents.map((document) => [documentId(document.kind, document.id), document]),
      );
      const target = documentId(kind, id);

      return links
        .backlinksFor(target)
        .flatMap((sourceId): BacklinkSource[] => {
          const source = byId.get(sourceId);
          // An unknown source is a stale id, not something to invent a row for.
          return source === undefined
            ? []
            : [
                {
                  kind: source.kind,
                  id: source.id,
                  label: source.label,
                  day: source.day,
                  ...contextOf(source.sourceText, target, noteIdentities),
                },
              ];
        });
    },

    mentionSourcesFor: async (slug, title) => {
      const { documents, links } = await readSnapshot();
      const target = documentId('note', slug);
      const linked = new Set(links.backlinksFor(target));

      return findMentions(
        documents.map((document) => ({
          id: document.id,
          kind: document.kind,
          label: document.label,
          text: document.text,
        })),
        title,
      ).filter((mention) => {
        // A note never mentions itself, and a document that links here is not an
        // *unlinked* mention — it is what the user already did.
        const namespaced = documentId(mention.kind, mention.id);
        return namespaced !== target && !linked.has(namespaced);
      });
    },

    linkMention: async (mention, reference) => {
      if (mention.kind === 'journal') {
        const { entries } = await readSnapshot();
        const ref = entries.find((candidate) => candidate.entry.id === mention.id);
        if (ref === undefined) {
          return false;
        }

        const next = linkMentionIn(ref.entry.content, mention, reference);
        if (next === null) {
          return false;
        }

        // The same write an in-place edit performs: one bucket, one entry, one
        // step in the history.
        const text = await readBucketText(ref.bucket);
        await writeWithHistory(
          ref.bucket.path,
          updateJournalEntry(text, ref.entry.id, next, now()),
        );
        return true;
      }

      /*
       * A note lives in another repository, but the write is still a line edit
       * of a file this one can read: the body is parsed for the same reason the
       * mention was found there, so the range means the same thing.
       */
      const path = notePath(mention.id);
      const text = await storage.readText(path);
      if (text === null) {
        return false;
      }
      const parsed = parseNoteFile(path, text);
      if (parsed === null) {
        return false;
      }

      const linkedBody = linkMentionIn(parsed.body, mention, reference);
      const next = linkedBody === null ? null : replaceNoteBody(text, path, linkedBody);
      if (next === null) {
        return false;
      }

      await writeWithHistory(path, next);
      return true;
    },

    referencesFrom: async (kind, id) => {
      const { documents, noteIdentities } = await readSnapshot();
      const byId = new Map(
        documents.map((document) => [documentId(document.kind, document.id), document]),
      );
      const source = byId.get(documentId(kind, id));
      if (source === undefined) {
        return [];
      }

      return referencesInText(source.sourceText, noteIdentities)
        .map((occurrence) => ({ parsed: parseReference(occurrence.reference), at: occurrence.index }))
        .flatMap(({ parsed, at }): BacklinkSource[] => {
          if (parsed === null) {
            return [];
          }
          const target = byId.get(documentId(parsed.kind, parsed.id));
          /*
           * Where the link is written, in the document that holds it: the same
           * answer `backlinksFor` gives from the other side (`ADR-0061`), so a
           * list of references can point at the sentence either way round.
           */
          const line = lineOfOffset(source.sourceText, at);
          const context = lineTextOf(source.sourceText, line).trim();
          /*
           * A dangling reference still gets a row: the user wrote it, and a link
           * that silently disappears is worse than one that says the target is
           * missing.
           */
          if (target === undefined) {
            return [{ kind: parsed.kind, id: parsed.id, label: parsed.id, day: '', line, context }];
          }

          /*
           * A reference that names a section reads as "note › section": the note
           * is where it lands, and the heading is what the user meant. A section
           * that has since been renamed or deleted falls back to the note alone,
           * which is still where the link goes.
           */
          const heading =
            parsed.anchor === null ? null : findHeadingByAnchor(target.text, parsed.anchor);

          return [
            {
              kind: target.kind,
              id: target.id,
              label: heading === null ? target.label : `${target.label} › ${heading.title}`,
              day: target.day,
              line,
              context,
            },
          ];
        });
    },

    renameTag: async (from, to) => {
      const { entries } = await readSnapshot();
      const paths = [
        // A bucket holds several entries, so it is listed once (the snapshot
        // already knows which files exist).
        ...new Set(entries.map((ref) => ref.bucket.path)),
        ...(await storage.list(NOTE_DIRECTORY)),
      ];
      const edits: UndoableEdit[] = [];

      /*
       * Every file is read and rewritten on its own rather than per document:
       * a bucket holds several entries, and rewriting it once is both cheaper
       * and the only way the file comes back byte-identical outside the tags.
       */
      for (const path of paths) {
        const text = await storage.readText(path);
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
        await storage.writeText(edit.path, edit.after ?? '');
      }
      // One action, one step: see ADR-0016.
      history.recordAll(edits);
      signals.touched();
      return edits.map((edit) => edit.path);
    },

    renameTags: async (renames) => {
      const applicable = renames.filter(
        (rename) => rename.from !== '' && rename.to !== '' && rename.from !== rename.to,
      );
      if (applicable.length === 0) {
        return [];
      }

      const { entries } = await readSnapshot();
      const paths = [
        ...new Set(entries.map((ref) => ref.bucket.path)),
        ...(await storage.list(NOTE_DIRECTORY)),
      ];
      const edits: UndoableEdit[] = [];

      /*
       * Each file is read and rewritten once, with every pair applied in order:
       * a bucket holds several entries, and rewriting it per rename would both
       * cost more and risk the file coming back different outside the tags.
       */
      for (const path of paths) {
        const text = await storage.readText(path);
        if (text === null) {
          continue;
        }
        let next = text;
        for (const rename of applicable) {
          next = renameTagsIn(next, rename.from, rename.to);
        }
        if (next !== text) {
          edits.push({ path, before: text, after: next });
        }
      }

      if (edits.length === 0) {
        return [];
      }

      for (const edit of edits) {
        await storage.writeText(edit.path, edit.after ?? '');
      }
      // One action, one step: accepting a group is one decision (`ADR-0087`).
      history.recordAll(edits);
      signals.touched();
      return edits.map((edit) => edit.path);
    },

    addTagTo: (targets, tag) => addTags(targets, [tag]),

    addTagsTo: (targets, tags) => addTags(targets, tags),

    matchesQuery: async (target, query) => {
      if (query.trim() === '') {
        return false;
      }

      const { documents, links, noteIdentities } = await readSnapshot();
      const wanted = documentId(target.kind, target.id);
      const document = documents.find(
        (candidate) => documentId(candidate.kind, candidate.id) === wanted,
      );
      if (document === undefined) {
        return false;
      }

      /*
       * One document through the same pipeline the box uses: the same shaping
       * (`toQueryDocuments`), the same parser, the same engine and the same
       * clock, so a rule and a search cannot disagree about what "due:today"
       * means.
       */
      return (
        queryDocuments(toQueryDocuments([document], links, noteIdentities), query, {
          today: toLocalDay(new Date(now())),
          limit: 1,
        }).length > 0
      );
    },

    stats: async () => {
      const { documents } = await readSnapshot();
      const days = new Set(
        documents
          .filter((document) => document.kind === 'journal')
          .map((document) => document.day),
      );

      return {
        entries: documents.filter((document) => document.kind === 'journal').length,
        // A day with no date is not a day: counting it would inflate the number.
        days: [...days].filter((day) => day !== '').length,
        characters: documents.reduce(
          (total, document) => total + document.text.replace(/\s/g, '').length,
          0,
        ),
      };
    },

    tasks: async () => {
      const { documents } = await readSnapshot();
      const bySource = new Map(
        documents.map((document) => [documentId(document.kind, document.id), document]),
      );

      /*
       * Entries first, then notes: the journal is where a task is usually
       * written, and a note's tasks belong together under its title in the view.
       */
      const sources: readonly IndexedDocument[] = [
        ...documents.filter((document) => document.kind === 'journal'),
        ...documents.filter((document) => document.kind === 'note'),
      ];

      const list = buildTaskList(
        sources.map((document) => ({
          entryId: documentId(document.kind, document.id),
          day: document.day,
          /*
           * An entry's own dates are inherited by the tasks written in it, the
           * same way a heading's are by the checkboxes under it: the entry *is*
           * the block. Without this, a date set from the task list would be
           * written into the file and then be invisible to the list that wrote
           * it.
           */
          tasks: withInheritedDates(
            extractTasks(document.text, document.taskKeywords),
            document.planning,
          ),
        })),
      );

      const attach = (entry: TaskListEntry): WorkspaceTask | null => {
        const document = bySource.get(entry.entryId);
        const parsed = parseDocumentId(entry.entryId);
        return document === undefined || parsed === null
          ? null
          : {
              kind: parsed.kind,
              id: parsed.id,
              label: document.label,
              day: document.day,
              task: entry.task,
              steps: entry.steps,
            };
      };
      const open = list.open.map(attach).filter((task): task is WorkspaceTask => task !== null);
      const done = list.done.map(attach).filter((task): task is WorkspaceTask => task !== null);

      return { open, done, total: open.length + done.length };
    },

    runningClock: async () => {
      const { documents } = await readSnapshot();

      /*
       * Entries first, then notes, for the same reason the task list orders them
       * that way: a clock the user started in the journal is the common case, and
       * reading the snapshot in one order keeps the answer stable.
       */
      const sources: readonly IndexedDocument[] = [
        ...documents.filter((document) => document.kind === 'journal'),
        ...documents.filter((document) => document.kind === 'note'),
      ];

      for (const document of sources) {
        for (const task of extractTasks(document.text, document.taskKeywords)) {
          const clock = runningClockOf(document.text, task.lineIndex);
          if (clock !== null) {
            return {
              kind: document.kind,
              id: document.id,
              label: document.label,
              day: document.day,
              task,
              clock,
            };
          }
        }
      }

      return null;
    },

    clockTotals: async (options) => {
      const { documents } = await readSnapshot();
      const totals = new Map<string, number>();

      for (const document of documents) {
        for (const task of extractTasks(document.text, document.taskKeywords)) {
          const clocks = readClockIntervals(
            document.text,
            taskClockRange(document.text, task.lineIndex),
            options,
          );
          if (clocks.length === 0) {
            continue;
          }
          const minutes = clocks.reduce((total, clock) => total + clock.minutes, 0);
          if (minutes > 0) {
            totals.set(taskClockKey(document.kind, document.id, task.lineIndex), minutes);
          }
        }
      }

      return totals;
    },

    clockSubtreeTotals: async (options) => {
      const { documents } = await readSnapshot();
      const totals = new Map<string, number>();

      for (const document of documents) {
        /*
         * The subtree sum answers for **every** headline, including one that
         * carries no keyword — a subtree has time whether or not somebody
         * declared it a task. The map is then narrowed to the headlines this
         * application's lists can show, so its keys are a subset of
         * `clockTotals`'s and the two can be read side by side (`ADR-0189`).
         */
        const sums = subtreeClockMinutes(document.text, options);
        if (sums.size === 0) {
          continue;
        }
        for (const task of extractTasks(document.text, document.taskKeywords)) {
          if (task.kind !== 'headline') {
            continue;
          }
          const minutes = sums.get(task.lineIndex) ?? 0;
          if (minutes > 0) {
            totals.set(taskClockKey(document.kind, document.id, task.lineIndex), minutes);
          }
        }
      }

      return totals;
    },

    clockRecords: async (range, options) => {
      const { documents } = await readSnapshot();
      const records: WorkspaceClockRecord[] = [];

      for (const document of documents) {
        const clocks = readClockIntervals(document.text, undefined, options);
        if (clocks.length === 0) {
          continue;
        }

        /*
         * A clock line is filed under the nearest task above it, which is the
         * same owner the task list would give it — and a clock written under a
         * heading that is not a task keeps the document's own label instead of
         * being dropped.
         */
        const tasks = extractTasks(document.text, document.taskKeywords);

        for (const clock of clocks) {
          const day = toLocalDay(clock.startedAt);
          if (day < range.from || day >= range.to) {
            continue;
          }
          const owner = [...tasks].reverse().find((task) => task.lineIndex < clock.lineIndex);
          records.push({
            kind: document.kind,
            id: document.id,
            label: document.label,
            text: owner?.text ?? document.label,
            startedAt: clock.startedAt,
            endedAt: clock.endedAt,
            minutes: clock.minutes,
            running: clock.running,
          });
        }
      }

      return records;
    },

    clockByTag: async (range, options) => {
      const { documents } = await readSnapshot();
      const perDocument: DocumentTime[] = [];

      for (const document of documents) {
        const clocks = readClockIntervals(document.text, undefined, options);
        if (clocks.length === 0) {
          continue;
        }
        const minutes = clocks
          .filter((clock) => {
            const day = toLocalDay(clock.startedAt);
            return day >= range.from && day < range.to;
          })
          .reduce((sum, clock) => sum + clock.minutes, 0);
        if (minutes === 0) {
          continue;
        }
        /*
         * The document's own tags, read the way the vocabulary reads them
         * (`tags()` above): a token as written, and its name is what a report
         * shows — `#读书` and `:读书:` are the same tag.
         */
        perDocument.push({
          minutes,
          tags: [...new Set(tagTokensOfDocument(document).map((token) => token.name))],
        });
      }

      return timeByTag(perDocument, { limit: TIME_BY_TAG_LIMIT });
    },

    calendarStamps: async (range) => {
      const { documents } = await readSnapshot();
      const stamps: WorkspaceStampRecord[] = [];

      for (const document of documents) {
        const lines = document.text.split('\n');
        const headings = parseOrgDocument(document.text).headings;

        for (const stamp of readStamps(document.text)) {
          if (
            stamp.startMinutes === null ||
            stamp.day < range.from ||
            stamp.day >= range.to
          ) {
            continue;
          }

          const line = lines[stamp.lineIndex] ?? '';
          /*
           * A clock line's stamps are its start and end, and a planning line's
           * stamp is a date the task already carries. Both are drawn from their
           * own source, so they are stepped over here rather than counted twice.
           */
          if (/^\s*CLOCK:/i.test(line) || /^\s*(SCHEDULED|DEADLINE|CLOSED):/i.test(line)) {
            continue;
          }

          const heading = [...headings].reverse().find((it) => it.line < stamp.lineIndex);
          /*
           * What the appointment is called: what the user wrote after the
           * timestamp, failing that the heading it sits under, and failing that
           * the document itself — a journal entry's label *is* its first line, so
           * an event written into an entry as a bare stamp under its own
           * headline is named by that headline rather than by its own timestamp.
           */
          const after = line.slice(stamp.column + stamp.raw.length).trim();
          stamps.push({
            kind: document.kind,
            id: document.id,
            label: document.label,
            title: after || heading?.title || document.label,
            day: stamp.day,
            startMinutes: stamp.startMinutes,
            endMinutes: stamp.endMinutes,
            lineIndex: stamp.lineIndex,
            column: stamp.column,
            calendarUid: document.properties.get('CALENDAR_UID') ?? null,
          });
        }
      }

      return stamps;
    },

    tags: readTags,

    activity: async () => {
      const { documents } = await readSnapshot();
      const counted = new Map<string, { entries: number; characters: number }>();

      for (const document of documents) {
        // A note belongs to no day, and the heatmap is about the habit of
        // writing one; an undated entry is a capture whose day was lost.
        if (document.kind !== 'journal' || document.day === '') {
          continue;
        }

        const current = counted.get(document.day) ?? { entries: 0, characters: 0 };
        current.entries += 1;
        current.characters += document.text.replace(/\s/g, '').length;
        counted.set(document.day, current);
      }

      return {
        days: [...counted]
          .map(([day, counts]) => ({ day, ...counts }))
          .sort((left, right) => left.day.localeCompare(right.day)),
        tags: await readTags(),
      };
    },

    /*
     * The rules that decide what is worth going back to live in the interface
     * (`features/insights/model/revisit.ts`), not here: this answers *what the
     * workspace knows*, and a rule that reads like a sentence belongs where a
     * reader can check it against the sentence the user sees.
     */
    documentMaterial: async () => {
      const { documents, links, noteIdentities } = await readSnapshot();

      return Promise.all(
        documents.map(async (document): Promise<DocumentMaterial> => {
          const key = documentId(document.kind, document.id);
          return {
            kind: document.kind,
            id: document.id,
            key,
            title: document.label,
            snippet: snippetOfText(document.text),
            /*
             * An entry carries the day it was written. A note has none in the
             * file, so the file's own time answers instead — and a carrier that
             * cannot report one says `''` rather than "today", which every
             * age-based rule has to handle rather than misread as fresh
             * (`ADR-0020`, `ADR-0049`).
             */
            day:
              document.kind === 'journal' ? document.day : await dayOfFile(document.path),
            text: document.text,
            tags: tagsOfDocument(document),
            references: targetsOf(document.text, noteIdentities),
            backlinks: links.countFor(key),
            openTasks: extractTasks(document.text, document.taskKeywords).filter(
              (task) => !task.done,
            ).length,
          };
        }),
      );
    },

    neighbourhood: async (seeds, limit) => {
      const { entries, documents, links, noteIdentities } = await readSnapshot();
      const seedIds = seeds.map((seed) => documentId(seed.kind, seed.id));
      const indexed = documents.map((document) => {
        const id = documentId(document.kind, document.id);
        return {
          id,
          title: document.label,
          day: document.day,
          tags: tagsOfDocument(document),
          targets: targetsOf(document.text, noteIdentities),
          backlinks: links.backlinksFor(id),
        };
      });

      const found = findNeighbourhood(seedIds, indexed, limit === undefined ? {} : { limit });
      const byId = new Map(
        [...entries].map(
          (ref): [string, JournalEntryRef] => [documentId('journal', ref.entry.id), ref],
        ),
      );
      const notes = new Map(
        documents.flatMap((document): [string, DocumentMatch][] =>
          document.kind === 'note'
            ? [
                [
                  documentId('note', document.id),
                  { id: document.id, title: document.label, snippet: firstLineOf(document.text) },
                ],
              ]
            : [],
        ),
      );

      return {
        entries: found.flatMap((neighbour) => {
          const ref = byId.get(neighbour.id);
          return ref === undefined ? [] : [ref];
        }),
        notes: found.flatMap((neighbour) => notes.get(neighbour.id) ?? []),
      };
    },

    noteIdentities: async () => (await readSnapshot()).noteIdentities,

    related: async () => {
      const { entries, noteIdentities } = await readSnapshot();
      const candidates = entries.map((ref) => ({
        entryId: ref.entry.id,
        day: ref.entry.day === '' ? ref.bucket.id : ref.entry.day,
        tags: extractTags(ref.entry.content, { firstLineIsHeadlineFragment: true }),
        references: referencesInText(ref.entry.content, noteIdentities).map(
          (occurrence) => occurrence.reference,
        ),
        headline: ref.entry.content.split('\n')[0] ?? '',
      }));

      /*
       * Compared pairwise. That is quadratic, which is fine for a journal of a
       * few thousand entries and would not be for one of a hundred thousand —
       * the fix then is an inverted index per tag, not a different algorithm.
       */
      const result = new Map<string, readonly RelatedEntry[]>();
      for (const candidate of candidates) {
        const suggestions = findRelated(candidate, candidates);
        if (suggestions.length > 0) {
          result.set(candidate.entryId, suggestions);
        }
      }
      return result;
    },
  };
};
