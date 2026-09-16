/**
 * The board: the tasks of the open list, arranged by state (`F-TPM-003`).
 *
 * A board is not a second task store and not a second list. The lists in the
 * rail answer "which tasks"; the board answers "where is each one standing",
 * and both read the same array. That is what keeps a card from existing on the
 * board and nowhere else.
 *
 * Every column is a state Org can actually write, so dropping a card is a real
 * edit rather than a label kept on the side:
 *
 * | Column | Checkbox | Headline |
 * | :--- | :--- | :--- |
 * | 待办 | `[ ]` | the document's first open keyword (`TODO`) |
 * | 进行中 | `[-]` | the document's second open keyword (`DOING`) |
 * | 已完成 | `[x]` | the document's done keyword (`DONE`) |
 *
 * The middle column has two spellings because the two shapes have different
 * vocabularies: a checkbox has Org's own "started" mark, and a headline has
 * whatever the document declared after its first open keyword (`keywords.ts`).
 */

import type { TaskState } from '@orgdown/orgdown-core';
import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { documentHref } from '@/shared/lib/org/document-href';
import { dueBucketOf } from '@/shared/lib/date/task-due';
import { isImportant, isPlanned, itemKey, sortByDue, type TaskListView } from './task-lists';

/** The states a board has columns for, in the order work moves through them. */
export const BOARD_STATES: readonly TaskState[] = ['open', 'doing', 'done'];

/**
 * How many cards a column shows before it says how many are left.
 *
 * A year of finished tasks is not something to render: the column is a place to
 * see and to move work, and everything past this is a count.
 */
export const BOARD_COLUMN_LIMIT = 50;

/** What each column is called. */
const COLUMN_TITLES: Readonly<Record<TaskState, string>> = {
  open: '待办',
  doing: '进行中',
  done: '已完成',
};

/** What each column means in the file, so a drop is never a mystery. */
const COLUMN_HINTS: Readonly<Record<TaskState, string>> = {
  open: '勾选框写 `[ ]`；标题任务写文档的第一个未完成关键词',
  doing: '勾选框写 `[-]`；标题任务写文档声明的第二个未完成关键词（如第 2 个是 `DOING`）',
  done: '勾选框写 `[x]`；标题任务写文档的已完成关键词',
};

/** One column of the board. */
export interface BoardColumn {
  /** The state every card in the column is in. */
  readonly state: TaskState;
  /** What the column is called. */
  readonly title: string;
  /** What the state looks like in a file. */
  readonly hint: string;
  /** The cards to show. */
  readonly items: readonly WorkspaceTask[];
  /** How many cards the column holds beyond the ones shown. */
  readonly hidden: number;
}

/** Where a task is written, for the card's link back to it. */
export const taskSourceHref = (item: WorkspaceTask): string =>
  documentHref(item.kind, item.id);

/**
 * The tasks the open list holds, whatever state they are in.
 *
 * The list's own rule, applied to both halves: a board that showed fewer tasks
 * than the list beside it would be a different answer to the same question, and
 * the user would have no way to tell which one lied.
 *
 * @param view - The list that is open.
 * @param tasks - Everything the workspace has, open and finished.
 * @param options - Today's day and the keys the user put on today's list.
 * @returns The tasks that belong on the board.
 */
export const boardItemsFor = (
  view: TaskListView,
  tasks: {
    readonly open: readonly WorkspaceTask[];
    readonly done: readonly WorkspaceTask[];
  },
  options: { readonly today: string; readonly myDayKeys: readonly string[] },
): readonly WorkspaceTask[] => {
  const all = [...tasks.open, ...tasks.done];

  if (view === 'all') {
    return all;
  }

  if (view === 'planned') {
    return all.filter(isPlanned);
  }

  if (view === 'important') {
    return all.filter(isImportant);
  }

  const chosen = new Set(options.myDayKeys);
  return all.filter((item) => {
    if (chosen.has(itemKey(item))) {
      return true;
    }
    // The suggestions are the day's, and something already finished is not a
    // suggestion for it.
    if (item.task.done) {
      return false;
    }
    const bucket = dueBucketOf(item.task, options.today);
    return bucket === 'overdue' || bucket === 'today';
  });
};

/**
 * Splits tasks into the three columns.
 *
 * Every column is returned even when it is empty: an empty column is where the
 * work goes next, which is the one thing a board has that a list does not.
 *
 * @param items - The tasks the open list holds.
 * @returns One column per state, in order.
 */
export const boardColumns = (items: readonly WorkspaceTask[]): readonly BoardColumn[] =>
  BOARD_STATES.map((state) => {
    const inColumn = sortByDue(items.filter((item) => item.task.state === state));
    return {
      state,
      title: COLUMN_TITLES[state],
      hint: COLUMN_HINTS[state],
      items: inColumn.slice(0, BOARD_COLUMN_LIMIT),
      hidden: Math.max(0, inColumn.length - BOARD_COLUMN_LIMIT),
    };
  });
