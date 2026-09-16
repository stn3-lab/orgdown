import { useCallback, useMemo, useState } from 'react';
import { useInterval, useMemoizedFn, useRequest } from 'ahooks';
import {
  clockIn,
  clockOut,
  closeClockAt,
  discardClock,
  splitClockInterval,
  taskClockIntervals,
  writeClockInterval,
} from '@orgdown/orgdown-core';
import type { OrgClockInterval, ReferenceKind } from '@orgdown/orgdown-core';
import type { ActivitySegment } from '@orgdown/orgdown-core';
import { useJournalRepository, useNoteRepository, useWorkspaceRevision } from '@/app/providers/use-workspace-repositories';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  dismissRecordedSegment,
  readRecordedActivity,
  unaccountedSegments,
} from '@/shared/lib/activity/recorded-activity';
import { addDays } from '@/shared/lib/date/day-arithmetic';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import type {
  WorkspaceClock,
  WorkspaceTask,
} from '@/entities/journal-entry/api/journal-repository';

/** How often the interface re-reads a running clock's elapsed time. */
const TICK_MS = 20_000;

/** Which document a write is aimed at. */
interface ClockTarget {
  readonly kind: ReferenceKind;
  readonly id: string;
}

/** Time tracking, as the interface uses it. */
export interface TimeTracking {
  /** The clock running anywhere in the workspace, or `null`. */
  readonly running: WorkspaceClock | null;
  /** Minutes recorded per task; a task with none is absent. */
  readonly totals: ReadonlyMap<string, number>;
  /**
   * Minutes recorded by each headline's whole subtree — Org's `CLOCKSUM`
   * (`ADR-0189`); a headline whose children recorded nothing is absent.
   *
   * Kept apart from {@link totals} rather than merged: one number answers "this
   * line", the other "everything under this line", and a reader who is shown
   * only one of them will believe it is the other.
   */
  readonly subtreeTotals: ReadonlyMap<string, number>;
  /** Minutes the running clock has been going, `0` when nothing runs. */
  readonly elapsedMinutes: number;
  /** Whether a write is in flight. */
  readonly isBusy: boolean;
  /** Starts a clock, stopping whatever else was running (`ADR-0028`). */
  readonly start: (task: WorkspaceTask) => Promise<void>;
  /** Stops the running clock. */
  readonly stop: () => Promise<void>;
  /** Closes a clock that was left running, at the moment the user named. */
  readonly closeAt: (at: Date) => Promise<void>;
  /** Throws away a clock that was left running by mistake. */
  readonly discard: () => Promise<void>;
  /**
   * Every clock recorded against one task, oldest first.
   *
   * Read when it is asked for rather than carried in the list: a page that
   * loaded every interval of every task to draw a list of totals would pay for
   * the report nobody opened (`F-TPM-007` AC2.1).
   */
  readonly intervalsOf: (task: WorkspaceTask) => Promise<readonly OrgClockInterval[]>;
  /** Corrects one recorded interval to the times the user names. */
  readonly correct: (
    task: WorkspaceTask,
    clockLine: number,
    start: Date,
    end: Date,
  ) => Promise<void>;
  /**
   * Records an interval the user remembered afterwards (`ADR-0147`).
   *
   * The writer has taken a `null` clock line since `ADR-0028` — it adds a line
   * instead of correcting one — and until now nothing in the interface reached
   * that half: forgetting to start a clock meant opening the file in Emacs.
   */
  readonly add: (task: WorkspaceTask, start: Date, end: Date) => Promise<void>;
  /** Removes one recorded interval. */
  readonly remove: (task: WorkspaceTask, clockLine: number) => Promise<void>;
  /**
   * Files a recorded interval under another task (`ADR-0182`).
   *
   * The mistake a clock makes is being started on the wrong thing, and the fix
   * is one gesture: the line leaves one document and lands in the other, as a
   * single step in the undo history.
   *
   * @param task - The task it is recorded under now.
   * @param clockLine - The interval, in that document's own coordinates.
   * @param target - Where it should be recorded.
   * @returns Whether anything was written.
   */
  readonly move: (
    task: WorkspaceTask,
    clockLine: number,
    target: WorkspaceTask,
  ) => Promise<boolean>;
  /**
   * Splits one recorded interval into two, at the moment the work broke
   * (`ADR-0183`).
   *
   * One sitting is not always one thing, and a single line attributes the whole
   * of it to whichever task is on top. The two halves replace the line where it
   * was, so the logbook still reads in the order the work happened.
   *
   * @param task - The task the interval is recorded under.
   * @param clockLine - The interval, in that document's own coordinates.
   * @param middle - When the first piece ended and the second began.
   */
  readonly split: (task: WorkspaceTask, clockLine: number, middle: Date) => Promise<void>;
  /**
   * The stretches the machine recorded today that no clock accounts for yet
   * (`ADR-0152`).
   *
   * Raw material, not a record: nothing here is in a file of the user's until
   * they confirm it, and a stretch a `CLOCK:` line already covers is not
   * offered again.
   */
  readonly recorded: readonly ActivitySegment[];
  /** Whether the shell has written a raw record for today at all. */
  readonly hasRecordedDay: boolean;
  /** Sets one stretch aside, for good. */
  readonly dismissRecorded: (key: string) => Promise<void>;
  /** Re-reads today's record, after a clock was written. */
  readonly refreshRecorded: () => void;
}

/**
 * Reads and writes the workspace's clocks.
 *
 * Everything it answers is derived from the files, so there is no clock state to
 * keep in step (`ADR-0028`): "which task am I on" is a `CLOCK:` line with no end,
 * and the totals are those lines added up. The only thing this hook holds is the
 * page's own bookkeeping — what is loading, and what it is writing.
 *
 * @returns The running clock, per-task totals, and the four writes.
 */
export const useTimeTracking = (): TimeTracking => {
  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
  const revision = useWorkspaceRevision();
  const { storage } = useWorkspace();
  const [isBusy, setIsBusy] = useState(false);
  /**
   * The moment the last tick was taken.
   *
   * The elapsed time is the one number on screen that changes with nothing
   * behind it, so the hook carries its own clock rather than waiting for a
   * write. It ticks only while something runs: a timer nobody can observe is a
   * render nobody asked for.
   */
  const [now, setNow] = useState(() => new Date());

  const { data: running = null, refresh: refreshRunning } = useRequest(
    async () => repository.runningClock(),
    { refreshDeps: [repository, revision] },
  );
  const { data: totals = new Map<string, number>(), refresh: refreshTotals } = useRequest(
    async () => repository.clockTotals(),
    { refreshDeps: [repository, revision] },
  );
  /*
   * The subtree sums are read from the same snapshot as the totals, so the two
   * numbers on a row are always about the same text (`ADR-0189`).
   */
  const { data: subtreeTotals = new Map<string, number>(), refresh: refreshSubtreeTotals } = useRequest(
    async () => repository.clockSubtreeTotals(),
    { refreshDeps: [repository, revision] },
  );

  useInterval(() => setNow(new Date()), running === null ? undefined : TICK_MS);

  /**
   * Applies an edit to the document a clock lives in.
   *
   * Two families, two writers: a journal entry is rewritten through the bucket
   * that holds it, a note through its body. Both are read-modify-writes of one
   * file, so nothing else in the workspace is touched.
   *
   * @param target - Which document to edit.
   * @param edit - How to change its text.
   */
  const editDocument = useCallback(
    async (
      target: ClockTarget,
      edit: (text: string) => string,
    ): Promise<void> => {
      if (target.kind === 'note') {
        const note = await noteRepository.read(target.id);
        if (note === null) {
          return;
        }
        const next = edit(note.body);
        if (next !== note.body) {
          await noteRepository.save(target.id, next);
        }
        return;
      }

      const buckets = await repository.listBuckets();
      const refs = await repository.readEntries(buckets);
      const ref = refs.find((candidate) => candidate.entry.id === target.id);
      if (ref === undefined) {
        return;
      }
      const next = edit(ref.entry.content);
      if (next !== ref.entry.content) {
        await repository.update(ref, next);
      }
    },
    [noteRepository, repository],
  );

  /**
   * The text of the document a task lives in, or `null` when it is gone.
   *
   * @param target - Which document to read.
   * @returns Its text.
   */
  const readDocument = useCallback(
    async (target: ClockTarget): Promise<string | null> => {
      if (target.kind === 'note') {
        const note = await noteRepository.read(target.id);
        return note?.body ?? null;
      }
      const buckets = await repository.listBuckets();
      const refs = await repository.readEntries(buckets);
      return refs.find((candidate) => candidate.entry.id === target.id)?.entry.content ?? null;
    },
    [noteRepository, repository],
  );

  /** Re-reads every derived answer after a write. */
  const reload = useMemoizedFn(() => {
    refreshRunning();
    refreshTotals();
    refreshSubtreeTotals();
  });

  const start = useMemoizedFn(async (task: WorkspaceTask) => {
    const at = new Date();
    setIsBusy(true);
    try {
      /*
       * One clock at a time (`F-TPM-007` AC1.3). The previous one is stopped
       * first, and at the same moment: the gap between two tasks is not time
       * spent on either of them.
       */
      if (running !== null && (running.kind !== task.kind || running.id !== task.id)) {
        const previous = running;
        await editDocument(previous, (text) => clockOut(text, previous.task.lineIndex, at));
      }
      await editDocument(task, (text) => clockIn(text, task.task.lineIndex, at));
      reload();
    } finally {
      setIsBusy(false);
    }
  });

  const stop = useMemoizedFn(async () => {
    if (running === null) {
      return;
    }
    const at = new Date();
    setIsBusy(true);
    try {
      const current = running;
      await editDocument(current, (text) => clockOut(text, current.task.lineIndex, at));
      reload();
    } finally {
      setIsBusy(false);
    }
  });

  const closeAt = useMemoizedFn(async (at: Date) => {
    if (running === null) {
      return;
    }
    setIsBusy(true);
    try {
      const current = running;
      await editDocument(current, (text) => closeClockAt(text, current.clock.lineIndex, at));
      reload();
    } finally {
      setIsBusy(false);
    }
  });

  const discard = useMemoizedFn(async () => {
    if (running === null) {
      return;
    }
    setIsBusy(true);
    try {
      const current = running;
      await editDocument(current, (text) => discardClock(text, current.clock.lineIndex));
      reload();
    } finally {
      setIsBusy(false);
    }
  });

  /*
   * Correcting the record (`F-TPM-007` AC2.1/AC2.2): the writers have been in
   * `orgdown-core` since `ADR-0028` and nothing reached them, so a clock with a
   * wrong end time was a line the user could only fix in Emacs.
   */
  const intervalsOf = useMemoizedFn(async (task: WorkspaceTask) => {
    const text = await readDocument({ kind: task.kind, id: task.id });
    /*
     * The task's own clocks, by the same rule the totals use: its drawer, and
     * the steps written under it — not every clock that happens to be below it
     * in the file, which would be another task's.
     */
    return text === null ? [] : taskClockIntervals(text, task.task.lineIndex);
  });

  const correct = useMemoizedFn(
    async (task: WorkspaceTask, clockLine: number, start: Date, end: Date) => {
      setIsBusy(true);
      try {
        await editDocument({ kind: task.kind, id: task.id }, (text) =>
          writeClockInterval(text, task.task.lineIndex, clockLine, start, end),
        );
        reload();
      } finally {
        setIsBusy(false);
      }
    },
  );

  const add = useMemoizedFn(async (task: WorkspaceTask, start: Date, end: Date) => {
    setIsBusy(true);
    try {
      await editDocument({ kind: task.kind, id: task.id }, (text) =>
        // A `null` clock line is the write that adds a line rather than finding
        // one, so the same core function serves both halves of the form.
        writeClockInterval(text, task.task.lineIndex, null, start, end),
      );
      reload();
    } finally {
      setIsBusy(false);
    }
  });

  const remove = useMemoizedFn(async (task: WorkspaceTask, clockLine: number) => {
    setIsBusy(true);
    try {
      await editDocument({ kind: task.kind, id: task.id }, (text) =>
        discardClock(text, clockLine),
      );
      reload();
    } finally {
      setIsBusy(false);
    }
  });

  const move = useMemoizedFn(
    async (task: WorkspaceTask, clockLine: number, target: WorkspaceTask) => {
      setIsBusy(true);
      try {
        /*
         * The repository owns this one rather than `editDocument`: it touches two
         * documents, and the undo history belongs to the workspace rather than to
         * this hook — a clock that can only be undone one file at a time is not
         * undoable (`ADR-0182`).
         */
        const written = await repository.moveClock(
          { kind: task.kind, id: task.id, taskLine: task.task.lineIndex },
          { kind: target.kind, id: target.id, taskLine: target.task.lineIndex },
          clockLine,
        );
        reload();
        return written;
      } finally {
        setIsBusy(false);
      }
    },
  );

  const split = useMemoizedFn(
    async (task: WorkspaceTask, clockLine: number, middle: Date) => {
      setIsBusy(true);
      try {
        // One document, one line becoming two: the same read-modify-write every
        // other correction here uses.
        await editDocument({ kind: task.kind, id: task.id }, (text) =>
          splitClockInterval(text, clockLine, middle),
        );
        reload();
      } finally {
        setIsBusy(false);
      }
    },
  );

  /**
   * Today's machine record, minus what the files already account for.
   *
   * Read through the carrier the page already writes with, so a browser with a
   * granted folder and the desktop application read the same file; the clocks
   * come from the workspace-wide snapshot, which is what makes "this stretch has
   * already been logged" true across both families of document.
   */
  const {
    data: recordedDay = { recorded: false, segments: [] },
    refresh: refreshRecorded,
  } = useRequest(
    async () => {
      const now = new Date();
      const day = toLocalDay(now);
      const loaded = await readRecordedActivity(storage, { day, now });
      if (!loaded.recorded) {
        return { recorded: false, segments: [] as readonly ActivitySegment[] };
      }
      const clocked = await repository.clockRecords({ from: day, to: addDays(day, 1) }, { now });
      return {
        recorded: true,
        segments: unaccountedSegments(loaded.segments, clocked, now),
      };
    },
    {
      refreshDeps: [storage, repository, revision],
      /*
       * Said out loud rather than swallowed: a record that cannot be read is a
       * feature that looks broken, and the console is where the reason is.
       */
      onError: (error) => console.warn('OrgDown: 读不到今天的机器记录。', error),
    },
  );

  const dismissRecorded = useMemoizedFn(async (key: string) => {
    await dismissRecordedSegment(storage, { key, now: new Date() });
    refreshRecorded();
  });

  /*
   * Whole minutes that have actually passed, which is the rule the file follows
   * too: the number on screen and the number written when the clock stops must
   * not disagree about the same interval.
   */
  const elapsedMinutes = useMemo(
    () =>
      running === null
        ? 0
        : Math.max(0, Math.floor((now.getTime() - running.clock.startedAt.getTime()) / 60_000)),
    [running, now],
  );

  return {
    running,
    totals,
    subtreeTotals,
    elapsedMinutes,
    isBusy,
    start,
    stop,
    closeAt,
    discard,
    intervalsOf,
    correct,
    add,
    remove,
    move,
    split,
    recorded: recordedDay.segments,
    hasRecordedDay: recordedDay.recorded,
    dismissRecorded,
    refreshRecorded,
  };
};
