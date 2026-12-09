/**
 * Clocks, recorded time and the calendar's appointment source.
 *
 * A clock is not stored: it is a `CLOCK:` line in the text (`ADR-0028`), so an
 * interval Emacs recorded is on the same footing as one recorded here. Reading
 * and moving one therefore reads and edits the file that holds it.
 */

import {
  JOURNAL_DIRECTORY,
  discardClock,
  extractTasks,
  notePath,
  parseNoteFile,
  parseOrgDocument,
  readClockIntervals,
  readJournalEntries,
  readStamps,
  readTodoKeywords,
  replaceNoteBody,
  toJournalBucketsDescending,
  updateJournalEntry,
  writeClockInterval,
  type TodoKeywordSet,
} from '@orgdown/orgdown-core';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { timeByTag, type DocumentTime } from '../model/time-by-tag';
import type {
  ClockRef,
  JournalRepository,
  WorkspaceClockRecord,
  WorkspaceStampRecord,
} from './journal-types';
import { tagTokensOfDocument } from './journal-snapshot';
import type { JournalContext } from './journal-context';

/**
 * How many tags the time report shows.
 *
 * A sidebar list, not a spreadsheet: past a dozen rows the answer to "where did
 * this month go" is no longer readable at a glance, and the tags below the cut
 * are the ones that got a few minutes each.
 */
const TIME_BY_TAG_LIMIT = 12;

/**
 * Finds the same heading in a text whose line numbers have shifted.
 *
 * Used when a clock moves from one task to another **inside one document**: the
 * removal has already moved the target's line, and a line number is not a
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
 * Builds the clock and calendar commands.
 * @param context - The repository's shared state.
 * @returns Interval records, time by tag, moving a clock and appointment stamps.
 */
export const createClockCommands = (
  context: JournalContext,
): Pick<
  JournalRepository,
  'moveClock' | 'clockRecords' | 'clockByTag' | 'calendarStamps'
> => {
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
      const file = await context.storage.readText(path);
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

    const buckets = toJournalBucketsDescending(
      await context.storage.list(JOURNAL_DIRECTORY),
      context.granularity,
    );
    for (const bucket of buckets) {
      const text = await context.readBucketText(bucket);
      const entry = readJournalEntries(text).find((candidate) => candidate.id === ref.id);
      if (entry !== undefined) {
        return {
          path: bucket.path,
          text: entry.content,
          keywords: readTodoKeywords(text),
          fileFor: (next) => updateJournalEntry(text, entry.id, next, context.now()),
        };
      }
    }
    return null;
  };

  return {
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
      return context.writeAllWithHistory(writes);
    },

    clockRecords: async (range, options): Promise<readonly WorkspaceClockRecord[]> => {
      const { documents } = await context.readSnapshot();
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
      const { documents } = await context.readSnapshot();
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

    calendarStamps: async (range): Promise<readonly WorkspaceStampRecord[]> => {
      const { documents } = await context.readSnapshot();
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
  };
};
