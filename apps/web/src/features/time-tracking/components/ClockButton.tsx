import { Play, Square } from 'lucide-react';

/** Props for the clock control on one task row. */
interface ClockButtonProps {
  /** Task text, for the button's accessible name. */
  readonly label: string;
  /** Whether this task is the one being timed. */
  readonly isRunning: boolean;
  /** Minutes recorded against it, `0` when none were. */
  readonly minutes: number;
  /** Recorded time as `H:MM`, ready to show. */
  readonly total: string;
  /**
   * What this headline's whole subtree recorded, when that is more than the row
   * itself (`CLOCKSUM`, `ADR-0189`).
   *
   * `null` when there is nothing more to say — a task with no children, or one
   * whose children were never timed. Passed in rather than computed here: the
   * number comes from the same snapshot the row's own total does.
   */
  readonly subtree?: { readonly total: string } | null | undefined;
  /** Whether a write is in flight anywhere on the page. */
  readonly disabled: boolean;
  /** Starts or stops this task's clock. */
  readonly onToggle: () => void;
}

/**
 * The clock control on a task row (`F-TPM-007`).
 *
 * A task that has ever been timed shows its total beside the control, because
 * "how long did this take" is the question the time records exist to answer and
 * a number the user has to open a drawer to find is a number nobody reads. The
 * control itself is one glyph: start, or stop the thing that is running.
 *
 * @param props - Component props.
 * @returns The rendered control.
 */
const ClockButton = ({
  label,
  isRunning,
  minutes,
  total,
  subtree = null,
  disabled,
  onToggle,
}: ClockButtonProps) => (
  <span className="flex shrink-0 items-center gap-1">
    {minutes > 0 && (
      <span
        title="已记录时间"
        className={`text-label tabular-nums ${
          isRunning ? 'text-brand-primary' : 'text-text-disabled'
        }`}
      >
        {total}
      </span>
    )}
    {/*
      A headline's children are tasks of their own, so the number on the left is
      this line and this one is the whole workstream. Both are shown, because a
      reader who is shown only one will believe it is the other.
    */}
    {subtree !== null && (
      <span
        title={`本行 ${total}；含子任务共 ${subtree.total}`}
        className="text-label tabular-nums text-text-disabled"
      >
        （含子任务 {subtree.total}）
      </span>
    )}
    <button
      type="button"
      aria-pressed={isRunning}
      aria-label={isRunning ? `停止计时：${label}` : `开始计时：${label}`}
      disabled={disabled}
      onClick={onToggle}
      /*
       * A 22px circle is 22px to a finger. The ring takes it to 28 — the design
       * system's aspiration rather than its 24px floor — and the row leaves
       * 12px to the next control, so the ring has somewhere to live (`ADR-0225`).
       */
      data-hit-target
      className={`rounded-full p-1 transition-colors disabled:opacity-40 ${
        isRunning
          ? 'bg-brand-primary/15 text-brand-primary'
          : 'text-text-disabled hover:bg-bg-ui-hover hover:text-text-primary'
      }`}
    >
      {isRunning ? <Square size={14} /> : <Play size={14} />}
    </button>
  </span>
);

export default ClockButton;
