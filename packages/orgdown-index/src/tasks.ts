/**
 * The task list, derived from content (`F-TPM-001`).
 *
 * A view, not a store: the tasks themselves are checkbox lines living in the
 * journal, and this module only gathers them into the two lists a user acts on.
 * Deleting it loses nothing but the gathering.
 */

/** Which of Org's two shapes a task was written in (mirrors core's). */
export type IndexedTaskKind = 'checkbox' | 'headline';

/** A planning date, as far as a list needs it (mirrors core's). */
export interface IndexedTaskPlanning {
  /** Local day the timestamp names, `YYYY-MM-DD`. */
  readonly day: string;
  /** Repeater inside the timestamp, e.g. `+1w`. */
  readonly repeater: string | null;
}

/**
 * A task as found in a block.
 *
 * Structurally identical to `OrgTask` in `@orgdown/orgdown-core` on purpose:
 * extraction is parsing and belongs there, and the two shapes having the same
 * fields is what lets core's output travel through this package untouched.
 */
export interface IndexedTask {
  readonly text: string;
  readonly done: boolean;
  readonly partial: boolean;
  /** Which of the three states the task is in (`F-TPM-003`). */
  readonly state: 'open' | 'doing' | 'done';
  /** The headline's keyword, or `null` for a checkbox. */
  readonly keyword: string | null;
  readonly lineIndex: number;
  /** Which of Org's two shapes it was written in. */
  readonly kind: IndexedTaskKind;
  /** Priority cookie, inherited from the enclosing heading for a checkbox. */
  readonly priority: 'A' | 'B' | 'C' | null;
  /** `SCHEDULED:` date, or `null`. */
  readonly scheduled: IndexedTaskPlanning | null;
  /** `DEADLINE:` date, or `null`. */
  readonly deadline: IndexedTaskPlanning | null;
  /**
   * When it was finished, or `null` (`F-TPM-001` AC4, `ADR-0041`).
   *
   * Carried because the two shapes are the same shape: a task read from the file
   * and a task read from here have to answer the same questions, and a field that
   * existed in one of them would make every caller ask which it was holding.
   */
  readonly closed: { readonly day: string; readonly time: string | null } | null;
  /**
   * Whether the document declared this task's state as one that is not a next
   * action — `WAITING`, `SOMEDAY` (`F-TPM-001`, `parkedKeywords`).
   */
  readonly parked: boolean;
  /** Line of the task this one is a step of, or `null` when it is a task. */
  readonly parentLineIndex: number | null;
}

/** A block of content and the tasks it contains. */
export interface TaskSource {
  /** Stable identifier of the block. */
  readonly entryId: string;
  /** Local day the block belongs to, `YYYY-MM-DD`. */
  readonly day: string;
  readonly tasks: readonly IndexedTask[];
}

/** A task together with where it came from. */
export interface TaskListEntry {
  readonly entryId: string;
  readonly day: string;
  readonly task: IndexedTask;
  /**
   * Steps of this task, in document order.
   *
   * A step is not a task: it is part of one, and listing it beside its parent
   * would show the same piece of work twice.
   */
  readonly steps: readonly IndexedTask[];
}

/** Tasks split into what is left to do and what is finished. */
export interface TaskList {
  readonly open: readonly TaskListEntry[];
  readonly done: readonly TaskListEntry[];
  /** Every task found, open or finished. */
  readonly total: number;
}

/**
 * Gathers tasks from blocks.
 *
 * Source order is preserved rather than re-sorted, so the caller decides what
 * "first" means — the journal passes newest-first and the list follows it.
 *
 * A partial box counts as open: `[-]` means started, and hiding it in the
 * finished list would lose the thing the user is in the middle of.
 *
 * @param sources - Blocks and their tasks.
 * @returns The gathered list.
 */
export const buildTaskList = (sources: readonly TaskSource[]): TaskList => {
  const open: TaskListEntry[] = [];
  const done: TaskListEntry[] = [];

  for (const source of sources) {
    const stepsByParent = new Map<number, IndexedTask[]>();
    for (const task of source.tasks) {
      if (task.parentLineIndex === null) {
        continue;
      }
      const existing = stepsByParent.get(task.parentLineIndex);
      if (existing === undefined) {
        stepsByParent.set(task.parentLineIndex, [task]);
      } else {
        existing.push(task);
      }
    }

    for (const task of source.tasks) {
      if (task.parentLineIndex !== null) {
        continue;
      }
      const entry: TaskListEntry = {
        entryId: source.entryId,
        day: source.day,
        task,
        steps: stepsByParent.get(task.lineIndex) ?? [],
      };
      if (task.done) {
        done.push(entry);
      } else {
        open.push(entry);
      }
    }
  }

  return { open, done, total: open.length + done.length };
};
