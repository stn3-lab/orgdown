import { useState, type DragEvent } from 'react';
import { Link } from 'react-router-dom';
import type { TaskState } from '@orgdown/orgdown-core';
import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { formatJournalDay } from '@/shared/lib/date/format-captured-at';
import OverflowMenu from '@/shared/components/OverflowMenu';
import { type BoardColumn, taskSourceHref } from '../model/board';
import { describeDue } from '@/shared/lib/date/task-due';
import { DUE_TONE_CLASSES } from '@/shared/components/due-tone-classes';
import ClockButton from '@/features/time-tracking/components/ClockButton';
import { formatClockDuration } from '@orgdown/orgdown-core';
import { plainLine } from '@/shared/lib/text/preview';

/** The clock, as a card needs it (`F-TPM-007`). */
export interface BoardClock {
  /** Minutes recorded against a task; `0` when it has none. */
  readonly minutesFor: (item: WorkspaceTask) => number;
  /**
   * What the task's whole subtree recorded, when that is more (`ADR-0189`).
   *
   * `null` when there is nothing more to say, so the caller decides what "a
   * second number" means and the card only draws it.
   */
  readonly subtreeFor: (item: WorkspaceTask) => { readonly total: string } | null;
  /** Whether a task is the one being timed. */
  readonly isTiming: (item: WorkspaceTask) => boolean;
  /** Whether a clock write is in flight. */
  readonly isBusy: boolean;
  /** Starts or stops a task's clock. */
  readonly toggle: (item: WorkspaceTask) => void;
}

interface TaskBoardProps {
  /** The columns to draw, in order. An empty column is still drawn. */
  readonly columns: readonly BoardColumn[];
  /** Local day, `YYYY-MM-DD`, that dates are described against. */
  readonly today: string;
  /** How many days ahead a deadline is counted down (`F-TPM-001`). */
  readonly warningDays: number;
  /**
   * Moves a card into a state.
   *
   * Called for a drop and for a menu choice alike, because they are the same
   * request made two ways; the caller decides what the file gets.
   */
  readonly onMove: (item: WorkspaceTask, state: TaskState) => void;
  /** Time records, so a card can show what a task has taken. */
  readonly clock: BoardClock;
}

/** What a card says about where the task was written. */
const sourceLabelOf = (item: WorkspaceTask): string =>
  item.kind === 'note' ? item.label : item.day === '' ? '随记' : formatJournalDay(item.day);

/**
 * The board (`F-TPM-003`).
 *
 * Three columns, the same tasks the open list holds, and one gesture: put a
 * card where the work is. Dragging is the mouse's way to say it and the menu is
 * everyone else's, so a state can also be changed with the keyboard, on a touch
 * screen and by a screen reader.
 *
 * @param props - Component props.
 * @returns The rendered board.
 */
const TaskBoard = ({ columns, today, warningDays, onMove, clock }: TaskBoardProps) => {
  /** The card being dragged, held here because a drag is a gesture, not data. */
  const [dragging, setDragging] = useState<WorkspaceTask | null>(null);
  /** The column under the pointer, so a drop has somewhere to land. */
  const [over, setOver] = useState<TaskState | null>(null);

  const handleDragStart = (item: WorkspaceTask) => (event: DragEvent<HTMLLIElement>) => {
    setDragging(item);
    // Some browsers refuse to start a drag without data; the value is never
    // read back, because the card itself is what is being moved.
    event.dataTransfer.setData('text/plain', item.task.text);
    event.dataTransfer.effectAllowed = 'move';
  };

  const endDrag = () => {
    setDragging(null);
    setOver(null);
  };

  return (
    <div
      role="region"
      aria-label="任务看板，可横向滚动"
      data-task-surface="board"
      className="flex snap-x snap-proximity gap-4 overflow-x-auto overscroll-x-contain pb-4"
    >
      {columns.map((column) => (
        <section
          key={column.state}
          aria-label={`${column.title}，${column.items.length + column.hidden} 项`}
          data-task-surface="column"
          onDragOver={(event) => {
            if (dragging === null) {
              return;
            }
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
            setOver(column.state);
          }}
          onDragLeave={() => setOver((current) => (current === column.state ? null : current))}
          onDrop={(event) => {
            event.preventDefault();
            const item = dragging;
            endDrag();
            if (item !== null) {
              onMove(item, column.state);
            }
          }}
          className={`flex w-72 shrink-0 snap-start flex-col border-t border-border-toolbar pt-3 transition-colors ${
            over === column.state
              ? 'border-brand-primary/60 bg-brand-primary/5'
              : ''
          }`}
        >
          <header className="mb-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-h3-d font-semibold tracking-tight">{column.title}</h2>
              <span className="text-label tabular-nums text-text-disabled">
                {column.items.length + column.hidden}
              </span>
            </div>
          </header>

          {column.items.length === 0 && (
            <p className="border-y border-dashed border-border-subtle px-3 py-6 text-center text-small text-text-disabled">
              把事项拖到这里
            </p>
          )}

          <ul data-task-surface="ledger" className="flex flex-1 flex-col border-b border-border-subtle">
            {column.items.map((item) => {
              const title = plainLine(item.task.text);
              const due = describeDue(item.task, today, warningDays);
              const repeater = item.task.deadline?.repeater ?? item.task.scheduled?.repeater ?? null;

              return (
                <li
                  key={`${item.kind}:${item.id}:${item.task.lineIndex}`}
                  data-task-surface="row"
                  draggable
                  onDragStart={handleDragStart(item)}
                  onDragEnd={endDrag}
                  className="cursor-grab border-t border-border-subtle px-1 py-3 transition-colors first:border-t-0 hover:bg-bg-ui-hover active:cursor-grabbing"
                >
                  <div className="flex items-start gap-2">
                    <span
                      className={`min-w-0 flex-1 font-content text-body ${
                        item.task.done ? 'text-text-disabled line-through' : 'text-text-primary'
                      }`}
                    >
                      {title}
                    </span>
                    <OverflowMenu
                      label={`移动：${title}`}
                      items={columns.map((target) => ({
                        id: `move-${target.state}`,
                        label: target.title,
                        disabled: target.state === column.state,
                        onSelect: () => onMove(item, target.state),
                      }))}
                    />
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center gap-2 text-label text-text-disabled">
                    {item.task.priority !== null && (
                      <span className="rounded-[3px] bg-bg-ui px-1.5 py-0.5 font-medium text-text-secondary">
                        #{item.task.priority}
                      </span>
                    )}
                    {/* The document's own word for a state that is not a next action. */}
                    {item.task.parked && (
                      <span className="rounded-[3px] bg-bg-ui px-1.5 py-0.5 font-medium text-text-secondary">
                        {item.task.keyword}
                      </span>
                    )}
                    {due.tone !== 'none' && (
                      <span className={DUE_TONE_CLASSES[due.tone]}>{due.label}</span>
                    )}
                    {due.note !== null && <span>{due.note}</span>}
                    {repeater !== null && <span>重复 {repeater}</span>}
                    {/*
                      The card is a view of a line, so it always says which line:
                      a board of cards with no way back to the text would be a
                      second place tasks live.
                    */}
                    <Link
                      to={taskSourceHref(item)}
                      className="max-w-[10rem] truncate rounded-[3px] px-1 underline decoration-dotted underline-offset-2 transition-colors hover:text-text-secondary"
                    >
                      {sourceLabelOf(item)}
                    </Link>
                    {/*
                      A card is where a task is looked at rather than done, so
                      the time it has taken belongs here too: the same total the
                      list shows, read from the same clock lines (`F-TPM-007`
                      AC5.1).
                    */}
                    <span className="ml-auto">
                      <ClockButton
                        label={title}
                        isRunning={clock.isTiming(item)}
                        minutes={clock.minutesFor(item)}
                        total={formatClockDuration(clock.minutesFor(item))}
                        subtree={clock.subtreeFor(item)}
                        disabled={clock.isBusy}
                        onToggle={() => clock.toggle(item)}
                      />
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          {column.hidden > 0 && (
            <p className="mt-2 text-label text-text-disabled">还有 {column.hidden} 项未显示</p>
          )}
        </section>
      ))}
    </div>
  );
};

export default TaskBoard;
