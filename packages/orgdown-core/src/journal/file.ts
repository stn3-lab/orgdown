/**
 * Read and edit journal bucket files (`F-CI-001`, ADR-0007).
 *
 * Editing is deliberately **range-based**: the application never regenerates a
 * file from a parsed model. It splices the lines it owns and leaves every other
 * byte alone, so a bucket that a user edited by hand — or wrote with Emacs'
 * `org-journal` — survives capture, rename and delete untouched.
 *
 * The format is what `org-journal` produces, with attributes added:
 *
 * ```org
 * #+TITLE: 2026-09-07
 *
 * * 2026-09-07 Monday
 * ** 09:15 Buy oat milk
 *   :PROPERTIES:
 *   :ID: 0f5c...
 *   :CREATED: 2026-09-07T01:15:00.000Z
 *   :UPDATED: 2026-09-07T01:15:00.000Z
 *   :CAPTURED_FROM: orgdown://journal/8a1b...
 *   :CAPTURED_APP: com.apple.Safari
 *   :CAPTURED_WINDOW: 间隔重复 - 维基百科
 *   :END:
 *   - two litres
 * ```
 *
 * A block's properties and body are indented by {@link BODY_INDENT}.
 */

import { parseOrgDocument, type OrgDocument, type OrgHeading } from '../org/document.ts';
import { insertBlockAt } from '../org/edit.ts';
import {
  resolveJournalBucket,
  type JournalBucket,
  type JournalGranularity,
} from './paths.ts';

/**
 * Indentation applied to a block's properties and body.
 *
 * This is not cosmetic. Org only recognises a headline at column zero, so an
 * unindented body line the user typed as `* something` would become real
 * structure: it would end that entry's subtree and silently truncate every line
 * after it. Indenting keeps user text text, and dedenting by exactly this width
 * on read makes the round trip lossless — including for hand-written files that
 * indent more deeply, whose extra indentation is preserved.
 */
const BODY_INDENT = '  ';

/** One captured item, as read from a bucket file. */
export interface JournalEntry {
  /** `:ID:` from the property drawer. */
  readonly id: string;
  /** Full captured text: the headline title plus its body lines. */
  readonly content: string;
  /**
   * Org heading depth that carries this record in its bucket.
   *
   * The editable content begins after the stars, so this is the only remaining
   * statement of the record's original heading level. Keeping it derived from
   * the file lets a reader draw the first line as the same heading the note
   * renderer would draw, without writing virtual stars back into the text.
   */
  readonly headlineLevel: number;
  /** Capture time, ISO 8601 UTC. */
  readonly createdAt: string;
  /** Last edit time, ISO 8601 UTC. */
  readonly updatedAt: string;
  /** Source URL, when the capture came from a link. */
  readonly sourceUrl: string | null;
  /**
   * Document the capture was taken from, as an `orgdown://` reference.
   *
   * Set when the user captured a selection instead of writing from scratch
   * (`F-CI-004` US-CI-004.7): the note is still theirs, but the thought has an
   * origin, and an origin that is recorded is one that can be walked back to.
   */
  readonly capturedFrom: string | null;
  /** Identity of the application that was in front, when one was recorded. */
  readonly capturedApp: string | null;
  /** Title of the window that was in front, when one was recorded. */
  readonly capturedWindow: string | null;
  /**
   * The plugin that proposed this entry, by id, or `null` (`ADR-0161`).
   *
   * Written when the application appends an entry on a plugin's behalf; a
   * capture the user made has no plugin behind it.
   */
  readonly proposedBy: string | null;
  /**
   * The calendar event this record was copied from, or `null` (`ADR-0148`).
   *
   * Also in {@link JournalEntry.properties}, like every drawer key; this is the
   * typed spelling for the one consumer that acts on it — publishing a feed,
   * which hands the original identity back so a subscriber updates rather than
   * duplicates (`ADR-0037` §3).
   */
  readonly calendarUid: string | null;
  /**
   * Everything the entry's own property drawer says, as written.
   *
   * The fields above are the ones OrgDown acts on; this is the drawer itself,
   * so a query can ask about a property nobody wrote code for — a `:PROJECT:`
   * someone added by hand, or one of the capture fields above
   * (`F-OE-014` US14.2). Keys keep their spelling; lookups compare
   * case-insensitively.
   */
  readonly properties: ReadonlyMap<string, string>;
  /** Local day the entry belongs to, `YYYY-MM-DD`. */
  readonly day: string;
  /**
   * The planning line under the headline, without indentation.
   *
   * ```org
   * ** 09:15 Write the report
   *    SCHEDULED: <2026-09-18 Fri> DEADLINE: <2026-09-21 Mon>
   *    :PROPERTIES: …
   * ```
   *
   * Org reads a planning line from the line **directly after the headline**,
   * before any drawer — which is why it cannot live in {@link JournalEntry.content},
   * whose first line is after the drawer. Keeping it here is what lets an entry
   * carry a date at all, and what stops an edit from deleting the one Emacs
   * wrote.
   */
  readonly planning: string | null;
}

/** An entry that has not been written yet. */
export interface JournalEntryDraft {
  readonly id: string;
  readonly content: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly sourceUrl: string | null;
  readonly capturedFrom: string | null;
  readonly capturedApp: string | null;
  readonly capturedWindow: string | null;
  /** The plugin that proposed this entry, by id, or `null` (`ADR-0161`). */
  readonly proposedBy: string | null;
  /** The calendar event this record was copied from, or `null` (`ADR-0148`). */
  readonly calendarUid: string | null;
  /** The planning line to write under the headline, or `null` for none. */
  readonly planning: string | null;
}

/** Options accepted by {@link createJournalEntry}. */
export interface CreateJournalEntryOptions {
  /** Overrides the generated identifier; intended for tests and imports. */
  readonly id?: string;
  /** Overrides the capture timestamp; intended for tests and imports. */
  readonly now?: string;
  /** Source URL, when the capture came from a link. */
  readonly sourceUrl?: string | null;
  /** Document the capture was taken from, as an `orgdown://` reference. */
  readonly capturedFrom?: string | null;
  /** Identity of the application that was in front. */
  readonly capturedApp?: string | null;
  /** Title of the window that was in front. */
  readonly capturedWindow?: string | null;
  /** The plugin proposing this entry, when the application writes it for one. */
  readonly proposedBy?: string | null;
  /**
   * The calendar event this record was copied from (`ADR-0148`).
   *
   * A subscribed calendar is read-only and stored nowhere (`ADR-0037` §2), and
   * "keeping" one of its events means copying it into a file — this is the
   * identity it keeps, so a subscriber that saw the original updates that event
   * instead of being handed a second one when this workspace publishes its own
   * feed (`ADR-0037` §3).
   */
  readonly calendarUid?: string | null;
  /** Planning line to write under the headline; rarely set at capture time. */
  readonly planning?: string | null;
}

const PROPERTY_ID = 'ID';
const PROPERTY_CREATED = 'CREATED';
const PROPERTY_UPDATED = 'UPDATED';
const PROPERTY_SOURCE_URL = 'SOURCE_URL';
const PROPERTY_CAPTURED_FROM = 'CAPTURED_FROM';
const PROPERTY_CAPTURED_APP = 'CAPTURED_APP';
const PROPERTY_CAPTURED_WINDOW = 'CAPTURED_WINDOW';
/**
 * The plugin that proposed this entry, by id (`F-DP-003`, `ADR-0036`, `ADR-0161`).
 *
 * A plugin does not write (`ADR-0036`): it proposes, and the application writes.
 * An entry that landed that way is still the user's text, and it is also a
 * sentence somebody else's program suggested — so the file says whose, and the
 * card can say it too. The id rather than the name: a name is what a list shows,
 * and an id is what survives a rename.
 */
const PROPERTY_PROPOSED_BY = 'PROPOSED_BY';
/**
 * The identity an event had in the calendar it came from.
 *
 * Org has no keyword for this, and OrgDown's own ids (`:ID:`) are local to one
 * workspace — publishing derives a global `UID` from them (`ADR-0037` §3). A
 * record that arrived from somebody else's feed keeps **their** identifier here,
 * and the publisher hands that one back out verbatim, which is what stops a
 * round trip from turning one appointment into two.
 */
const PROPERTY_CALENDAR_UID = 'CALENDAR_UID';

/**
 * Longest window title kept, in characters.
 *
 * A title is a reminder of what was in front, not a document: beyond a line it
 * stops being readable in a drawer and starts being a copy of something the
 * user already has somewhere else.
 */
const WINDOW_TITLE_LIMIT = 120;

/**
 * Flattens a value to one line.
 *
 * A property value with a newline in it would end the drawer's line, and the
 * rest of the entry would be read as headline structure — the user's words
 * silently becoming the file's shape. Values are flattened rather than trusted.
 *
 * @param value - Raw value.
 * @returns The value as a single trimmed line.
 */
const singleLine = (value: string): string => value.replace(/\s+/g, ' ').trim();

/**
 * Normalises a window title for storage (`ADR-0012` §1).
 * @param value - Raw title, or `null`.
 * @returns One line, capped, or `null` when there is nothing to record.
 */
const normaliseWindowTitle = (value: string | null): string | null => {
  if (value === null) {
    return null;
  }
  const line = singleLine(value);
  if (line === '') {
    return null;
  }
  return line.length > WINDOW_TITLE_LIMIT ? `${line.slice(0, WINDOW_TITLE_LIMIT - 1)}…` : line;
};

/**
 * Normalises an application identifier for storage.
 * @param value - Raw identifier, or `null`.
 * @returns The identifier, or `null` when it is empty.
 */
const normaliseApplication = (value: string | null): string | null => {
  if (value === null) {
    return null;
  }
  const identifier = singleLine(value);
  return identifier === '' ? null : identifier;
};

const pad = (value: number): string => String(value).padStart(2, '0');

/** Matches the `HH:mm ` prefix OrgDown writes in front of an entry headline. */
const TIME_PREFIX_PATTERN = /^(\d{2}:\d{2})\s(.*)$/;

/** Matches a date headline such as `2026-09-07` or `2026-09-07 Monday`. */
const DATE_HEADLINE_PATTERN = /^(\d{4}-\d{2}-\d{2})(?:\s|$)/;

/**
 * A planning line: the dates Org keeps between a headline and its drawer.
 *
 * `CLOSED:` is included because Org writes it on the same line as the other two
 * when a task is finished, and reading it here keeps that line whole.
 */
const PLANNING_LINE_PATTERN = /^\s*(?:SCHEDULED|DEADLINE|CLOSED):/i;

/**
 * Splits an ISO timestamp into the local day and time an Org user would read.
 * @param isoTimestamp - ISO 8601 timestamp.
 * @returns Local day and `HH:mm`, or `null` when the timestamp is unusable.
 */
const localParts = (isoTimestamp: string): { readonly day: string; readonly time: string } | null => {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return {
    day: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
};

/**
 * The local day an entry written at that moment belongs to.
 *
 * The same rule the writer uses to choose a bucket and stamp a headline, exposed
 * because a caller that has just written an entry should not have to read the
 * file back to find out which day it was: something filed under the wrong date
 * is worse than not being filed at all, and a plugin told the wrong day would be
 * told something the file does not say (`ADR-0134`).
 *
 * @param isoTimestamp - ISO 8601 timestamp.
 * @returns `YYYY-MM-DD`, or `''` when the timestamp is unusable.
 */
export const localDayOf = (isoTimestamp: string): string => localParts(isoTimestamp)?.day ?? '';

/**
 * Reports whether a headline carries the identity OrgDown needs to edit it.
 * @param heading - Parsed headline.
 * @returns `true` when the headline is a managed entry.
 */
const isEntryHeading = (heading: OrgHeading): boolean =>
  heading.hasPropertyDrawer &&
  (heading.properties.get(PROPERTY_ID) ?? '') !== '' &&
  (heading.properties.get(PROPERTY_CREATED) ?? '') !== '' &&
  (heading.properties.get(PROPERTY_UPDATED) ?? '') !== '';

/**
 * Removes the generated time prefix from a headline title.
 *
 * The prefix is only stripped when it matches the entry's own `:CREATED:` time,
 * which keeps the operation lossless: a user whose text genuinely begins with
 * `09:15 ` keeps it, because their capture time is different.
 *
 * @param title - Headline title.
 * @param createdAt - Entry capture timestamp.
 * @returns The title without OrgDown's prefix.
 */
const stripTimePrefix = (title: string, createdAt: string): string => {
  const expected = localParts(createdAt)?.time;
  const match = TIME_PREFIX_PATTERN.exec(title);
  if (expected === undefined || match === null || match[1] !== expected) {
    return title;
  }
  return match[2];
};

/**
 * Extracts an entry from its headline.
 * @param document - Parsed document.
 * @param heading - Headline known to be a managed entry.
 * @returns The entry.
 */
const toEntry = (document: OrgDocument, heading: OrgHeading): JournalEntry => {
  const createdAt = heading.properties.get(PROPERTY_CREATED) ?? '';
  /*
   * A planning line sits between the headline and the drawer, so it is read
   * before the content and kept apart from it. Reading it as content would put a
   * date in the entry's first line — which is its label — and dropping it, as
   * this used to, deleted it the first time the entry was written.
   */
  const firstBodyLine = document.lines[heading.bodyStart] ?? '';
  const planning = PLANNING_LINE_PATTERN.test(firstBodyLine) ? firstBodyLine.trim() : null;
  const bodyStart = planning === null ? heading.contentStart : Math.max(heading.contentStart, heading.bodyStart + 1);
  const body = document.lines
    .slice(bodyStart, heading.subtreeEnd)
    .map((line) => (line.startsWith(BODY_INDENT) ? line.slice(BODY_INDENT.length) : line));
  while (body.length > 0 && body[body.length - 1].trim() === '') {
    body.pop();
  }

  const title = stripTimePrefix(heading.title, createdAt);
  const sourceUrl = heading.properties.get(PROPERTY_SOURCE_URL) ?? null;
  const capturedFrom = heading.properties.get(PROPERTY_CAPTURED_FROM) ?? null;
  const capturedApp = heading.properties.get(PROPERTY_CAPTURED_APP) ?? null;
  const capturedWindow = heading.properties.get(PROPERTY_CAPTURED_WINDOW) ?? null;
  const proposedBy = heading.properties.get(PROPERTY_PROPOSED_BY) ?? null;
  const calendarUid = heading.properties.get(PROPERTY_CALENDAR_UID) ?? null;

  /*
   * An entry's first line becomes its headline, and Org keeps headline tags
   * outside the title. The user typed them as part of the line, so they have to
   * come back: dropping them here would delete the tags the next time this entry
   * is written out.
   */
  // Org's list form uses one colon between tags: `:work:idea:`.
  const tags = heading.tags.length > 0 ? ` :${heading.tags.join(':')}:` : '';
  const firstLine = `${title}${tags}`;

  return {
    id: heading.properties.get(PROPERTY_ID) ?? '',
    content: body.length > 0 ? `${firstLine}\n${body.join('\n')}` : firstLine,
    headlineLevel: heading.level,
    createdAt,
    updatedAt: heading.properties.get(PROPERTY_UPDATED) ?? createdAt,
    sourceUrl: sourceUrl === '' ? null : sourceUrl,
    capturedFrom: capturedFrom === '' ? null : capturedFrom,
    capturedApp: capturedApp === '' ? null : capturedApp,
    capturedWindow: capturedWindow === '' ? null : capturedWindow,
    proposedBy: proposedBy === '' ? null : proposedBy,
    calendarUid: calendarUid === '' ? null : calendarUid,
    properties: heading.properties,
    day: localParts(createdAt)?.day ?? '',
    planning,
  };
};

/**
 * Reads every managed entry from a bucket file.
 *
 * Headlines without a complete property drawer — date groupings, hand-written
 * notes, nested structure — are ignored but never modified.
 *
 * @param text - Full bucket file contents.
 * @returns Entries in document order.
 */
export const readJournalEntries = (text: string): readonly JournalEntry[] => {
  const document = parseOrgDocument(text);
  return document.headings.filter(isEntryHeading).map((heading) => toEntry(document, heading));
};

/**
 * Normalises captured text.
 * @param content - Raw text typed by the user.
 * @returns The trimmed, line-ending-normalised content.
 */
const normaliseContent = (content: string): string => content.replace(/\r\n?/g, '\n').trim();

/**
 * Builds a draft entry from captured text.
 * @param content - Raw text typed by the user.
 * @param options - Identifier, timestamp and source URL overrides.
 * @returns A new draft, or `null` when the text is empty after trimming.
 */
export const createJournalEntry = (
  content: string,
  options: CreateJournalEntryOptions = {},
): JournalEntryDraft | null => {
  const normalised = normaliseContent(content);
  if (normalised === '') {
    return null;
  }

  const now = options.now ?? new Date().toISOString();

  return {
    id: options.id ?? createEntryId(),
    content: normalised,
    createdAt: now,
    updatedAt: now,
    sourceUrl: options.sourceUrl ?? null,
    capturedFrom: options.capturedFrom ?? null,
    capturedApp: normaliseApplication(options.capturedApp ?? null),
    capturedWindow: normaliseWindowTitle(options.capturedWindow ?? null),
    /*
     * An id, not a name: it is what identifies the plugin, and a name can be
     * changed by editing a manifest.
     */
    proposedBy: singleLine(options.proposedBy ?? '') || null,
    /*
     * An identifier with a newline in it would break the drawer it is written
     * into, so it goes through the same single-line rule as a window title.
     */
    calendarUid: singleLine(options.calendarUid ?? '') || null,
    planning: options.planning ?? null,
  };
};

/**
 * Generates a collision-resistant identifier.
 * @returns A UUID when the host provides `crypto.randomUUID`.
 */
const createEntryId = (): string => {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi !== undefined && typeof cryptoApi.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}`;
};

/**
 * Renders an entry as Org lines at the given headline depth.
 * @param draft - Entry to render.
 * @param level - Headline depth.
 * @returns The entry's lines.
 */
const serializeEntry = (draft: JournalEntryDraft, level: number): string[] => {
  const [firstLine = '', ...body] = draft.content.split('\n');
  const prefix = '*'.repeat(level);
  const parts = localParts(draft.createdAt);
  const headline = parts === null ? firstLine : `${parts.time} ${firstLine}`;

  /*
   * A property is written only when it has a value (`ADR-0012` §1): an empty
   * one would say "this was recorded and came out blank", which is a different
   * statement from "this was not recorded at all".
   */
  const contextProperties = (
    [
      [PROPERTY_SOURCE_URL, draft.sourceUrl],
      [PROPERTY_CAPTURED_FROM, draft.capturedFrom],
      [PROPERTY_CAPTURED_APP, normaliseApplication(draft.capturedApp)],
      [PROPERTY_CAPTURED_WINDOW, normaliseWindowTitle(draft.capturedWindow)],
      [PROPERTY_PROPOSED_BY, draft.proposedBy],
      [PROPERTY_CALENDAR_UID, draft.calendarUid],
    ] as const
  )
    .map(([name, value]): readonly [string, string] | null =>
      value === null || singleLine(value) === '' ? null : [name, singleLine(value)],
    )
    .filter((entry): entry is readonly [string, string] => entry !== null)
    .map(([name, value]) => `:${name}: ${value}`);

  const properties = [
    ':PROPERTIES:',
    `:${PROPERTY_ID}: ${draft.id}`,
    `:${PROPERTY_CREATED}: ${draft.createdAt}`,
    `:${PROPERTY_UPDATED}: ${draft.updatedAt}`,
    ...contextProperties,
    ':END:',
  ];

  // Blank body lines are emitted empty rather than as indentation-only
  // whitespace, which is invisible in an editor and noisy in a diff.
  return [
    `${prefix} ${headline}`.trimEnd(),
    // Directly under the headline, before the drawer: where Org reads it.
    ...(draft.planning === null ? [] : [`${BODY_INDENT}${draft.planning}`]),
    ...properties.map((line) => `${BODY_INDENT}${line}`),
    ...body.map((line) => (line === '' ? '' : `${BODY_INDENT}${line}`)),
  ];
};

/**
 * Finds the date headline that introduces a given day.
 * @param document - Parsed document.
 * @param day - Local day, `YYYY-MM-DD`.
 * @returns The headline, or `null` when the day has no section yet.
 */
const findDateHeading = (document: OrgDocument, day: string): OrgHeading | null =>
  document.headings.find(
    (heading) =>
      !heading.hasPropertyDrawer && (DATE_HEADLINE_PATTERN.exec(heading.title)?.[1] ?? null) === day,
  ) ?? null;

/**
 * Rebuilds the file from a line array.
 * @param lines - Document lines.
 * @returns File contents terminated by a single newline.
 */
const joinLines = (lines: readonly string[]): string =>
  lines.length === 0 ? '' : `${lines.join('\n')}\n`;

/** Number of blank lines OrgDown leaves between blocks. */
const BLANK_LINE = '';

/**
 * Appends a captured entry to a bucket file.
 *
 * Daily buckets hold entries at depth 1. Coarser buckets group them under a
 * date headline at depth 1, with entries at depth 2, matching `org-journal`;
 * the section is created when the day is new.
 *
 * Every line that already exists is preserved byte for byte.
 *
 * @param text - Current file contents; empty when the file does not exist yet.
 * @param draft - Entry to write.
 * @param bucket - Bucket the file belongs to.
 * @returns The new file contents.
 */
export const appendJournalEntry = (
  text: string,
  draft: JournalEntryDraft,
  bucket: JournalBucket,
): string => {
  const document = parseOrgDocument(text);
  const lines = [...document.lines];
  const day = localParts(draft.createdAt)?.day ?? bucket.id;

  // A brand new file needs its own header; an existing one keeps whatever the
  // user put there, including a hand-written `#+TITLE:`.
  if (lines.length === 0) {
    lines.push(`#+TITLE: ${bucket.id}`, BLANK_LINE);
  }

  const dateHeading = bucket.granularity === 'daily' ? null : findDateHeading(document, day);
  if (dateHeading !== null) {
    return joinLines(
      insertBlockAt(lines, insertionIndex(document, dateHeading, draft), serializeEntry(draft, 2)),
    );
  }

  if (bucket.granularity === 'daily') {
    return joinLines(
      insertBlockAt(lines, insertionIndex(document, null, draft), serializeEntry(draft, 1)),
    );
  }

  /*
   * First capture of a new day: add the date section above the older ones, so
   * the file stays newest-first the whole way down and the reading order equals
   * the file order. Nothing is re-sorted on read, which is what makes manual
   * reordering visible.
   */
  const section = [`* ${day}`, ...serializeEntry(draft, 2)];
  const firstSection = document.headings.find((heading) => !heading.hasPropertyDrawer);
  return joinLines(insertBlockAt(lines, firstSection?.line ?? lines.length, section));
};

/**
 * Finds where a new block belongs so the section stays newest-first.
 *
 * Ordering is applied when writing, never when reading: the file order is the
 * user's order, which is what lets a manual "move up" actually change what they
 * see instead of being silently re-sorted away.
 *
 * @param document - Parsed document.
 * @param dateHeading - The day's section, or `null` for a daily bucket.
 * @param draft - Entry being written.
 * @returns The line index to insert before.
 */
const insertionIndex = (
  document: OrgDocument,
  dateHeading: OrgHeading | null,
  draft: JournalEntryDraft,
): number => {
  const sectionStart =
    dateHeading === null ? (document.headings[0]?.line ?? document.lines.length) : dateHeading.line + 1;
  const sectionEnd = dateHeading === null ? document.lines.length : dateHeading.subtreeEnd;

  const existing = document.headings.filter(
    (heading) => isEntryHeading(heading) && heading.line >= sectionStart && heading.line < sectionEnd,
  );

  // ISO 8601 UTC strings sort chronologically as plain text.
  const older = existing.find(
    (heading) => (heading.properties.get(PROPERTY_CREATED) ?? '') < draft.createdAt,
  );

  return older?.line ?? sectionEnd;
};

/**
 * Rewrites one entry's block, keeping everything the change does not name.
 *
 * The whole block is re-serialised, so both halves have to be carried through:
 * the content the caller did not pass, and the planning line it did not pass.
 * Losing the second is what made a date Emacs wrote disappear the first time
 * this application touched the entry.
 *
 * @param text - Current file contents.
 * @param id - Identifier of the entry to edit.
 * @param changes - New content, new planning line, or both.
 * @param now - Timestamp for `:UPDATED:`.
 * @returns The new file contents, unchanged when the entry is not found.
 */
const rewriteEntry = (
  text: string,
  id: string,
  changes: { readonly content?: string; readonly planning?: string | null },
  now: string,
): string => {
  const normalised = changes.content === undefined ? null : normaliseContent(changes.content);
  if (normalised === '') {
    return text;
  }

  const document = parseOrgDocument(text);
  const heading = document.headings.find(
    (candidate) => isEntryHeading(candidate) && candidate.properties.get(PROPERTY_ID) === id,
  );
  if (heading === undefined) {
    return text;
  }

  const entry = toEntry(document, heading);
  const replacement = serializeEntry(
    {
      id: entry.id,
      content: normalised ?? entry.content,
      createdAt: entry.createdAt,
      updatedAt: now,
      sourceUrl: entry.sourceUrl,
      capturedFrom: entry.capturedFrom,
      capturedApp: entry.capturedApp,
      capturedWindow: entry.capturedWindow,
      proposedBy: entry.proposedBy,
      calendarUid: entry.calendarUid,
      planning:
        changes.planning === undefined
          ? entry.planning
          : (changes.planning === null ? null : changes.planning.trim() || null),
    },
    heading.level,
  );
  const lines = [
    ...document.lines.slice(0, heading.line),
    ...replacement,
    ...document.lines.slice(heading.subtreeEnd),
  ];
  return joinLines(lines);
};

/**
 * Replaces an entry's content in place.
 *
 * @param text - Current file contents.
 * @param id - Identifier of the entry to edit.
 * @param content - Replacement content.
 * @param now - Timestamp for `:UPDATED:`; defaults to the current time.
 * @returns The new file contents, unchanged when the entry is not found.
 */
export const updateJournalEntry = (
  text: string,
  id: string,
  content: string,
  now: string = new Date().toISOString(),
): string => rewriteEntry(text, id, { content }, now);

/**
 * Replaces the planning line under an entry's headline (`F-TPM-001`).
 *
 * The planning line is where Org keeps `SCHEDULED:`, `DEADLINE:` and `CLOSED:`,
 * and writing it here — rather than in the entry's content — is what keeps the
 * file readable by Emacs: Org only looks at the line directly after a headline.
 *
 * @param text - Current file contents.
 * @param id - Identifier of the entry to date.
 * @param planning - The line to write, or `null` to remove it.
 * @param now - Timestamp for `:UPDATED:`; defaults to the current time.
 * @returns The new file contents, unchanged when the entry is not found.
 */
export const setJournalEntryPlanning = (
  text: string,
  id: string,
  planning: string | null,
  now: string = new Date().toISOString(),
): string => rewriteEntry(text, id, { planning }, now);

/**
 * Removes an entry and its subtree.
 * @param text - Current file contents.
 * @param id - Identifier of the entry to delete.
 * @returns The new file contents, unchanged when the entry is not found.
 */
export const removeJournalEntry = (text: string, id: string): string => {
  const document = parseOrgDocument(text);
  const heading = document.headings.find(
    (candidate) => isEntryHeading(candidate) && candidate.properties.get(PROPERTY_ID) === id,
  );
  if (heading === undefined) {
    return text;
  }

  const lines = [
    ...document.lines.slice(0, heading.line),
    ...document.lines.slice(heading.subtreeEnd),
  ];
  while (lines.length > 0 && lines[lines.length - 1] === BLANK_LINE) {
    lines.pop();
  }
  return joinLines(lines);
};

/**
 * Resolves the bucket a draft belongs to.
 * @param draft - Entry being written.
 * @param granularity - Workspace journal granularity.
 * @returns The bucket for the entry's capture time.
 */
export const bucketForEntry = (
  draft: JournalEntryDraft,
  granularity: JournalGranularity,
): JournalBucket => resolveJournalBucket(new Date(draft.createdAt), granularity);

/**
 * Moves an entry past its neighbouring sibling.
 *
 * Siblings are the entries under the same parent heading, so entries never
 * cross a date section: reordering is a within-day action, and the day a capture
 * belongs to is a fact about it, not a display detail.
 *
 * @param text - Current file contents.
 * @param id - Identifier of the entry to move.
 * @param direction - Direction to move.
 * @returns The new file contents, unchanged at the boundary or for an unknown id.
 */
export const moveJournalEntry = (
  text: string,
  id: string,
  direction: 'up' | 'down',
): string => {
  const document = parseOrgDocument(text);
  const heading = document.headings.find(
    (candidate) => isEntryHeading(candidate) && candidate.properties.get(PROPERTY_ID) === id,
  );
  if (heading === undefined) {
    return text;
  }

  // The nearest preceding heading of a shallower level bounds the sibling set.
  const parent =
    [...document.headings]
      .reverse()
      .find((candidate) => candidate.line < heading.line && candidate.level < heading.level) ??
    null;
  const lowerBound = parent === null ? 0 : parent.line;
  const upperBound = parent === null ? document.lines.length : parent.subtreeEnd;

  const siblings = document.headings.filter(
    (candidate) =>
      candidate.level === heading.level &&
      candidate.line > lowerBound &&
      candidate.line < upperBound,
  );
  const position = siblings.indexOf(heading);
  const neighbour =
    position < 0 ? undefined : siblings[direction === 'up' ? position - 1 : position + 1];
  if (neighbour === undefined) {
    return text;
  }

  const [first, second] =
    direction === 'up' ? [neighbour, heading] : [heading, neighbour];

  return joinLines([
    ...document.lines.slice(0, first.line),
    ...document.lines.slice(second.line, second.subtreeEnd),
    ...document.lines.slice(first.line, first.subtreeEnd),
    ...document.lines.slice(second.subtreeEnd),
  ]);
};
