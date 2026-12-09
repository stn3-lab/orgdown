/**
 * Tasks and the time recorded against them.
 *
 * A task stays where it was written — toggling one writes back to its entry — so
 * everything here is a view over the snapshot rather than a second place tasks
 * can live. The clock readings are grouped with the tasks because a total is
 * keyed by the task it belongs to (`taskClockKey`).
 */

import {
  documentId,
  extractTasks,
  parseDocumentId,
  readClockIntervals,
  runningClockOf,
  subtreeClockMinutes,
  taskClockRange,
  type OrgTask,
  type TaskPlanningLine,
} from '@orgdown/orgdown-core';
import { buildTaskList, type TaskListEntry } from '@orgdown/orgdown-index';
import {
  taskClockKey,
  type IndexedDocument,
  type JournalRepository,
  type WorkspaceTask,
  type WorkspaceTaskList,
} from './journal-types';
import type { JournalContext } from './journal-context';

/**
 * Gives the tasks of a document the dates the document itself carries.
 *
 * A task that wrote its own planning line keeps it; everything else inherits the
 * document's, which for a journal entry is the line above its properties drawer.
 *
 * @param tasks - Tasks read from the document's text.
 * @param planning - The dates the document states, or `null`.
 * @returns The tasks, dated.
 */
const withInheritedDates = (
  tasks: readonly OrgTask[],
  planning: TaskPlanningLine | null,
): readonly OrgTask[] =>
  planning === null
    ? tasks
    : tasks.map((task) =>
        task.scheduled !== null || task.deadline !== null
          ? task
          : {
              ...task,
              scheduled: planning.scheduled,
              deadline: planning.deadline,
            },
      );

/**
 * Builds the task and time-total commands.
 * @param context - The repository's shared state.
 * @returns The task list, the running clock and per-task totals.
 */
export const createTaskCommands = (
  context: JournalContext,
): Pick<
  JournalRepository,
  'tasks' | 'runningClock' | 'clockTotals' | 'clockSubtreeTotals'
> => ({
  tasks: async (): Promise<WorkspaceTaskList> => {
    const { documents } = await context.readSnapshot();
    const bySource = new Map(
      documents.map((document) => [documentId(document.kind, document.id), document]),
    );

    /*
     * Entries first, then notes: the journal is where a task is usually
     * written, and a note's tasks belong together under its title in the view.
     */
    const sources: readonly IndexedDocument[] = [
      ...documents.filter((document) => document.kind === 'journal'),
      ...documents.filter((document) => document.kind === 'note'),
    ];

    const list = buildTaskList(
      sources.map((document) => ({
        entryId: documentId(document.kind, document.id),
        day: document.day,
        /*
         * An entry's own dates are inherited by the tasks written in it, the
         * same way a heading's are by the checkboxes under it: the entry *is*
         * the block. Without this, a date set from the task list would be
         * written into the file and then be invisible to the list that wrote
         * it.
         */
        tasks: withInheritedDates(
          extractTasks(document.text, document.taskKeywords),
          document.planning,
        ),
      })),
    );

    const attach = (entry: TaskListEntry): WorkspaceTask | null => {
      const document = bySource.get(entry.entryId);
      const parsed = parseDocumentId(entry.entryId);
      return document === undefined || parsed === null
        ? null
        : {
            kind: parsed.kind,
            id: parsed.id,
            label: document.label,
            day: document.day,
            task: entry.task,
            steps: entry.steps,
          };
    };
    const open = list.open.map(attach).filter((task): task is WorkspaceTask => task !== null);
    const done = list.done.map(attach).filter((task): task is WorkspaceTask => task !== null);

    return { open, done, total: open.length + done.length };
  },

  runningClock: async () => {
    const { documents } = await context.readSnapshot();

    /*
     * Entries first, then notes, for the same reason the task list orders them
     * that way: a clock the user started in the journal is the common case, and
     * reading the snapshot in one order keeps the answer stable.
     */
    const sources: readonly IndexedDocument[] = [
      ...documents.filter((document) => document.kind === 'journal'),
      ...documents.filter((document) => document.kind === 'note'),
    ];

    for (const document of sources) {
      for (const task of extractTasks(document.text, document.taskKeywords)) {
        const clock = runningClockOf(document.text, task.lineIndex);
        if (clock !== null) {
          return {
            kind: document.kind,
            id: document.id,
            label: document.label,
            day: document.day,
            task,
            clock,
          };
        }
      }
    }

    return null;
  },

  clockTotals: async (options) => {
    const { documents } = await context.readSnapshot();
    const totals = new Map<string, number>();

    for (const document of documents) {
      for (const task of extractTasks(document.text, document.taskKeywords)) {
        const clocks = readClockIntervals(
          document.text,
          taskClockRange(document.text, task.lineIndex),
          options,
        );
        if (clocks.length === 0) {
          continue;
        }
        const minutes = clocks.reduce((total, clock) => total + clock.minutes, 0);
        if (minutes > 0) {
          totals.set(taskClockKey(document.kind, document.id, task.lineIndex), minutes);
        }
      }
    }

    return totals;
  },

  clockSubtreeTotals: async (options) => {
    const { documents } = await context.readSnapshot();
    const totals = new Map<string, number>();

    for (const document of documents) {
      /*
       * The subtree sum answers for **every** headline, including one that
       * carries no keyword — a subtree has time whether or not somebody
       * declared it a task. The map is then narrowed to the headlines this
       * application's lists can show, so its keys are a subset of
       * `clockTotals`'s and the two can be read side by side (`ADR-0189`).
       */
      const sums = subtreeClockMinutes(document.text, options);
      if (sums.size === 0) {
        continue;
      }
      for (const task of extractTasks(document.text, document.taskKeywords)) {
        if (task.kind !== 'headline') {
          continue;
        }
        const minutes = sums.get(task.lineIndex) ?? 0;
        if (minutes > 0) {
          totals.set(taskClockKey(document.kind, document.id, task.lineIndex), minutes);
        }
      }
    }

    return totals;
  },
});
