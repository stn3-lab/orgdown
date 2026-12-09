import type {
  JournalBucket,
  JournalEntry,
  NoteIdentity,
  OrgClockInterval,
  OrgTask,
  ReferenceKind,
  TaskPlanningLine,
  TodoKeywordSet,
  UndoStack,
} from '@orgdown/orgdown-core';
import type { DocumentMatch, TagSummary } from '@orgdown/orgdown-index';
import type { ChangeSignal } from '@/shared/lib/workspace/change-signal';
import type { TaggedTime } from '../model/time-by-tag';
import type { Mention } from '@/entities/journal-entry/model/mentions';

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
export interface IndexedDocument {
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
   * the whole journal. The snapshot cache makes a second question about the
   * same revision cheap, which is what ADR-0002 allows for a derived view.
   *
   * @param query - Case-insensitive substring, matched against content and day.
   * @param limit - Maximum number of results; defaults to {@link SEARCH_LIMIT}.
   */
  search(query: string, limit?: number): Promise<readonly JournalEntryRef[]>;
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
   * Reads the documents a stored answer named, whatever their age.
   *
   * Fetches **named** documents rather than a slice of the workspace: a
   * remembered answer resolves its ids through here because it was *about those
   * documents*, and reading a capped slice instead meant an answer at the edge
   * of a big workspace quietly lost a row (`ADR-0170`'s re-resolution rule,
   * `ADR-0176`).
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
   * Its own method because it answers a different question from the search
   * engines: not *what* a document is, but how the workspace already stands
   * around each one — how old it is, what it is marked with, what points at it —
   * so a rule can be stated in the interface rather than in a prompt.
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
