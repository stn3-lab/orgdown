/**
 * Note file format (`F-OE-005`).
 *
 * A note is an ordinary Org document: a `#+TITLE:` and a body. Nothing about it
 * is application-specific, so the file opens and reads correctly in Emacs, and
 * the title exists once rather than being duplicated in a database.
 */

import { parseNotePath } from './paths.ts';
import { toggleCheckboxOnLine } from '../org/edit.ts';
import { readTodoKeywords } from '../org/keywords.ts';
import { rescheduleTask } from '../org/repeat.ts';
import { setTaskState, toggleTaskKeyword, type TaskState } from '../org/tasks.ts';

/** The states an output can be in (`ADR-0027`). */
export type NoteStatus = 'draft' | 'shaping' | 'published';

/** Every status, in the order a document moves through them. */
export const NOTE_STATUSES: readonly NoteStatus[] = ['draft', 'shaping', 'published'];

/** A standalone note. */
export interface Note {
  /** Slug taken from the file name. */
  readonly slug: string;
  /** Title from `#+TITLE:`, or the slug when the file has none. */
  readonly title: string;
  /** Everything after the title line, trimmed. */
  readonly body: string;
  /**
   * How far along the document is, from `#+STATUS:`.
   *
   * `null` means the file does not say — which is not the same as "draft": a
   * note written before this existed has no state, and inventing one would be a
   * claim about somebody's material (`ADR-0027`).
   */
  readonly status: NoteStatus | null;
  /** Who the document is for, from `#+AUDIENCE:`, when the file says. */
  readonly audience: string | null;
  /**
   * The other names the note answers to, from `#+ALIASES:` (`ADR-0196`).
   *
   * `[]` when the file says nothing, which is every note written before this
   * existed — and an alias is a *claim*, so an empty list and a list that
   * happens not to match are different things only to the resolver.
   */
  readonly aliases: readonly string[];
  /**
   * The day this note asks to be looked at again, from `#+REVIEW:` (`ADR-0213`).
   *
   * A local `YYYY-MM-DD`, or `null` when the file says nothing or says something
   * that is not a day. Nothing tracks whether it was read: what was asked for is
   * a day to be shown, and the file is where the asking lives (`ADR-0002`).
   */
  readonly review: string | null;
  /**
   * The output a document is a workbench for, from `#+OUTPUT:` (`ADR-0132`).
   *
   * A board holds the references and names the thing they are for; this is that
   * name — the output's title, which the workspace already turns into a file.
   * `null` means the file does not say, which is every note that is not a board
   * and every board nobody has aimed yet.
   */
  readonly output: string | null;
  /**
   * What produces that output, from `#+OUTPUT_BY:` (`ADR-0141`).
   *
   * A plugin's id, or `null` — and `null` is not "nothing produces it": it means
   * the output is **the note the name resolves to**, written by the agent pass
   * the workbench has offered since `ADR-0130`. A plugin id means the output is
   * something that plugin makes, and the board offers that instead.
   */
  readonly outputBy: string | null;
}

/** Matches the title keyword, case-insensitively as Org does. */
const TITLE_PATTERN = /^#\+TITLE:\s?(.*)$/i;

/**
 * The keywords this module owns in a note's preamble (`ADR-0027`, `ADR-0132`).
 *
 * Deliberately narrow. Every other `#+` line — `#+TODO:`, `#+FILETAGS:`, a
 * `#+BEGIN_SRC` block — is content by `ADR-0024`'s reckoning: the task list
 * reads keywords out of the body it was given, so moving a line between header
 * and body here would silently change which tasks exist.
 */
const PREAMBLE_KEYWORD_LINE = /^#\+(?:STATUS|AUDIENCE|OUTPUT|OUTPUT_BY|ALIASES):/i;

/** Matches the status keyword, case-insensitively as Org does. */
const STATUS_PATTERN = /^#\+STATUS:\s?(.*)$/i;

/** Matches the audience keyword, case-insensitively as Org does. */
const AUDIENCE_PATTERN = /^#\+AUDIENCE:\s?(.*)$/i;

/** Matches the workbench's output keyword, case-insensitively as Org does. */
const OUTPUT_PATTERN = /^#\+OUTPUT:\s?(.*)$/i;

/** Matches the workbench's producer keyword, case-insensitively as Org does. */
const OUTPUT_BY_PATTERN = /^#\+OUTPUT_BY:\s?(.*)$/i;

/**
 * Matches the other names a note answers to (`F-OE-009` US4, `ADR-0196`).
 *
 * **Org has no such keyword** — measured on Org 9.8.7, nothing in it reads
 * `#+ALIASES:` — so this application is using Org's own extension point, the
 * same way it does for `#+STATUS:`, `#+AUDIENCE:` and `#+OUTPUT_BY:`. A file
 * that carries it is still a perfectly ordinary Org file, and Emacs ignores the
 * line.
 */
const ALIASES_PATTERN = /^#\+ALIASES:\s?(.*)$/i;

/** Longest audience kept: a line, not a document. */
const AUDIENCE_LIMIT = 60;

/** Longest output name kept: a title, not a sentence. */
const OUTPUT_LIMIT = 120;

/** Longest alias kept: a name, not a sentence. */
const ALIAS_LIMIT = 60;

/** How many aliases one note may answer to. */
const ALIAS_LIMIT_COUNT = 12;

/**
 * Reads a keyword's value out of a note.
 * @param text - File contents.
 * @param pattern - Pattern for the keyword, capturing its value.
 * @returns The trimmed value, or `null` when the file does not say.
 */
const readKeyword = (text: string, pattern: RegExp): string | null => {
  for (const line of text.split('\n')) {
    const match = pattern.exec(line);
    if (match !== null) {
      const value = (match[1] ?? '').trim();
      return value === '' ? null : value;
    }
  }
  return null;
};

/** Matches the day a note asks to be looked at again (`ADR-0213`). */
const REVIEW_PATTERN = /^#\+REVIEW:\s?(.*)$/i;

/** A local day, `YYYY-MM-DD`, and nothing else. */
const REVIEW_DAY = /^\d{4}-\d{2}-\d{2}$/u;

/**
 * The day a note asks to be looked at again (`F-LR-003` US3.1, `ADR-0213`).
 *
 * One line the author writes, in the shape this application already uses for
 * note-level metadata (`#+STATUS:`, `#+AUDIENCE:`, `#+ALIASES:`): Org has no
 * review date, and this is the extension point, so a file with the line is still
 * an ordinary Org file everywhere else.
 *
 * **A day, not a timestamp and not "in three weeks".** Org's own repeaters live
 * on planning lines and mean "when to do it", which is a task's question; a
 * review date is about a document, and a value that has to be *computed* would
 * change meaning as time passes without anybody editing it.
 *
 * Junk is refused rather than guessed: a date this application cannot read is
 * one it will not put in front of somebody, and the line stays where it is.
 *
 * @param text - File contents.
 * @returns The day as written, or `null`.
 */
export const readNoteReview = (text: string): string | null => {
  const value = readKeyword(text, REVIEW_PATTERN);
  return value !== null && REVIEW_DAY.test(value) ? value : null;
};

/** Whether a value names a status. */
const isNoteStatus = (value: string): value is NoteStatus =>
  (NOTE_STATUSES as readonly string[]).includes(value);

/**
 * Reads how far along a document is.
 * @param text - File contents.
 * @returns The status, or `null` when the file does not declare one.
 */
export const readNoteStatus = (text: string): NoteStatus | null => {
  const value = readKeyword(text, STATUS_PATTERN);
  return value !== null && isNoteStatus(value) ? value : null;
};

/**
 * Reads who a document is for.
 * @param text - File contents.
 * @returns The audience, or `null` when the file does not say.
 */
export const readNoteAudience = (text: string): string | null =>
  readKeyword(text, AUDIENCE_PATTERN);

/**
 * The other names a note answers to (`F-OE-009` US4, `AC-OE-009.5`).
 *
 * One keyword, comma-separated — the shape a person writing a list of names
 * reaches for, and the one Notion and Obsidian taught everybody. Both commas are
 * accepted, because a Chinese keyboard produces `，` and a name list is not the
 * place to be strict about which one somebody typed.
 *
 * What is **not** done here is as much the rule as what is: nothing is matched
 * against anything. Whether a name is ambiguous, and what a link does with it,
 * is the resolver's question (`resolveNoteSlug`), so this stays a reader.
 *
 * @param text - File contents.
 * @returns The names, in the order the file lists them, without duplicates.
 */
export const readNoteAliases = (text: string): readonly string[] => {
  const value = readKeyword(text, ALIASES_PATTERN);
  if (value === null) {
    return [];
  }

  const seen = new Set<string>();
  const aliases: string[] = [];
  for (const part of value.split(/[,，]/u)) {
    const name = part.trim().slice(0, ALIAS_LIMIT);
    const key = name.toLowerCase();
    if (name !== '' && !seen.has(key)) {
      seen.add(key);
      aliases.push(name);
    }
    if (aliases.length === ALIAS_LIMIT_COUNT) {
      break;
    }
  }
  return aliases;
};

/**
 * Reads the output a document is a workbench for.
 * @param text - File contents.
 * @returns The output's title, or `null` when the file does not name one.
 */
export const readNoteOutput = (text: string): string | null => readKeyword(text, OUTPUT_PATTERN);

/**
 * Reads what produces a board's output.
 * @param text - File contents.
 * @returns The plugin id, or `null` when the file does not say.
 */
export const readNoteOutputBy = (text: string): string | null => readKeyword(text, OUTPUT_BY_PATTERN);

/**
 * Finds where a preamble keyword belongs.
 *
 * After the title when the file has one, and after the keywords it should
 * follow — so a file gains `#+TITLE:`, `#+STATUS:`, `#+AUDIENCE:` in that
 * order. A file with none of them gets the keyword at the very top, which is
 * still its preamble: `scanNote` reads leading `#+` lines as header whatever
 * they say.
 *
 * @param lines - File contents split into lines.
 * @param follows - Patterns for the keywords this one should come after.
 * @returns The index the new line belongs at.
 */
const preambleInsertionIndex = (lines: readonly string[], follows: readonly RegExp[]): number => {
  let anchor = lines.findIndex((line) => TITLE_PATTERN.test(line));
  for (const pattern of follows) {
    const found = lines.findIndex((line) => pattern.test(line));
    if (found > anchor) {
      anchor = found;
    }
  }
  return anchor + 1;
};

/**
 * Writes, replaces or removes one preamble keyword.
 *
 * One writer for both keywords, so the two cannot disagree about where a
 * preamble line goes or what removing one leaves behind. Everything else in the
 * file is copied verbatim — a note is the user's file, and this only owns the
 * line it was asked to change.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param pattern - Pattern for the keyword being written.
 * @param key - Keyword name, as it is spelled in the file.
 * @param value - Value to write, or `null` to remove the keyword.
 * @param follows - Patterns for the keywords this one should come after.
 * @returns The new file contents, or `null` when the path is not a note.
 */
const writePreambleKeyword = (
  text: string,
  path: string,
  pattern: RegExp,
  key: string,
  value: string | null,
  follows: readonly RegExp[],
): string | null => {
  if (parseNotePath(path) === null) {
    return null;
  }

  const lines = text.split('\n');
  const existing = lines.findIndex((line) => pattern.test(line));

  if (existing !== -1) {
    if (value !== null) {
      const next = [...lines];
      next[existing] = `#+${key}: ${value}`;
      return next.join('\n');
    }

    // Removing the only keyword between the title and the body would leave two
    // blank lines where there was one, so one of them goes with it.
    const next = [...lines];
    next.splice(existing, 1);
    if (next[existing] === '' && next[existing - 1] === '') {
      next.splice(existing, 1);
    }
    return next.join('\n');
  }

  if (value === null) {
    return text;
  }

  const next = [...lines];
  next.splice(preambleInsertionIndex(lines, follows), 0, `#+${key}: ${value}`);
  return next.join('\n');
};

/**
 * Writes how far along a document is.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param status - Status to write, or `null` to remove it.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const setNoteStatus = (
  text: string,
  path: string,
  status: NoteStatus | null,
): string | null => writePreambleKeyword(text, path, STATUS_PATTERN, 'STATUS', status, []);

/**
 * Writes who a document is for.
 *
 * The value is folded onto one line and capped, because it is a reminder rather
 * than a document: a paragraph in a preamble is a paragraph nobody reads.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param audience - Audience to write, or `null` to remove it.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const setNoteAudience = (
  text: string,
  path: string,
  audience: string | null,
): string | null => {
  const single = audience === null ? null : audience.replace(/\s+/g, ' ').trim();
  const value =
    single === null || single === ''
      ? null
      : single.length <= AUDIENCE_LIMIT
        ? single
        : `${single.slice(0, AUDIENCE_LIMIT - 1)}…`;

  return writePreambleKeyword(text, path, AUDIENCE_PATTERN, 'AUDIENCE', value, [STATUS_PATTERN]);
};

/**
 * Writes the other names a note answers to (`ADR-0196`).
 *
 * The list is folded onto one line and deduplicated the way
 * {@link readNoteAliases} reads it back, so a note saved and re-read says what
 * was written: an empty list **removes** the keyword rather than leaving
 * `#+ALIASES:` with nothing after it.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param aliases - Names to write, in order; `[]` removes the keyword.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const setNoteAliases = (
  text: string,
  path: string,
  aliases: readonly string[],
): string | null => {
  const cleaned = aliases
    .map((alias) => alias.replace(/\s+/g, ' ').trim().slice(0, ALIAS_LIMIT))
    .filter((alias) => alias !== '');
  // Written through the reader's own rule: what is stored is what will be read.
  const value = cleaned.length === 0 ? null : readNoteAliases(`#+ALIASES: ${cleaned.join(', ')}`).join(', ');

  return writePreambleKeyword(text, path, ALIASES_PATTERN, 'ALIASES', value === '' ? null : value, [
    STATUS_PATTERN,
    AUDIENCE_PATTERN,
    OUTPUT_PATTERN,
    OUTPUT_BY_PATTERN,
  ]);
};

/**
 * Writes the output a board is for (`ADR-0132`).
 *
 * The value is the output's **title**, folded onto one line and capped: the
 * workspace resolves a title to a file already (`noteSlug`), and a title is what
 * a person writing this line in Emacs would type.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param output - Output title to write, or `null` to remove the keyword.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const setNoteOutput = (
  text: string,
  path: string,
  output: string | null,
): string | null => {
  const single = output === null ? null : output.replace(/\s+/g, ' ').trim();
  const value =
    single === null || single === ''
      ? null
      : single.length <= OUTPUT_LIMIT
        ? single
        : `${single.slice(0, OUTPUT_LIMIT - 1)}…`;

  return writePreambleKeyword(text, path, OUTPUT_PATTERN, 'OUTPUT', value, [
    STATUS_PATTERN,
    AUDIENCE_PATTERN,
  ]);
};

/**
 * Writes what produces a board's output (`ADR-0141`).
 *
 * One word: a plugin's id, which is what the app is handed when it runs it. A
 * producer that is not installed is still written — it is a name in a file, and
 * a board that refuses to remember `word-count` because the plugin is not
 * installed yet would lose the user's decision the moment they uninstall it.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param producer - Plugin id to write, or `null` to remove the line.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const setNoteOutputBy = (
  text: string,
  path: string,
  producer: string | null,
): string | null => {
  const single = producer === null ? null : producer.replace(/\s+/g, ' ').trim();
  const value = single === null || single === '' ? null : single;

  return writePreambleKeyword(text, path, OUTPUT_BY_PATTERN, 'OUTPUT_BY', value, [
    STATUS_PATTERN,
    AUDIENCE_PATTERN,
    OUTPUT_PATTERN,
  ]);
};

/**
   * Finds where a note's header ends and its body begins.
   *
   * The header is the title, the other keyword lines (the application writes
   * `#+STATUS:` and `#+AUDIENCE:` there, `ADR-0027`) and the blank lines between
   * them: a keyword is the file's, not the editor's, so it must not appear in
   * the text the editor owns and rewrites. Block delimiters are content and end
   * the header.
   *
   * Shared by reading and writing, so the two cannot disagree about which lines
   * belong to the user's header — a note is written by hand as often as it is
   * written here.
 *
 * @param lines - File contents split into lines.
 * @returns The title, and the index of the first body line. The body starts at
 *   `0` for a file with no title, because then the whole file is the body.
 */
const scanNote = (lines: readonly string[]): { title: string | null; bodyStart: number } => {
  for (const [index, line] of lines.entries()) {
    const match = TITLE_PATTERN.exec(line);
    if (match !== null) {
      /*
       * The keywords and blank lines after the title belong to the header:
       * leaving them there keeps a rewrite from reflowing a file the user laid
       * out, and keeps `#+STATUS:` out of the body the editor shows.
       */
      let bodyStart = index + 1;
      while (
        bodyStart < lines.length &&
        (lines[bodyStart].trim() === '' || PREAMBLE_KEYWORD_LINE.test(lines[bodyStart]))
      ) {
        bodyStart += 1;
      }
      return { title: match[1].trim(), bodyStart };
    }
    if (line.trim() !== '' && !line.startsWith('#+')) {
      // A body before any keyword: treat the file as title-less.
      break;
    }
  }

  return { title: null, bodyStart: 0 };
};

/**
 * The body of a note, as a task list reads it.
 *
 * Keywords are read from here rather than from the whole file, because the body
 * is the text tasks are found in. A declaration the reader cannot see is one
 * the writer must not act on, or a task would be counted as open by one half of
 * the application and written as something else by the other.
 *
 * @param lines - File contents split into lines.
 * @param bodyStart - Index of the first body line.
 * @returns The body as one string.
 */
const bodyOf = (lines: readonly string[], bodyStart: number): string =>
  lines.slice(bodyStart).join('\n');

/**
 * Parses a note file.
 * @param path - Workspace-relative path.
 * @param text - File contents.
 * @returns The note, or `null` when the path is not a note.
 */
export const parseNoteFile = (path: string, text: string): Note | null => {
  const slug = parseNotePath(path);
  if (slug === null) {
    return null;
  }

  const lines = text.split('\n');
  const { title, bodyStart } = scanNote(lines);

  return {
    slug,
    title: title === null || title === '' ? slug : title,
    body: lines.slice(bodyStart).join('\n').trim(),
    status: readNoteStatus(text),
    audience: readNoteAudience(text),
    aliases: readNoteAliases(text),
    review: readNoteReview(text),
    output: readNoteOutput(text),
    outputBy: readNoteOutputBy(text),
  };
};

/**
 * Replaces a note's body, leaving its header byte for byte.
 *
 * This is the note-side equivalent of the journal's line-range edits: the
 * editor owns the body, and the header above it — the title line and the blank
 * lines the user left after it — is copied verbatim, so a rewrite cannot reflow
 * a file they laid out. A file with no title does not acquire one, because
 * inventing a line the user never wrote is a surprise, not a feature.
 *
 * The body is replaced wholesale, so a caller passes what the editor holds:
 * keywords below the title are body, and are the editor's to show and change
 * until a properties interface exists to take them over.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param body - New body.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const replaceNoteBody = (text: string, path: string, body: string): string | null => {
  if (parseNotePath(path) === null) {
    return null;
  }

  const lines = text.split('\n');
  const { bodyStart } = scanNote(lines);
  const trimmed = body.trim();
  const next = [
    ...lines.slice(0, bodyStart),
    ...(trimmed === '' ? [] : trimmed.split('\n')),
  ]
    .join('\n')
    .trimEnd();

  return next === '' ? '' : `${next}\n`;
};

/**
 * Writes a note's title into its file.
 *
 * Renaming is a title change — the file name follows the title, not the other
 * way round — so this edits that one line and leaves the rest of the file
 * alone. A hand-written note with no title line gains one, because that is
 * exactly what the user asked for; anything else above the body stays put.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param title - New title.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const setNoteTitle = (text: string, path: string, title: string): string | null => {
  if (parseNotePath(path) === null) {
    return null;
  }

  const lines = text.split('\n');
  const titleIndex = lines.findIndex((line) => TITLE_PATTERN.test(line));
  const titleLine = `#+TITLE: ${title}`;

  if (titleIndex >= 0) {
    lines[titleIndex] = titleLine;
    return lines.join('\n');
  }

  const body = text.trim();
  return body === '' ? `${titleLine}\n` : `${titleLine}\n\n${body}\n`;
};

/**
 * Toggles a checkbox in a note's body (`F-TPM-001`).
 *
 * The index counts from the first line of the body — what the editor shows —
 * and is mapped through the same scan that reads the file, so a title, a blank
 * line or a drawer above the body cannot shift the wrong line. Only the state
 * character changes, exactly as it does in the journal.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param bodyLineIndex - Zero-based line index within the body.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const toggleNoteCheckboxOnLine = (
  text: string,
  path: string,
  bodyLineIndex: number,
): string | null => {
  if (parseNotePath(path) === null) {
    return null;
  }

  const { bodyStart } = scanNote(text.split('\n'));
  return toggleCheckboxOnLine(text, bodyStart + bodyLineIndex);
};

/**
 * Switches a headline task in a note between TODO and DONE.
 *
 * The sibling of {@link toggleNoteCheckboxOnLine}: a note can hold either
 * shape, and the caller knows which one it found. The body offset is applied
 * here, because the line index a task list carries is relative to the body
 * while the file starts with a title.
 *
 * @param text - Full file contents.
 * @param path - Note path, validated so a stray call cannot edit something else.
 * @param bodyLineIndex - Zero-based line index within the body.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const toggleNoteTaskKeyword = (
  text: string,
  path: string,
  bodyLineIndex: number,
): string | null => {
  if (parseNotePath(path) === null) {
    return null;
  }

  const lines = text.split('\n');
  const { bodyStart } = scanNote(lines);
  return toggleTaskKeyword(text, bodyStart + bodyLineIndex, readTodoKeywords(bodyOf(lines, bodyStart)));
};

/**
 * Puts a task in a note into one of the three board states (`F-TPM-003`).
 *
 * The writing half of the state a task list shows, with the same body offset as
 * the toggles above: a checkbox changes one character, a headline changes its
 * keyword, and a document that never declared a second open keyword is left as
 * it was rather than being handed one Org would not recognise.
 *
 * @param text - Full file contents.
 * @param path - Note path, validated so a stray call cannot edit something else.
 * @param bodyLineIndex - Zero-based line index within the body.
 * @param state - State to write.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const setNoteTaskState = (
  text: string,
  path: string,
  bodyLineIndex: number,
  state: TaskState,
): string | null => {
  if (parseNotePath(path) === null) {
    return null;
  }

  const lines = text.split('\n');
  const { bodyStart } = scanNote(lines);
  return setTaskState(
    text,
    bodyStart + bodyLineIndex,
    state,
    readTodoKeywords(bodyOf(lines, bodyStart)),
  );
};

/**
 * Moves a repeating task in a note on to its next occurrence (`F-TPM-005`).
 *
 * The sibling of the two toggles above, with the same body offset: a task list
 * counts lines from the body, a file starts with a title, and only this module
 * knows where the difference is. Only the day inside the planning timestamp
 * changes.
 *
 * @param text - Current file contents.
 * @param path - Workspace-relative path, used to confirm it is a note.
 * @param bodyLineIndex - Zero-based line index of the headline within the body.
 * @param today - Local day, `YYYY-MM-DD`, that `++`/`.+` count from.
 * @returns The new file contents, or `null` when the path is not a note.
 */
export const rescheduleNoteTask = (
  text: string,
  path: string,
  bodyLineIndex: number,
  today: string,
): string | null => {
  if (parseNotePath(path) === null) {
    return null;
  }

  const { bodyStart } = scanNote(text.split('\n'));
  return rescheduleTask(text, bodyStart + bodyLineIndex, today);
};

/**
 * Renders a note.
 *
 * A note the application creates starts as a draft (`ADR-0027`), so the status
 * is written here rather than by each caller: one place decides what a new file
 * looks like.
 *
 * @param note - Title, body, and the status to open with.
 * @returns File contents terminated by a single newline.
 */
export const serializeNote = (
  note: Pick<Note, 'title' | 'body'> & { readonly status?: NoteStatus | null },
): string => {
  const body = note.body.trim();
  const head = [
    `#+TITLE: ${note.title}`,
    ...(note.status === undefined || note.status === null ? [] : [`#+STATUS: ${note.status}`]),
  ].join('\n');

  return body === '' ? `${head}\n` : `${head}\n\n${body}\n`;
};
