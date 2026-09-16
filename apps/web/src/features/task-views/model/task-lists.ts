/**
 * The lists a task view offers (`F-TPM-001`, modelled on Microsoft To Do).
 *
 * To Do's structure is the part worth copying: a handful of *smart* lists that
 * answer a question, rather than a filter builder the user has to operate.
 *
 * * **My Day** — what I decided to do today. A decision, not a property.
 * * **Planned** — everything with a date, grouped the way a calendar reads.
 * * **Important** — the tasks the user marked as mattering most.
 * * **Tasks** — everything, grouped by where it was written.
 *
 * Every one of them is derived from the same list of tasks, so a task cannot
 * appear in one and be missing from another for a reason nobody can explain.
 */

import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import {
  DUE_BUCKETS,
  DUE_BUCKET_LABELS,
  dueBucketOf,
  dueDayOf,
  type DueTone,
} from '@/shared/lib/date/task-due';

/** Which smart list is on screen. */
export type TaskListView = 'my-day' | 'planned' | 'waiting' | 'important' | 'all';

/** The lists, in the order they are offered. */
export const TASK_VIEWS: readonly {
  readonly value: TaskListView;
  readonly label: string;
  readonly description: string;
}[] = [
  { value: 'my-day', label: '我的一天', description: '今天打算做的事，每天重置' },
  { value: 'planned', label: '计划', description: '所有带日期的事' },
  /*
   * The third question a day asks (`ADR-0146`): "what am I waiting on". It sits
   * beside the plan because it is the same axis — when, and whether it is moving
   * at all — and apart from it because a waiting task is the one thing that must
   * *not* be counted as today's work.
   */
  { value: 'waiting', label: '等待 / 搁置', description: '等别人或等条件的，不算今天的活' },
  { value: 'important', label: '重要', description: '标为 #A 的事' },
  { value: 'all', label: '全部', description: '工作区里的所有待办' },
];

/** The list `/tasks` opens on, and the one that needs no query string. */
export const DEFAULT_TASK_VIEW: TaskListView = 'my-day';

/**
 * Whether a query string value names a list.
 * @param value - Candidate value.
 * @returns `true` when it is one of the lists.
 */
const isTaskListView = (value: string | null): value is TaskListView =>
  TASK_VIEWS.some((option) => option.value === value);

/**
 * Reads a list out of an address.
 *
 * The address is where the choice lives, so a link, a reload and the back
 * button all land on the same list. An absent or unrecognised value is the
 * default rather than an error: a URL is something a user can type.
 *
 * @param value - The `list` query parameter, if there was one.
 * @returns The list to show.
 */
export const parseTaskListView = (value: string | null): TaskListView =>
  isTaskListView(value) ? value : DEFAULT_TASK_VIEW;

/**
 * The address of a list.
 *
 * The default list keeps the bare `/tasks`, so the most common destination
 * also has the shortest address.
 *
 * @param view - List to link to.
 * @returns A path, ready for a link.
 */
export const taskViewHref = (view: TaskListView): string =>
  view === DEFAULT_TASK_VIEW ? '/tasks' : `/tasks?list=${view}`;

/** One heading's worth of tasks. */
export interface TaskSection {
  /** Stable key for rendering. */
  readonly key: string;
  /** What the section is called. */
  readonly title: string;
  /** Whether the title is a day to format, or text to show as it is. */
  readonly format: 'day' | 'text';
  /** How loudly the heading is stated, when the section is a date. */
  readonly tone: DueTone;
  readonly items: readonly WorkspaceTask[];
}

/** Whether a task is one the user marked as mattering most. */
export const isImportant = (item: WorkspaceTask): boolean => item.task.priority === 'A';

/** Whether a task carries any date at all. */
export const isPlanned = (item: WorkspaceTask): boolean => dueDayOf(item.task) !== null;

/**
 * Whether the document put this task in a state that is not a next action.
 *
 * `WAITING`, `SOMEDAY` and words like them (`parkedKeywords`): work that is
 * neither done nor something to pick up now. The agenda's job is to keep those
 * off the day's plate, and to hold them somewhere they can still be found.
 *
 * @param item - Task to test.
 * @returns `true` when it is parked.
 */
export const isParked = (item: WorkspaceTask): boolean => item.task.parked;

/** What the section of parked tasks is called. */
export const PARKED_SECTION_TITLE = '等待 / 搁置';

/**
 * Orders tasks by when they are due, undated last.
 *
 * The order matters most in the lists that are not already grouped by date:
 * what is late comes before what is due, and what has no date comes last.
 *
 * @param items - Tasks to order.
 * @returns A new array; the input is left alone.
 */
export const sortByDue = (items: readonly WorkspaceTask[]): readonly WorkspaceTask[] =>
  [...items].sort((left, right) => {
    const leftDay = dueDayOf(left.task) ?? '9999-12-31';
    const rightDay = dueDayOf(right.task) ?? '9999-12-31';
    return leftDay === rightDay ? 0 : leftDay < rightDay ? -1 : 1;
  });

/**
 * Groups tasks the way the source reads: journal tasks by day, note tasks by
 * the note they live in.
 * @param items - Tasks to group.
 * @returns Sections in first-seen order.
 */
export const groupBySource = (items: readonly WorkspaceTask[]): readonly TaskSection[] => {
  const sections = new Map<string, WorkspaceTask[]>();

  for (const item of items) {
    const key = item.kind === 'note' ? `note:${item.label}` : `day:${item.day || 'none'}`;
    const existing = sections.get(key);
    if (existing === undefined) {
      sections.set(key, [item]);
    } else {
      existing.push(item);
    }
  }

  return [...sections.entries()].map(([key, group]) => ({
    key,
    title: group[0]?.kind === 'note' ? (group[0]?.label ?? '') : (group[0]?.day ?? ''),
    format: group[0]?.kind === 'note' ? ('text' as const) : ('day' as const),
    tone: 'none' as const,
    items: group,
  }));
};

/**
 * Groups tasks by when they are due.
 * @param items - Tasks to group.
 * @param today - Local day, `YYYY-MM-DD`.
 * @returns Sections for the buckets that have tasks.
 */
export const groupByDue = (
  items: readonly WorkspaceTask[],
  today: string,
): readonly TaskSection[] =>
  DUE_BUCKETS.map((bucket) => ({
    key: `due:${bucket}`,
    title: DUE_BUCKET_LABELS[bucket],
    format: 'text' as const,
    tone: (bucket === 'overdue'
      ? 'overdue'
      : bucket === 'today'
        ? 'today'
        : bucket === 'none'
          ? 'none'
          : 'soon') as DueTone,
    // Parked work is not part of the plan: it has its own section below.
    items: items.filter((item) => !isParked(item) && dueBucketOf(item.task, today) === bucket),
  })).filter((section) => section.items.length > 0);

/**
 * The parked tasks of a set, as one section.
 *
 * They are kept rather than hidden: "waiting on Sam" is a real answer to "why is
 * this not moving", and a list that dropped them would make the user keep the
 * fact in their head instead (`F-TPM-001`, the agenda's waiting corner).
 *
 * @param items - Tasks to sift.
 * @returns One section, or none when nothing is parked.
 */
export const parkedSection = (items: readonly WorkspaceTask[]): readonly TaskSection[] => {
  const parked = sortByDue(items.filter(isParked));
  return parked.length === 0
    ? []
    : [
        {
          key: 'planned:parked',
          title: PARKED_SECTION_TITLE,
          format: 'text' as const,
          tone: 'none' as const,
          items: parked,
        },
      ];
};

/**
 * The parked tasks alone, under no heading (`ADR-0146`).
 *
 * The waiting list **is** the waiting corner, so a section titled after the page
 * would say the same two words twice, sixty pixels apart. The rule that the list
 * is built on is in its empty state, where somebody who cannot see any tasks is
 * the person who needs it.
 *
 * @param items - Tasks to sift.
 * @returns One untitled section, or none when nothing is parked.
 */
export const waitingSection = (items: readonly WorkspaceTask[]): readonly TaskSection[] => {
  const parked = sortByDue(items.filter(isParked));
  return parked.length === 0
    ? []
    : [
        {
          key: 'waiting',
          title: '',
          format: 'text' as const,
          tone: 'none' as const,
          items: parked,
        },
      ];
};

/**
 * Works out what a list shows.
 *
 * My Day is the only list with two parts: what the user put there, and what the
 * day suggests (`F-TPM-001` US-TPM-001.3). The suggestions are the same idea as
 * To Do's "建议": late or due today, and not already chosen.
 *
 * @param view - List on screen.
 * @param items - Every open task.
 * @param options - Today's day and the keys the user chose.
 * @returns Sections to render, empty when the list has nothing.
 */
export const sectionsFor = (
  view: TaskListView,
  items: readonly WorkspaceTask[],
  options: { readonly today: string; readonly myDayKeys: readonly string[] },
): readonly TaskSection[] => {
  const { today, myDayKeys } = options;

  if (view === 'all') {
    return groupBySource(items);
  }

  if (view === 'planned') {
    return [...groupByDue(items, today), ...parkedSection(items)];
  }

  /*
   * The waiting list is the parked section on its own (`ADR-0146`): the plan
   * answers "when", and this answers "what is not moving, and why it is not on
   * today's plate". It is the same section the plan ends with, so the two
   * cannot disagree about what counts as parked.
   */
  if (view === 'waiting') {
    return waitingSection(items);
  }

  if (view === 'important') {
    const important = sortByDue(items.filter(isImportant));
    return important.length === 0
      ? []
      : [{ key: 'important', title: '重要', format: 'text' as const, tone: 'none', items: important }];
  }

  const chosen = new Set(myDayKeys);
  const picked = sortByDue(items.filter((item) => chosen.has(itemKey(item))));
  const suggested = sortByDue(
    items.filter((item) => {
      if (chosen.has(itemKey(item))) {
        return false;
      }
      const bucket = dueBucketOf(item.task, today);
      // A parked task is never suggested: the document says it is not a next
      // action, and suggesting it would be the agenda disagreeing with the file.
      return !isParked(item) && (bucket === 'overdue' || bucket === 'today');
    }),
  );

  return [
    ...(picked.length === 0
      ? []
      : [
          {
            key: 'my-day:chosen',
            title: '今天的清单',
            format: 'text' as const,
            tone: 'none' as const,
            items: picked,
          },
        ]),
    ...(suggested.length === 0
      ? []
      : [
          {
            key: 'my-day:suggested',
            title: '建议',
            format: 'text' as const,
            tone: 'none' as const,
            items: suggested,
          },
        ]),
  ];
};

/**
 * The key that identifies a task in a saved selection.
 * @param item - Task to identify.
 * @returns The key.
 */
export const itemKey = (item: WorkspaceTask): string =>
  `${item.kind}:${item.id}:${item.task.lineIndex}`;

/**
 * Counts what each list would show, for the rail.
 * @param items - Every open task.
 * @param options - Today's day and the keys the user chose.
 * @returns One count per list.
 */
export const countsFor = (
  items: readonly WorkspaceTask[],
  options: { readonly today: string; readonly myDayKeys: readonly string[] },
): Readonly<Record<TaskListView, number>> => {
  const chosen = new Set(options.myDayKeys);

  return {
    'my-day':
      items.filter((item) => chosen.has(itemKey(item))).length +
      items.filter((item) => {
        if (chosen.has(itemKey(item))) {
          return false;
        }
        const bucket = dueBucketOf(item.task, options.today);
        // Same rule as the list itself: what the document parked is not suggested.
        return !isParked(item) && (bucket === 'overdue' || bucket === 'today');
      }).length,
    // Everything the plan list holds: the dated work and the parked corner,
    // which is where an undated `WAITING` task lives.
    planned: items.filter((item) => isPlanned(item) || isParked(item)).length,
    // The waiting list is the parked corner by itself.
    waiting: items.filter(isParked).length,
    important: items.filter(isImportant).length,
    all: items.length,
  };
};
