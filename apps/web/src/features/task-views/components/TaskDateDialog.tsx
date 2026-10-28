import { useState } from 'react';
import type { PlanningKind } from '@orgdown/orgdown-core';
import Modal from '@/shared/components/Modal';
import { addDays, startOfNextWeek } from '@/shared/lib/date/day-arithmetic';

interface TaskDateDialogProps {
  /** Whether the dialog is open. */
  readonly open: boolean;
  /** The task being dated, for the heading and the accessible names. */
  readonly taskText: string;
  /** What the file already says for each date. */
  readonly dates: { readonly scheduled: string | null; readonly deadline: string | null };
  /**
   * Which line the dates are actually written on.
   *
   * `'own'` is the task's own planning line; `'block'` is the heading a
   * checkbox was written under, where changing a date changes what every
   * sibling inherits (`ADR-0029`).
   */
  readonly ownership: 'own' | 'block' | null;
  /** Local day the quick choices count from. */
  readonly today: string;
  /** Called when the user closes the dialog. */
  readonly onClose: () => void;
  /** Called for every change: a day, or `null` to clear that date. */
  readonly onChange: (kind: PlanningKind, day: string | null) => void;
}

/** One of the two dates, with its quick choices and a day picker. */
const DateSection = ({
  title,
  hint,
  day,
  today,
  onPick,
}: {
  readonly title: string;
  readonly hint: string;
  readonly day: string | null;
  readonly today: string;
  readonly onPick: (day: string | null) => void;
}) => {
  /*
   * The picker keeps what the user is typing before it is a whole date: an
   * `<input type="date">` reports an empty value mid-edit, and writing "no date"
   * on the way to writing one would be a deletion nobody asked for.
   */
  const [draft, setDraft] = useState(day ?? '');

  const quick: readonly { readonly label: string; readonly day: string }[] = [
    { label: '今天', day: today },
    { label: '明天', day: addDays(today, 1) },
    { label: '下周一', day: startOfNextWeek(today) },
  ];

  return (
    <section className="rounded-card bg-bg-base p-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-small font-medium text-text-primary">{title}</h3>
        <p className="text-label text-text-disabled">{hint}</p>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {quick.map((choice) => (
          <button
            key={choice.label}
            type="button"
            aria-pressed={day === choice.day}
            aria-label={`${title}：${choice.label}`}
            onClick={() => {
              setDraft(choice.day);
              onPick(choice.day);
            }}
            className={`rounded-full px-3 py-1 text-small transition-colors ${
              day === choice.day
                ? 'bg-brand-primary font-medium text-white'
                : 'bg-bg-ui text-text-secondary hover:text-text-primary'
            }`}
          >
            {choice.label}
          </button>
        ))}

        <input
          type="date"
          value={draft}
          aria-label={title}
          onChange={(event) => {
            setDraft(event.target.value);
            onPick(event.target.value === '' ? null : event.target.value);
          }}
          className="rounded-full border border-border-default bg-transparent px-3 py-1 text-small text-text-primary"
        />

        {day !== null && (
          <button
            type="button"
            aria-label={`清除${title}`}
            onClick={() => {
              setDraft('');
              onPick(null);
            }}
            className="rounded-full px-3 py-1 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
          >
            清除
          </button>
        )}
      </div>
    </section>
  );
};

/**
 * The two dates a task can carry (`F-TPM-001`, `ADR-0029`), as a piece.
 *
 * Exported because a second surface hosts it: the task panel reads a task while
 * the list keeps standing, and the dates belong on both it and the dialog
 * (`ADR-0124`). Two copies of "计划/截止" would be two copies of the rule about
 * which line a checkbox's dates are written on.
 *
 * The two are asked for separately and named the way the agenda reads them: 计划
 * is "when this comes round", 截止 is "by when it must be done". Both are written
 * into the file as Org's own keywords, so the same edit is visible in Emacs.
 *
 * When the row is a checkbox, the dates it shows belong to the block it was
 * written in, and this says so before anything changes: the write goes on the
 * heading's planning line, and everything inheriting from it moves too.
 *
 * @param props - What the file says, and what to do when a day is picked.
 * @returns The rendered fields.
 */
export const TaskDateFields = ({
  dates,
  ownership,
  today,
  onChange,
}: Omit<TaskDateDialogProps, 'open' | 'taskText' | 'onClose'>) => (
  <div className="flex flex-col gap-3">
    <DateSection
      title="计划"
      hint="什么时候动手"
      day={dates.scheduled}
      today={today}
      onPick={(day) => onChange('scheduled', day)}
    />
    <DateSection
      title="截止"
      hint="什么时候必须完成"
      day={dates.deadline}
      today={today}
      onPick={(day) => onChange('deadline', day)}
    />

    {ownership === 'block' && (
      <p className="rounded-card bg-bg-ui px-3 py-2 text-label text-text-secondary">
        这是一条勾选框：日期写在它所在的那一块（上方那行标题）上，所以改动会影响这一整块里的
        其它条目。要让某一条自己带日期，把它写成带关键词的标题任务。
      </p>
    )}
  </div>
);

/**
 * Sets the two dates a task can carry (`F-TPM-001`, `ADR-0029`).
 *
 * The dialog a row's menu opens: the fields above, with a heading that names the
 * task and a way out.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const TaskDateDialog = ({
  open,
  taskText,
  dates,
  ownership,
  today,
  onClose,
  onChange,
}: TaskDateDialogProps) => (
  <Modal open={open} title={`日期：${taskText}`} onClose={onClose}>
    <div className="flex flex-col gap-3">
      <TaskDateFields
        dates={dates}
        ownership={ownership}
        today={today}
        onChange={onChange}
      />

      <div className="flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white transition-opacity hover:opacity-90"
        >
          完成
        </button>
      </div>
    </div>
  </Modal>
);

export default TaskDateDialog;
