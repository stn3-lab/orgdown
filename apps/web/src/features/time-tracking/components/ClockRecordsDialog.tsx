import { useEffect, useState } from 'react';
import { formatClockDuration, type OrgClockInterval } from '@orgdown/orgdown-core';
import type { ActivitySegment } from '@orgdown/orgdown-core';
import { foldForMatch } from '@orgdown/orgdown-index';
import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { appLabelOf } from '@/shared/lib/activity/recorded-activity';
import { formatTimeOfDay } from '@/shared/lib/date/format-captured-at';
import Modal from '@/shared/components/Modal';
import {
  fromDateTimeInput,
  isOrderedInterval,
  middleOfInterval,
  toDateTimeInput,
  type IntervalDraft,
} from '../model/clock-input';

interface ClockRecordsDialogProps {
  /** Whether the dialog is open. */
  readonly open: boolean;
  /** What the clocks were recorded against, for the title. */
  readonly taskLabel: string;
  /** The intervals, oldest first. */
  readonly intervals: readonly OrgClockInterval[];
  /** Whether a write is in flight. */
  readonly isBusy: boolean;
  /** Writes corrected times for one interval. */
  readonly onCorrect: (clockLine: number, start: Date, end: Date) => void;
  /** Records an interval the user remembered afterwards (`ADR-0147`). */
  readonly onAdd: (start: Date, end: Date) => void;
  /** Removes one interval. */
  readonly onRemove: (clockLine: number) => void;
  /**
   * Files one interval under another task (`ADR-0182`).
   *
   * Left out, the row offers no 「挪到…」 — a surface with nowhere to move a clock
   * to should not offer to move it.
   */
  readonly onMove?: ((clockLine: number, target: WorkspaceTask) => void) | undefined;
  /** The tasks a clock can be filed under, this one excluded. */
  readonly moveTargets?: readonly WorkspaceTask[] | undefined;
  /**
   * Splits one interval into two (`ADR-0183`).
   *
   * Left out, no row offers 「拆开…」 — the same rule as the picker above: a
   * control that leads nowhere is worse than no control.
   */
  readonly onSplit?: ((clockLine: number, middle: Date) => void) | undefined;
  /** What the "补一条" form opens with (`newIntervalDraft`). */
  readonly newInterval: IntervalDraft;
  /**
   * What the machine recorded today that nothing accounts for yet (`ADR-0152`).
   *
   * Raw material from `.orgdown/activity/`, offered here because this is where a
   * `CLOCK:` line is written: a row is a suggestion, 「用它」 fills the form
   * below, and nothing reaches the user's files until they save it.
   */
  readonly recorded?: readonly ActivitySegment[] | undefined;
  /** Sets one stretch aside, so the list stops offering it. */
  readonly onDismissRecorded?: ((key: string) => void) | undefined;
  /** Dismisses the dialog. */
  readonly onClose: () => void;
}

/** One interval's two ends, as the inputs hold them while they are edited. */
interface Draft {
  readonly start: string;
  readonly end: string;
}

/** How the interval reads when it was left running. */
const OPEN_END = '还在计时';

/**
 * How many tasks the 「挪到…」 picker offers at once.
 *
 * A short list is read; the filter is there for the workspace where it is not,
 * and picking the wrong task is a write into a file the user is not looking at.
 */
const MOVE_TARGETS_SHOWN = 8;

/**
 * The record of one task's clocks, and the two corrections (`F-TPM-007` AC2.1/AC2.2).
 *
 * A clock is a line in a file, and a line with a wrong end time is a line that
 * makes every total below it wrong. The writers have existed since `ADR-0028`;
 * what was missing was a way in, and this is it: the intervals of one task, each
 * with its two ends in the platform's own date-time control, and a delete for
 * the one that was a mistake.
 *
 * The two ends are held as the *input's* strings while they are edited — a half
 * typed time is not a moment — and turned into dates on save. A pair that is out
 * of order, or a value that is not a time at all, is refused here rather than
 * written: a negative interval is a line no reader can add up.
 *
 * Exported because the dialog is not the only place it belongs: the task panel
 * shows the same list beside the list it was opened from (`ADR-0124`), and the
 * rule about what a valid interval is must exist once.
 *
 * @param props - The intervals, and what to do about them.
 * @returns The rendered list.
 */
export const ClockRecords = ({
  intervals,
  isBusy,
  onCorrect,
  onAdd,
  onRemove,
  onMove,
  moveTargets,
  onSplit,
  emptyHint = '这件任务还没有计时记录。',
  newInterval,
  recorded,
  onDismissRecorded,
}: {
  readonly intervals: readonly OrgClockInterval[];
  readonly isBusy: boolean;
  readonly onCorrect: (clockLine: number, start: Date, end: Date) => void;
  readonly onAdd: (start: Date, end: Date) => void;
  readonly onRemove: (clockLine: number) => void;
  readonly onMove?: ((clockLine: number, target: WorkspaceTask) => void) | undefined;
  readonly moveTargets?: readonly WorkspaceTask[] | undefined;
  readonly onSplit?: ((clockLine: number, middle: Date) => void) | undefined;
  /** What to say when there is nothing recorded yet. */
  readonly emptyHint?: string;
  /**
   * What the "补一条" form opens with.
   *
   * Computed by the caller because only it knows whether a clock is running on
   * this task (`newIntervalDraft`).
   */
  readonly newInterval: IntervalDraft;
  readonly recorded?: readonly ActivitySegment[] | undefined;
  readonly onDismissRecorded?: ((key: string) => void) | undefined;
}) => {
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [problem, setProblem] = useState<number | null>(null);
  /** The remembered interval while it is being typed, or `null` when closed. */
  const [added, setAdded] = useState<IntervalDraft | null>(null);
  const [addProblem, setAddProblem] = useState(false);
  /** The interval whose 「挪到…」 picker is open, or `null`. */
  const [moving, setMoving] = useState<number | null>(null);
  /** What the picker is being filtered by. */
  const [moveQuery, setMoveQuery] = useState('');
  /** The interval being split, and the moment being typed for it. */
  const [splitting, setSplitting] = useState<number | null>(null);
  const [splitMiddle, setSplitMiddle] = useState('');
  const [splitProblem, setSplitProblem] = useState(false);

  /* Every arrival starts from what the file says, not from what was typed before. */
  useEffect(() => {
    setDrafts({});
    setProblem(null);
    setAddProblem(false);
    setMoving(null);
    setSplitting(null);
    setSplitProblem(false);
  }, [intervals]);

  /** Opens the split form on one interval, on the middle of the sitting. */
  const startSplit = (interval: OrgClockInterval) => {
    if (interval.endedAt === null) {
      return;
    }
    setSplitting(interval.lineIndex);
    setSplitProblem(false);
    setSplitMiddle(toDateTimeInput(middleOfInterval(interval.startedAt, interval.endedAt)));
    setMoving(null);
  };

  /** Writes the two halves, or says why not. */
  const saveSplit = (interval: OrgClockInterval) => {
    const middle = fromDateTimeInput(splitMiddle);
    const end = interval.endedAt;
    if (
      middle === null ||
      end === null ||
      // Strictly inside: a half of no minutes is not a split.
      middle.getTime() <= interval.startedAt.getTime() ||
      middle.getTime() >= end.getTime()
    ) {
      setSplitProblem(true);
      return;
    }
    setSplitProblem(false);
    setSplitting(null);
    onSplit?.(interval.lineIndex, middle);
  };

  const draftOf = (interval: OrgClockInterval): Draft =>
    drafts[interval.lineIndex] ?? {
      start: toDateTimeInput(interval.startedAt),
      end: interval.endedAt === null ? '' : toDateTimeInput(interval.endedAt),
    };

  const save = (interval: OrgClockInterval) => {
    const draft = draftOf(interval);
    const start = fromDateTimeInput(draft.start);
    const end = fromDateTimeInput(draft.end);
    if (start === null || end === null || !isOrderedInterval(start, end)) {
      setProblem(interval.lineIndex);
      return;
    }
    setProblem(null);
    onCorrect(interval.lineIndex, start, end);
  };

  const saveAdded = () => {
    const draft = added ?? newInterval;
    const start = fromDateTimeInput(draft.start);
    const end = fromDateTimeInput(draft.end);
    if (start === null || end === null || !isOrderedInterval(start, end)) {
      setAddProblem(true);
      return;
    }
    setAddProblem(false);
    setAdded(null);
    onAdd(start, end);
  };

  return (
    <div>
      {intervals.length === 0 ? (
        <p className="text-small text-text-disabled">{emptyHint}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {intervals.map((interval) => {
            const draft = draftOf(interval);
            const isOpenClock = interval.endedAt === null;
            /*
             * The buttons are named by their place in the list (`F-TPM-007`
             * AC2.1): a dialog that shows five intervals would otherwise hold
             * five buttons called 「保存」 and five called 「删除」, which is a
             * name that tells nobody which row it belongs to — the same defect
             * the plugin settings' "删掉 … 的第 N 项" was fixed for.
             */
            const place = intervals.indexOf(interval) + 1;
            return (
              <li
                key={interval.lineIndex}
                className="rounded-control bg-bg-ui px-3 py-2.5 text-small text-text-primary"
              >
                <div className="flex items-center gap-2">
                  <span className="tabular-nums text-text-secondary">
                    {formatClockDuration(interval.minutes)}
                  </span>
                  {isOpenClock && (
                    <span className="text-label text-brand-primary">{OPEN_END}</span>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-label text-text-disabled">
                    开始
                    <input
                      type="datetime-local"
                      value={draft.start}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [interval.lineIndex]: { ...draft, start: event.target.value },
                        }))
                      }
                      aria-label="开始时间"
                      className="rounded-control border border-border-default bg-bg-subtle px-2 py-1 text-small text-text-primary"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-label text-text-disabled">
                    结束
                    <input
                      type="datetime-local"
                      value={draft.end}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [interval.lineIndex]: { ...draft, end: event.target.value },
                        }))
                      }
                      aria-label="结束时间"
                      className="rounded-control border border-border-default bg-bg-subtle px-2 py-1 text-small text-text-primary"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => save(interval)}
                    aria-label={`保存第 ${String(place)} 条`}
                    className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
                  >
                    保存
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRemove(interval.lineIndex)}
                    aria-label={`删除第 ${String(place)} 条`}
                    className="rounded-full border border-border-default px-3 py-1 text-label text-text-secondary hover:text-functional-error disabled:opacity-50"
                  >
                    删除
                  </button>
                  {onMove !== undefined && (moveTargets?.length ?? 0) > 0 && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setMoving(interval.lineIndex);
                        setMoveQuery('');
                      }}
                      aria-label={`挪到别的任务：第 ${String(place)} 条`}
                      className="rounded-full border border-border-default px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-50"
                    >
                      挪到…
                    </button>
                  )}
                  {onSplit !== undefined && interval.endedAt !== null && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => startSplit(interval)}
                      aria-label={`拆成两条：第 ${String(place)} 条`}
                      className="rounded-full border border-border-default px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-50"
                    >
                      拆开…
                    </button>
                  )}
                </div>
                {splitting === interval.lineIndex && (
                  <div className="mt-2 rounded-card border border-border-subtle bg-bg-subtle px-3 py-2">
                    <p className="text-label text-text-secondary">
                      这一条从哪一刻分成两段？前一段结束、后一段开始，就是这一刻。
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <label className="flex items-center gap-1.5 text-label text-text-disabled">
                        中间时刻
                        <input
                          type="datetime-local"
                          value={splitMiddle}
                          onChange={(event) => setSplitMiddle(event.target.value)}
                          aria-label="拆开的中间时刻"
                          data-field
                          className="rounded-control border border-border-default bg-bg-subtle px-2 py-1 text-small text-text-primary"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => saveSplit(interval)}
                        aria-label={`保存拆开后的两条：第 ${String(place)} 条`}
                        className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
                      >
                        保存
                      </button>
                      <button
                        type="button"
                        onClick={() => setSplitting(null)}
                        className="rounded-full px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                      >
                        算了
                      </button>
                    </div>
                    {splitProblem && (
                      <p role="status" className="mt-1 text-label text-functional-error">
                        这一刻要在开始与结束之间，两段才都算得上时间。
                      </p>
                    )}
                  </div>
                )}
                {moving === interval.lineIndex && (
                  <div className="mt-2 rounded-card border border-border-subtle bg-bg-subtle px-3 py-2">
                    <p className="text-label text-text-secondary">
                      记到哪件任务上？这一条的时间不变，只是换一个归处。
                    </p>
                    <input
                      value={moveQuery}
                      onChange={(event) => setMoveQuery(event.target.value)}
                      aria-label="搜索任务"
                      placeholder="按标题找…"
                      data-field
                      className="mt-1 w-full rounded-control bg-bg-ui px-2 py-1 text-small text-text-primary outline-none placeholder:text-text-disabled"
                    />
                    <ul className="mt-1 flex flex-col">
                      {(moveTargets ?? [])
                        .filter((target) =>
                          foldForMatch(target.task.text)
                            .includes(foldForMatch(moveQuery)),
                        )
                        .slice(0, MOVE_TARGETS_SHOWN)
                        .map((target) => (
                          <li key={`${target.kind}:${target.id}#${String(target.task.lineIndex)}`}>
                            <button
                              type="button"
                              onClick={() => {
                                setMoving(null);
                                onMove?.(interval.lineIndex, target);
                              }}
                              className="w-full truncate rounded-control px-2 py-1 text-left text-small text-text-primary transition-colors hover:bg-bg-ui"
                            >
                              {target.task.text}
                              <span className="ml-1.5 text-label text-text-disabled">
                                {target.label}
                              </span>
                            </button>
                          </li>
                        ))}
                    </ul>
                    <button
                      type="button"
                      onClick={() => setMoving(null)}
                      className="mt-1 rounded-full px-2 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                    >
                      算了
                    </button>
                  </div>
                )}
                {problem === interval.lineIndex && (
                  <p role="status" className="mt-1 text-label text-functional-error">
                    结束时间不能早于开始时间，两个时间也都要填。
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {/*
        The machine's own record, offered where a clock is written (`ADR-0152`).

        It sits between the file's intervals and the "补一条" form because that is
        the order of the decision: this is what the day looked like, that is the
        form it would go into, and 「用它」 is the one gesture that connects them.
        Rows are shown only when something recorded time that no `CLOCK:` line
        already covers, so the list never asks a question the day has answered.
      */}
      {recorded !== undefined && recorded.length > 0 && (
        <div
          data-recorded-activity
          className="mt-3 rounded-control border border-border-subtle px-3 py-2.5"
        >
          <p className="text-label text-text-secondary">机器记下的时段（今天）</p>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {recorded.map((segment) => (
              <li
                key={segment.key}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-text-primary"
              >
                <span className="tabular-nums text-text-secondary">
                  {formatTimeOfDay(segment.start)}–{formatTimeOfDay(segment.end)}
                </span>
                <span className="min-w-0 truncate">{appLabelOf(segment)}</span>
                <span className="text-label text-text-disabled">
                  {formatClockDuration(segment.minutes)}
                </span>
                <span className="ml-auto flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-label={`用 ${formatTimeOfDay(segment.start)} 那一段`}
                    onClick={() => {
                      setAddProblem(false);
                      setAdded({
                        start: toDateTimeInput(new Date(segment.start)),
                        end: toDateTimeInput(new Date(segment.end)),
                      });
                    }}
                    className="rounded-full border border-border-default px-2.5 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-50"
                  >
                    用它
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    aria-label={`不用 ${formatTimeOfDay(segment.start)} 那一段`}
                    onClick={() => onDismissRecorded?.(segment.key)}
                    className="rounded-full px-2 py-0.5 text-label text-text-disabled transition-colors hover:text-functional-error disabled:opacity-50"
                  >
                    不用
                  </button>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-label text-text-disabled">
            「用它」把这段填进下面的「补一条」，你保存才写进文件；「不用」只是不再提它。
          </p>
        </div>
      )}

      {/*
        The other half of the form (`ADR-0147`): "I forgot to start the clock".
        It opens with a guess taken from what the file already says — the end of
        the last interval, or the start of a clock still running on this task —
        and every part of that guess can be typed over.
      */}
      <div className="mt-3">
        {added === null ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setAdded(newInterval);
              setAddProblem(false);
            }}
            className="rounded-full border border-border-default px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-50"
          >
            补一条
          </button>
        ) : (
          <div className="rounded-control bg-bg-ui px-3 py-2.5">
            <p className="text-label text-text-disabled">
              忘了计时？写下这一段，它就是一普通的 CLOCK 行。
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1.5 text-label text-text-disabled">
                开始
                <input
                  type="datetime-local"
                  value={added.start}
                  onChange={(event) => setAdded({ ...added, start: event.target.value })}
                  aria-label="补记的开始时间"
                  className="rounded-control border border-border-default bg-bg-subtle px-2 py-1 text-small text-text-primary"
                />
              </label>
              <label className="flex items-center gap-1.5 text-label text-text-disabled">
                结束
                <input
                  type="datetime-local"
                  value={added.end}
                  onChange={(event) => setAdded({ ...added, end: event.target.value })}
                  aria-label="补记的结束时间"
                  className="rounded-control border border-border-default bg-bg-subtle px-2 py-1 text-small text-text-primary"
                />
              </label>
              <button
                type="button"
                disabled={isBusy}
                onClick={saveAdded}
                aria-label="保存补记的那一条"
                className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
              >
                保存
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setAdded(null);
                  setAddProblem(false);
                }}
                className="rounded-full px-2 py-1 text-label text-text-disabled transition-colors hover:text-text-primary disabled:opacity-50"
              >
                取消
              </button>
            </div>
            {addProblem && (
              <p role="status" className="mt-1 text-label text-functional-error">
                两个时间都要填，而且结束不能早于开始。
              </p>
            )}
          </div>
        )}
      </div>
      <p className="mt-4 text-label text-text-disabled">
        这里改的就是文件里的 CLOCK 行：补一条、改一行、删一行、挪一件任务，都可以撤销。
      </p>
    </div>
  );
};

/**
 * The same list, in the dialog a row's menu opens (`F-TPM-007`).
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const ClockRecordsDialog = ({
  open,
  taskLabel,
  intervals,
  isBusy,
  onCorrect,
  onAdd,
  onRemove,
  onMove,
  moveTargets,
  onSplit,
  newInterval,
  recorded,
  onDismissRecorded,
  onClose,
}: ClockRecordsDialogProps) => (
  <Modal open={open} title="计时记录" onClose={onClose}>
    <p className="text-small text-text-secondary">{taskLabel}</p>
    <div className="mt-3">
      <ClockRecords
        intervals={intervals}
        isBusy={isBusy}
        onCorrect={onCorrect}
        onAdd={onAdd}
        onRemove={onRemove}
        onMove={onMove}
        moveTargets={moveTargets}
        onSplit={onSplit}
        newInterval={newInterval}
        recorded={recorded}
        onDismissRecorded={onDismissRecorded}
      />
    </div>
  </Modal>
);

export default ClockRecordsDialog;
