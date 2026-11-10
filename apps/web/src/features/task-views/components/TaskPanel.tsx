import { useEffect } from 'react';
import { ExternalLink, X } from 'lucide-react';
import type { OrgClockInterval, PlanningKind } from '@orgdown/orgdown-core';
import type { ActivitySegment } from '@orgdown/orgdown-core';
import { formatClockDuration } from '@orgdown/orgdown-core';
import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { ClockRecords } from '@/features/time-tracking/components/ClockRecordsDialog';
import type { IntervalDraft } from '@/features/time-tracking/model/clock-input';
import {
  PAGE_ICON_ACTION_CLASS,
} from '@/shared/components/layouts/PageFrame';
import { TaskDateFields } from './TaskDateDialog';

/** What the file says about a task's two dates, and where they are written. */
export interface TaskPanelDates {
  readonly scheduled: string | null;
  readonly deadline: string | null;
  readonly ownership: 'own' | 'block' | null;
}

interface TaskPanelProps {
  /** The task's own words. */
  readonly taskText: string;
  /** The document's word for its state, when it declared one. */
  readonly keyword: string | null;
  /** `#A`–`#C`, or `null`. */
  readonly priority: string | null;
  /** What the agenda says about it, in the list's own words. */
  readonly dueLabel: string | null;
  /** Whether the task records a repeat, as the file wrote it. */
  readonly repeater: string | null;
  /** Everything recorded against it so far, in minutes. */
  readonly recordedMinutes: number;
  /**
   * What its whole subtree recorded, in minutes, or `null` when that is not
   * more than {@link recordedMinutes} (`ADR-0189`).
   *
   * The detail view is where both numbers are written in full: the row has room
   * for one of them with a marker, and this panel exists for the reader who
   * wants to know which is which.
   */
  readonly subtreeMinutes: number | null;
  /** The intervals behind that total, oldest first. */
  readonly intervals: readonly OrgClockInterval[];
  /** The dates, once the file has been read for this task. */
  readonly dates: TaskPanelDates | null;
  /** Local day the quick date choices count from. */
  readonly today: string;
  /** Whether a clock write is in flight. */
  readonly isBusy: boolean;
  /** Sets or clears one date; the caller writes it into the file. */
  readonly onPickDate: (kind: PlanningKind, day: string | null) => void;
  /** Writes corrected times for one interval. */
  readonly onCorrectClock: (clockLine: number, start: Date, end: Date) => void;
  /** Records an interval the user remembered afterwards (`ADR-0147`). */
  readonly onAddClock: (start: Date, end: Date) => void;
  /** Removes one interval. */
  readonly onRemoveClock: (clockLine: number) => void;
  /** Files one interval under another task (`ADR-0182`). */
  readonly onMoveClock: (clockLine: number, target: WorkspaceTask) => void;
  /** The tasks a clock can be filed under, this one excluded. */
  readonly moveClockTargets: readonly WorkspaceTask[];
  /** Splits one interval into two (`ADR-0183`). */
  readonly onSplitClock: (clockLine: number, middle: Date) => void;
  /** What the panel's "补一条" form opens with (`newIntervalDraft`). */
  readonly newClockInterval: IntervalDraft;
  /** What the machine recorded today that no clock accounts for yet (`ADR-0152`). */
  readonly recorded?: readonly ActivitySegment[] | undefined;
  /** Sets one recorded stretch aside. */
  readonly onDismissRecorded?: ((key: string) => void) | undefined;
  /** Opens the file the task was written in. */
  readonly onOpenSource: () => void;
  /** Puts the panel away. */
  readonly onClose: () => void;
}

/**
 * One task, beside the list it came from (`ADR-0124`).
 *
 * The list answers "what is left to do" row by row, and the three things a row
 * cannot say — when it is planned, what has been spent on it, and which file it
 * was written in — used to be behind a `⋯` menu that opened two dialogs and one
 * navigation. This is that content as a place: the same fields, the same
 * writers, and the list still standing beside it, which is what a person
 * deciding *when* to do something actually wants to look at.
 *
 * It is not a second editor for the task's text: the row's text is edited in the
 * file, where it lives (`ADR-0002`), and a panel that rewrote it would be a
 * second way to spell the same line.
 *
 * @param props - The task, what the file says, and the writers.
 * @returns The rendered panel.
 */
const TaskPanel = ({
  taskText,
  keyword,
  priority,
  dueLabel,
  repeater,
  recordedMinutes,
  subtreeMinutes,
  intervals,
  dates,
  today,
  isBusy,
  onPickDate,
  onCorrectClock,
  onAddClock,
  onRemoveClock,
  onMoveClock,
  moveClockTargets,
  onSplitClock,
  newClockInterval,
  recorded,
  onDismissRecorded,
  onOpenSource,
  onClose,
}: TaskPanelProps) => {
  /*
   * Escape puts it away, like every other surface that appears beside the work
   * (`ADR-0123`'s drawer, the dialogs). It is the keyboard's way out that does
   * not require reaching the header's control.
   */
  useEffect(() => {
    const close = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    globalThis.addEventListener?.('keydown', close);
    return () => globalThis.removeEventListener?.('keydown', close);
  }, [onClose]);

  return (
    <aside
      aria-label="任务详情"
      /*
       * A column where there is room for one, a sheet where there is not — the
       * shell's own rule (`ADR-0123`), applied to the third pane this application
       * has.
       *
       * Column-shaped, it **sticks**: the list beside it scrolls, and a panel that
       * scrolled away with the row it was opened from would be a panel you have to
       * chase. `h-screen` gives it its own viewport and its own scrollbar, so the
       * page still has exactly one scrolling column (`Layout`).
       *
       * As a sheet it takes the work area, not the window: the 46px chrome and
       * the phone's bar belong to the window and stay on top of it, so the sheet
       * starts under the chrome and ends above the bar. `inset-0` put the sheet's
       * own header behind the chrome, where its close button could not be
       * reached (`layer-probe`).
       */
      className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] top-[var(--app-toolbar-height)] z-40 flex flex-col overflow-y-auto bg-bg-content/95 px-4 backdrop-blur-2xl lg:inset-auto lg:sticky lg:top-0 lg:z-auto lg:my-3 lg:ml-4 lg:h-[calc(100vh-1.5rem)] lg:w-80 lg:shrink-0 lg:border-l lg:border-border-toolbar lg:bg-transparent lg:px-6 lg:backdrop-blur-none"
    >
      <header className="sticky top-0 z-10 flex items-start gap-2 border-b border-border-toolbar bg-toolbar-surface px-4 py-3 backdrop-blur-xl">
        <div className="min-w-0 flex-1">
          <h2 className="font-content text-body font-medium text-text-primary">{taskText}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-label text-text-disabled">
            {keyword !== null && (
              <span className="rounded-[3px] bg-bg-ui px-1.5 py-0.5 font-medium text-text-secondary">
                {keyword}
              </span>
            )}
            {priority !== null && (
              <span className="rounded-[3px] bg-bg-ui px-1.5 py-0.5 font-medium text-text-secondary">
                #{priority}
              </span>
            )}
            {dueLabel !== null && <span>{dueLabel}</span>}
            {repeater !== null && <span>重复 {repeater}</span>}
            <span className="tabular-nums">已计 {formatClockDuration(recordedMinutes)}</span>
            {subtreeMinutes !== null && (
              <span className="tabular-nums text-text-secondary">
                含子任务共 {formatClockDuration(subtreeMinutes)}
              </span>
            )}
          </div>
        </div>
        <button
          type="button"
          aria-label="关上任务详情"
          onClick={onClose}
          className={`${PAGE_ICON_ACTION_CLASS} shrink-0`}
        >
          <X size={16} strokeWidth={1.6} />
        </button>
      </header>

      <div className="flex flex-col gap-5 px-4 py-4">
        <section aria-label="日期">
          <h3 className="mb-2 text-label font-medium text-text-secondary">日期</h3>
          {dates === null ? (
            // The file is read for this task when the panel opens: until then the
            // panel says so rather than showing an empty form.
            <p className="text-small text-text-disabled">正在读这个文件…</p>
          ) : (
            <TaskDateFields
              dates={dates}
              ownership={dates.ownership}
              today={today}
              onChange={onPickDate}
            />
          )}
        </section>

        <section aria-label="计时记录">
          <h3 className="mb-2 text-label font-medium text-text-secondary">计时记录</h3>
          <ClockRecords
            intervals={intervals}
            isBusy={isBusy}
            onCorrect={onCorrectClock}
            onAdd={onAddClock}
            onRemove={onRemoveClock}
            onMove={onMoveClock}
            moveTargets={moveClockTargets}
            onSplit={onSplitClock}
            newInterval={newClockInterval}
            recorded={recorded}
            onDismissRecorded={onDismissRecorded}
            emptyHint="还没有计时。点这一行右边的时钟就开始；忘了的话用下面的「补一条」。"
          />
        </section>

        <section aria-label="来源">
          <h3 className="mb-2 text-label font-medium text-text-secondary">来源</h3>
          <button
            type="button"
            onClick={onOpenSource}
            className="flex items-center gap-1.5 rounded-full border border-border-default px-3 py-1.5 text-small text-text-primary transition-colors hover:bg-bg-ui-hover"
          >
            <ExternalLink size={14} strokeWidth={1.6} aria-hidden="true" />
            打开源文件
          </button>
        </section>
      </div>
    </aside>
  );
};

export default TaskPanel;
