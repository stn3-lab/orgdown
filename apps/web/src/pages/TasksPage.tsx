import { useEffect, useMemo, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import {
  ChevronDown,
  ChevronRight,
  KanbanSquare,
  List,
  NotebookPen,
  Plus,
  Sun,
} from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  rescheduleTask,
  setTaskState,
  toggleCheckboxOnLine,
  toggleTaskKeyword,
  formatClockDuration,
  parsePlanningLine,
  planningDatesOf,
  planningOwnership,
  setPlanningDate,
  setPlanningEntry,
  type PlanningKind,
  type TaskState,
} from '@orgdown/orgdown-core';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import type { WorkspaceTask } from '@/entities/journal-entry/api/journal-repository';
import { formatCardDay, formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import type { TasksLayout } from '@/shared/lib/settings/workspace-settings';
import { boardColumns, boardItemsFor } from '@/features/task-views/model/board';
import TaskBoard from '@/features/task-views/components/TaskBoard';
import TaskDateDialog from '@/features/task-views/components/TaskDateDialog';
import TaskPanel, { type TaskPanelDates } from '@/features/task-views/components/TaskPanel';
import { DUE_TONE_CLASSES } from '@/shared/components/due-tone-classes';
import { useDeclareChatContext } from '@/features/universal-chat/model/declared-context';
import type { ChatContextItem } from '@/features/universal-chat/model/context';
import { TASK_VIEW_ICONS } from '@/features/task-views/components/task-view-icons';
import { DEFAULT_DEADLINE_WARNING_DAYS, describeDue } from '@/shared/lib/date/task-due';
import {
  countsFor,
  DEFAULT_TASK_VIEW,
  itemKey,
  parseTaskListView,
  sectionsFor,
  TASK_VIEWS,
  type TaskListView,
} from '@/features/task-views/model/task-lists';
import { useMyDay } from '@/features/task-views/store/my-day-context';
import ClockButton from '@/features/time-tracking/components/ClockButton';
import { useTimeTracking } from '@/features/time-tracking/hooks/use-time-tracking';
import { isStaleClock } from '@/features/time-tracking/model/stale-clock';
import { newIntervalDraft } from '@/features/time-tracking/model/clock-input';
import ClockRecordsDialog from '@/features/time-tracking/components/ClockRecordsDialog';
import type { OrgClockInterval } from '@orgdown/orgdown-core';
import {
  PAGE_ICON_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PageBody,
  PageIdentity,
  PageShell,
  PageToolbar,
} from '@/shared/components/layouts/PageFrame';
import { ACTIVE_PILL_CLASS, QUIET_CHOICE_CLASS } from '@/shared/components/ui/surface';
import { taskClockKey } from '@/entities/journal-entry/api/journal-repository';
import { documentHref } from '@/shared/lib/org/document-href';
import OverflowMenu from '@/shared/components/OverflowMenu';
import { isImeComposing } from '@/shared/lib/dom/ime';
import { plainLine } from '@/shared/lib/text/preview';

/**
 * What to say when a list is empty.
 *
 * The my-day sentence used to point at 「下面的建议」, which is a section of the
 * very list that is empty: the advice could only ever appear when there was
 * nothing below it (`ADR-0181`). What is true depends on whether the workspace
 * holds any open work at all — and that is `counts.all`.
 */
const emptyMessage = (view: TaskListView, openTasks: number): string => {
  switch (view) {
    case 'my-day':
      return openTasks === 0
        ? '今天还没有安排。'
        : '今天没有到期的事。';
    case 'planned':
      return '没有带日期的事。';
    case 'waiting':
      return '没有等待中的事。';
    case 'important':
      return '没有重要的事。';
    case 'all':
      return '没有未完成的待办。';
  }
};

/**
 * The task's words as a reader sees them.
 *
 * The file keeps link and emphasis syntax; a row that printed it made an
 * internal link look like an address nobody could follow. Writes and drag
 * payloads keep using {@link WorkspaceTask.task.text}.
 *
 * @param item - Task from the workspace snapshot.
 * @returns The readable title.
 */
const readableTaskTitle = (item: WorkspaceTask): string => plainLine(item.task.text);

/** What the inline composer invites, per list. */
const ADD_PLACEHOLDERS: Readonly<Record<TaskListView, string>> = {
  'my-day': '添加今天要做的事…',
  planned: '添加待办…',
  waiting: '添加待办…',
  important: '添加待办…',
  all: '添加待办…',
};

/**
 * The task view (`F-TPM-001`), arranged the way Microsoft To Do arranges one.
 *
 * The four smart lists — My Day, Planned, Important, All — are rows of the
 * application's rail, and this page is what the open one contains. A list
 * answers a question rather than being a filter the user has to build, which is
 * the part of To Do's model worth copying: the work is deciding what to do, not
 * configuring a query.
 *
 * @returns The rendered page.
 */
const TasksPage = () => {
  const { status, settings, updateSettings } = useWorkspace();
  const isReady = status !== 'resolving';

  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
  const myDay = useMyDay();

  const [isDoneOpen, setIsDoneOpen] = useState(false);
  const [draft, setDraft] = useState('');
  /** What the last move did, or why it changed nothing (`F-TPM-003`). */
  const [notice, setNotice] = useState('');
  /** Tasks whose steps are open, by key. */
  const [openSteps, setOpenSteps] = useState<ReadonlySet<string>>(new Set());
  /**
   * The row whose dates are being edited, with what the file says about them.
   *
   * Held as the read result rather than as the task alone: the dialog has to
   * show which line the dates belong to (`ADR-0029`), and that is a fact about
   * the document, not about the row.
   */
  const [dateTarget, setDateTarget] = useState<{
    readonly item: WorkspaceTask;
    readonly dates: {
      readonly scheduled: string | null;
      readonly deadline: string | null;
    };
    readonly ownership: 'own' | 'block' | null;
  } | null>(null);
  /**
   * The stale clock the user has already answered "it is still running" to.
   *
   * A question asked twice is a question nobody reads: answering it once is a
   * decision, and the page forgets only when the clock itself changes.
   */
  const [settledClock, setSettledClock] = useState<string | null>(null);

  /*
   * The list a person is on is addressable, so a refresh, a back button or a
   * link keeps them where they were. To Do treats each list as a place, and a
   * place has an address. The rail reads the same value from the same address,
   * which is what lets the two agree without talking to each other.
   */
  const [searchParams, setSearchParams] = useSearchParams();
  const currentView = parseTaskListView(searchParams.get('list'));

  const chooseView = useMemoizedFn((next: TaskListView) => {
    const params = new URLSearchParams(searchParams);
    if (next === DEFAULT_TASK_VIEW) {
      params.delete('list');
    } else {
      params.set('list', next);
    }
    // `replace` rather than push: browsing lists should not fill the back
    // stack with stops the user never meant to return to.
    setSearchParams(params, { replace: true });
  });

  const today = toLocalDay(new Date());
  /*
   * Org's `org-deadline-warning-days`, from the workspace: how many days ahead a
   * promise on the list says how close it is (`F-TPM-001`).
   */
  const warningDays = settings.deadlineWarningDays ?? DEFAULT_DEADLINE_WARNING_DAYS;

  /* Tasks are written by other programs as readily as by this one (`F-DP-005`). */
  const revision = useWorkspaceRevision();
  const { data, error, refresh } = useRequest(
    async () => (isReady ? repository.tasks() : undefined),
    { refreshDeps: [repository, isReady, revision] },
  );

  const reload = useMemoizedFn(() => {
    void refresh();
  });

  // Memoised because three things below hang off them, and `?? []` would hand
  // each of them a new array on every render.
  const open = useMemo(() => data?.open ?? [], [data]);
  const done = useMemo(() => data?.done ?? [], [data]);

  /**
   * Where a recorded interval can be filed instead (`ADR-0182`).
   *
   * The tasks the workspace is working on, without the one the clock is on now:
   * a clock belongs to a task, and the candidates a person recognises are the
   * ones on this page rather than every heading in every file. A task whose line
   * has moved since the list was read is checked again before the write happens.
   *
   * @param task - The task the clock is recorded under, or `null`.
   * @returns The other tasks, in the list's own order.
   */
  const clockMoveTargets = useMemoizedFn((task: WorkspaceTask | null) =>
    task === null
      ? []
      : open.filter(
          (candidate) =>
            !(
              candidate.kind === task.kind &&
              candidate.id === task.id &&
              candidate.task.lineIndex === task.task.lineIndex
            ),
        ),
  );

  /*
   * A key points at a line, so an edit that moves a task leaves the old key
   * behind. Cleaning up on read keeps today's list honest instead of showing a
   * task that no longer exists.
   */
  useEffect(() => {
    if (data === undefined) {
      return;
    }
    myDay.prune(new Set(open.map(itemKey)));
  }, [data, open, myDay]);

  const counts = useMemo(
    () => countsFor(open, { today, myDayKeys: myDay.keys }),
    [open, today, myDay.keys],
  );

  /*
   * The clock (`F-TPM-007`): what is running, what each task has recorded, and
   * the four writes. A task list is where a clock is started, so this is the page
   * that has to carry the control.
   */
  const clock = useTimeTracking();
  const runningKey =
    clock.running === null
      ? null
      : `${clock.running.kind}:${clock.running.id}#${clock.running.clock.lineIndex}`;
  const staleClock =
    clock.running !== null &&
    runningKey !== settledClock &&
    isStaleClock(clock.running.clock.startedAt, new Date());

  /*
   * The record of one task's clocks (`F-TPM-007` AC2.1/AC2.2), opened from a
   * row's menu. Read when it is opened rather than carried for every row: a page
   * that loaded every interval of every task would pay for the dialog nobody
   * opened.
   */
  /*
   * The task whose panel is open (`ADR-0124`), and what the file says about it.
   *
   * The read happens when the panel opens, not for every row: a page that read
   * every task's planning line and clock log to draw a list would pay for the
   * panel nobody opened — the same rule the two dialogs below follow.
   */
  const [panelFor, setPanelFor] = useState<WorkspaceTask | null>(null);
  const [panelDates, setPanelDates] = useState<TaskPanelDates | null>(null);
  const [panelRecords, setPanelRecords] = useState<readonly OrgClockInterval[]>([]);
  const [recordsFor, setRecordsFor] = useState<WorkspaceTask | null>(null);
  const [records, setRecords] = useState<readonly OrgClockInterval[]>([]);
  const readRecords = useMemoizedFn(async (task: WorkspaceTask) => {
    setRecords(await clock.intervalsOf(task));
  });
  /**
   * What the "补一条" form opens with, for the task in front of it (`ADR-0147`).
   *
   * Read at the moment the form opens rather than carried in state: the guess is
   * about *now*, and a value frozen when the page loaded would offer to record an
   * interval that ended an hour ago.
   */
  const newClockInterval = useMemoizedFn(
    (task: WorkspaceTask | null, intervals: readonly OrgClockInterval[]) =>
      newIntervalDraft({
        intervals,
        /*
         * Only a clock running on **this** task changes the guess: another
         * task's running clock says nothing about when this one was worked on.
         */
        runningSince:
          task !== null &&
          clock.running !== null &&
          clock.running.kind === task.kind &&
          clock.running.id === task.id
            ? clock.running.clock.startedAt
            : null,
        now: new Date(),
      }),
  );
  const openClockRecords = useMemoizedFn(async (task: WorkspaceTask) => {
    setRecordsFor(task);
    setRecords([]);
    // The day's machine record is read when the dialog opens: it is about *now*,
    // and a list read when the page loaded would be missing the hour since.
    clock.refreshRecorded();
    await readRecords(task);
  });
  const closeClockRecords = useMemoizedFn(() => {
    setRecordsFor(null);
    setRecords([]);
  });

  const sections = useMemo(
    () => sectionsFor(currentView, open, { today, myDayKeys: myDay.keys }),
    [currentView, open, today, myDay.keys],
  );
  /** How many of the tasks this list is showing are still open. */
  const openCount = sections.reduce((total, section) => total + section.items.length, 0);

  /*
   * The same tasks as the list, arranged by state (`F-TPM-003`). Both read the
   * array above, so a card cannot be on the board and missing from the list.
   */
  const layout: TasksLayout = settings.tasksLayout ?? 'list';
  const switchLayout = useMemoizedFn((next: TasksLayout) => {
    void updateSettings({ tasksLayout: next });
  });
  const board = useMemo(
    () =>
      boardColumns(boardItemsFor(currentView, { open, done }, { today, myDayKeys: myDay.keys })),
    [currentView, open, done, today, myDay.keys],
  );

  const handleToggle = useMemoizedFn(
    async (item: WorkspaceTask, task: WorkspaceTask['task'] = item.task) => {
      // Org has two ways to write a task and they are toggled differently: a
      // checkbox flips a character, a headline flips its keyword.
      const isHeadline = task.kind === 'headline';

      /*
       * A repeating task is not finished by one turn of it (`F-TPM-005`): the
       * date moves on to the next occurrence and the task stays open, which is
       * what "every Monday" means and what Microsoft To Do shows when a
       * repeating task is ticked. The mark is on the *task*, not on a checkbox
       * that inherited a heading's date: that heading is a different task, and
       * one of its steps being done does not reschedule the block.
       */
      const repeats =
        isHeadline &&
        !task.done &&
        (task.deadline?.repeater ?? task.scheduled?.repeater ?? null) !== null;

      if (item.kind === 'note') {
        if (repeats) {
          await noteRepository.rescheduleTask(item.id, task.lineIndex, today);
        } else {
          await (isHeadline
            ? noteRepository.toggleTaskKeyword(item.id, task.lineIndex)
            : noteRepository.toggleTask(item.id, task.lineIndex));
        }
        reload();
        return;
      }

      const buckets = await repository.listBuckets();
      const refs = await repository.readEntries(buckets);
      const ref = refs.find((candidate) => candidate.entry.id === item.id);
      if (ref === undefined) {
        return;
      }
      await repository.update(
        ref,
        repeats
          ? rescheduleTask(ref.entry.content, task.lineIndex, today)
          : isHeadline
            ? toggleTaskKeyword(ref.entry.content, task.lineIndex)
            : toggleCheckboxOnLine(ref.entry.content, task.lineIndex),
      );
      reload();
    },
  );

  /**
   * Puts a task into a board column (`F-TPM-003` AC2).
   *
   * The same write as ticking a box: the file changes by one character for a
   * checkbox and by one word for a headline, and everything else in the file is
   * left as it was. Dropping a card where it already is does nothing at all
   * rather than writing the same bytes back.
   *
   * A document that cannot say the state is a real possibility — a headline
   * asked to be in progress in a file that never declared a second open keyword
   * — and the honest answer is to say so instead of writing a keyword Org would
   * not recognise.
   */
  const handleMove = useMemoizedFn(async (item: WorkspaceTask, state: TaskState) => {
    if (item.task.state === state) {
      return;
    }
    setNotice('');

    const changed =
      item.kind === 'note'
        ? await noteRepository.setTaskState(item.id, item.task.lineIndex, state)
        : await (async () => {
            const buckets = await repository.listBuckets();
            const refs = await repository.readEntries(buckets);
            const ref = refs.find((candidate) => candidate.entry.id === item.id);
            if (ref === undefined) {
              return false;
            }
            const next = setTaskState(ref.entry.content, item.task.lineIndex, state);
            if (next === ref.entry.content) {
              return false;
            }
            await repository.update(ref, next);
            return true;
          })();

    if (!changed) {
      setNotice(
        `「${readableTaskTitle(item)}」没有改动：这篇文档还没有声明这个状态。`,
      );
      return;
    }

    const target = board.find((column) => column.state === state);
    setNotice(`「${readableTaskTitle(item)}」已移到「${target?.title ?? state}」。`);
    reload();
  });

  /**
   * Adds a task by typing it, the way To Do does (`F-TPM-001`).
   *
   * The task is written where a task belongs — an entry in today's journal, as
   * a checkbox line — so it is content from the first moment and every other
   * view finds it for the same reason this one does. Adding it while looking at
   * My Day also puts it on today's list, because that is what the user just
   * said by typing there.
   */
  const handleAdd = useMemoizedFn(async () => {
    const text = draft.trim();
    if (text === '') {
      return;
    }

    const written = await repository.capture(`- [ ] ${text}`);
    setDraft('');
    if (written !== null && currentView === 'my-day') {
      myDay.add(`journal:${written.id}:0`);
    }
    reload();
  });

  const current = TASK_VIEWS.find((option) => option.value === currentView);

  /*
   * The chat may read the list that is on screen (`F-IA-009`, `ADR-0026`) —
   * one chip, one document made of the rows the user is looking at, dates
   * included. "Which of these should be today?" is a question about exactly
   * this material and nothing else.
   */
  const chatContext = useMemo<readonly ChatContextItem[]>(() => {
    const rows = sections.flatMap((section) => section.items);
    if (rows.length === 0) {
      return [];
    }

    const text = rows
      .map((item) => {
        const due = describeDue(item.task, today, warningDays);
        return [
          `- [${item.task.done ? 'x' : ' '}] ${item.task.text}`,
          item.task.priority === null ? '' : ` #${item.task.priority}`,
          due.tone === 'none' ? '' : ` · ${due.label}`,
          item.steps.length === 0
            ? ''
            : ` · 步骤 ${item.steps.filter((step) => step.done).length}/${item.steps.length}`,
        ].join('');
      })
      .join('\n');

    return [
      {
        id: `list:${currentView}`,
        label: `当前清单：${current?.label ?? '待办'}（${rows.length} 件）`,
        size: text.replace(/\s/gu, '').length,
        sources: [
          {
            label: `待办清单：${current?.label ?? '待办'}`,
            day: '',
            text,
          },
        ],
      },
    ];
  }, [sections, currentView, current?.label, today, warningDays]);

  useDeclareChatContext(chatContext);

  /**
   * One task.
   *
   * The sun button is the whole of To Do's "add to My Day": a decision made in
   * place, reversible in place, and gone tomorrow.
   */
  /** Whether this row is the task the workspace is timing. */
  const isRunningTask = (item: WorkspaceTask): boolean =>
    clock.running !== null &&
    clock.running.kind === item.kind &&
    clock.running.id === item.id &&
    clock.running.task.lineIndex === item.task.lineIndex;

  /** Minutes recorded against a row's task, `0` when it has none. */
  /** The repeat the file records, if it records one (`ADR-0014`). */
  const repeaterOf = (item: WorkspaceTask): string | null =>
    item.task.deadline?.repeater ?? item.task.scheduled?.repeater ?? null;

  const recordedMinutes = (item: WorkspaceTask): number =>
    clock.totals.get(taskClockKey(item.kind, item.id, item.task.lineIndex)) ?? 0;

  /**
   * What the row's whole subtree recorded, or `null` when that is not more.
   *
   * Returned as `null` rather than as an equal number so the interface has one
   * place to decide "is there a second fact here" (`ADR-0189`).
   */
  const subtreeMinutes = (item: WorkspaceTask): { readonly total: string } | null => {
    const minutes = clock.subtreeTotals.get(taskClockKey(item.kind, item.id, item.task.lineIndex));
    if (minutes === undefined || minutes <= recordedMinutes(item)) {
      return null;
    }
    return { total: formatClockDuration(minutes) };
  };

  /**
   * What the page says is in hand now (`ADR-0278`).
   *
   * The task the clock is running on, and only that: the block reports work
   * that is actually happening. Choosing a task the user has not started would
   * be the page deciding what to do next, which is a product decision this pass
   * deliberately does not make — the list's own order already says what is
   * first.
   */
  const focusItem: WorkspaceTask | null = (() => {
    if (layout !== 'list' || currentView === 'waiting') {
      return null;
    }
    return sections.flatMap((section) => section.items).find(isRunningTask) ?? null;
  })();

  const navigate = useNavigate();

  /** The journal entry a task was written in, or `null` when it is gone. */
  const findRef = useMemoizedFn(async (id: string) => {
    const refs = await repository.readEntries(await repository.listBuckets());
    return refs.find((candidate) => candidate.entry.id === id) ?? null;
  });

  /**
   * The two dates a row's document states, and which line they are written on.
   *
   * Two shapes, because the file has two: a **journal entry** keeps its planning
   * line above the properties drawer — outside the content the task list reads —
   * so the entry is the block every task inside it inherits from; a **note** keeps
   * the line among its own body lines, under the heading that owns it.
   *
   * @param item - The task to read about.
   * @returns What to show in the dialog, or `null` when the document is gone.
   */
  const readDates = useMemoizedFn(
    async (
      item: WorkspaceTask,
    ): Promise<{
      readonly dates: {
        readonly scheduled: string | null;
        readonly deadline: string | null;
      };
      readonly ownership: 'own' | 'block' | null;
    } | null> => {
      if (item.kind === 'journal') {
        const ref = await findRef(item.id);
        if (ref === null) {
          return null;
        }
        const line = ref.entry.planning;
        const parsed = line === null ? null : parsePlanningLine(line);
        return {
          dates: {
            scheduled: parsed?.scheduled?.day ?? null,
            deadline: parsed?.deadline?.day ?? null,
          },
          // Every task in an entry inherits the entry's dates: the entry is the
          // block, and changing them changes what the whole block says.
          ownership: 'block',
        };
      }

      const note = await noteRepository.read(item.id);
      if (note === null) {
        return null;
      }
      return {
        dates: planningDatesOf(note.body, item.task.lineIndex) ?? {
          scheduled: null,
          deadline: null,
        },
        ownership: planningOwnership(note.body, item.task.lineIndex),
      };
    },
  );

  /**
   * Opens the panel on a row (`ADR-0124`), having read what the file says.
   *
   * The same two reads the dialogs do — the planning line and the clock log —
   * because the panel shows the same two things; it just shows them as a place
   * beside the list rather than over it.
   */
  const isPanelTask = useMemoizedFn(
    (item: WorkspaceTask): boolean =>
      panelFor !== null &&
      panelFor.kind === item.kind &&
      panelFor.id === item.id &&
      panelFor.task.lineIndex === item.task.lineIndex,
  );

  const openPanel = useMemoizedFn(async (item: WorkspaceTask) => {
    setPanelFor(item);
    setPanelDates(null);
    setPanelRecords([]);
    // Same rule as the dialog: the day's record is read when the panel opens,
    // because it is about now rather than about the moment the page loaded.
    clock.refreshRecorded();
    const [dates, intervals] = await Promise.all([readDates(item), clock.intervalsOf(item)]);
    setPanelRecords(intervals);
    if (dates !== null) {
      setPanelDates({ ...dates.dates, ownership: dates.ownership });
    }
  });

  const closePanel = useMemoizedFn(() => {
    setPanelFor(null);
    setPanelDates(null);
    setPanelRecords([]);
  });

  /** Opens the date dialog on a row, having read what the file says. */
  const openDates = useMemoizedFn(async (item: WorkspaceTask) => {
    const read = await readDates(item);
    if (read === null) {
      setNotice(`「${readableTaskTitle(item)}」的原文找不到了，日期没有改动。`);
      return;
    }
    setDateTarget({ item, ...read });
  });

  /**
   * Sets or clears one of a row's dates (`F-TPM-001`, `ADR-0029`).
   *
   * A headline in a note owns its own date; anything written in a journal entry
   * is dated by the entry, which the dialog says before anything changes. Either
   * way the write is one line in the file the task was written in, through the
   * same repository and undo history as every other edit.
   */
  const applyDate = useMemoizedFn(
    async (kind: PlanningKind, day: string | null, subject?: WorkspaceTask) => {
      /*
       * The dialog keeps its target in state; the panel passes the row it is
       * about, because a panel stays open while the reader moves around the list
       * (`ADR-0124`). One writer, two callers.
       */
      const target =
        subject === undefined
          ? dateTarget
          : {
              item: subject,
              dates: panelDates ?? { scheduled: null, deadline: null },
              ownership: panelDates?.ownership ?? null,
            };
      if (target === null) {
        return;
      }
      setNotice('');

      if (target.item.kind === 'journal') {
        const ref = await findRef(target.item.id);
        if (ref === null) {
          return;
        }
        const next = setPlanningEntry(ref.entry.planning, kind, day);
        if (next === ref.entry.planning) {
          return;
        }
        await repository.updatePlanning(ref, next);
        const parsed = next === null ? null : parsePlanningLine(next);
        setDateTarget({
          item: target.item,
          dates: {
            scheduled: parsed?.scheduled?.day ?? null,
            deadline: parsed?.deadline?.day ?? null,
          },
          ownership: 'block',
        });
        reload();
        return;
      }

      const note = await noteRepository.read(target.item.id);
      if (note === null) {
        return;
      }
      const next = setPlanningDate(note.body, target.item.task.lineIndex, kind, day);
      if (next === note.body) {
        setNotice(
          `「${readableTaskTitle(target.item)}」的日期没有改动：这一条还没有可以写日期的标题。`,
        );
        return;
      }
      await noteRepository.save(target.item.id, next);
      setDateTarget({
        item: target.item,
        dates: planningDatesOf(next, target.item.task.lineIndex) ?? {
          scheduled: null,
          deadline: null,
        },
        ownership: planningOwnership(next, target.item.task.lineIndex),
      });
      reload();
    },
  );

  const renderRow = (item: WorkspaceTask) => {
    const title = readableTaskTitle(item);
    const due = describeDue(item.task, today, warningDays);
    const repeater = item.task.deadline?.repeater ?? item.task.scheduled?.repeater ?? null;
    /** Whether ticking this row reschedules it instead of finishing it. */
    const repeating = repeater !== null && item.task.kind === 'headline';
    const key = itemKey(item);
    const inMyDay = myDay.keys.includes(key);
    const stepsDone = item.steps.filter((step) => step.done).length;
    const areStepsOpen = openSteps.has(key);

    return (
      <li
        key={`${key}:${item.task.done ? 'done' : 'open'}`}
        data-task-surface="row"
        className={PAGE_LEDGER_ROW_CLASS}
      >
        <div className="flex items-start gap-2.5 px-1 py-3.5 md:gap-3">
          <div className="flex shrink-0 items-start gap-2">
            {/*
             * The step count is To Do's "1/3": enough to see how much of the work
             * is left without opening anything, and the only thing about a task
             * that changed without the user touching it.
             */}
            {item.steps.length > 0 && (
              <button
                type="button"
                aria-expanded={areStepsOpen}
                aria-label={
                  areStepsOpen ? `收起步骤：${title}` : `展开步骤：${title}`
                }
                onClick={() =>
                  setOpenSteps((current) => {
                    const next = new Set(current);
                    if (next.has(key)) {
                      next.delete(key);
                    } else {
                      next.add(key);
                    }
                    return next;
                  })
                }
                className="mt-[0.15rem] flex shrink-0 items-center gap-0.5 rounded-[3px] px-1 py-0.5 text-label tabular-nums text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
              >
                {areStepsOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                {stepsDone}/{item.steps.length}
              </button>
            )}
            <input
              type="checkbox"
              checked={item.task.done}
              /*
               * Ticking a repeating task reschedules it rather than finishing it
               * (`F-TPM-005`), so the control says so: "完成" would promise
               * something the file does not do.
               */
              aria-label={
                item.task.done
                  ? `重新打开：${title}`
                  : repeating
                    ? `顺延到下一次：${title}`
                    : `完成：${title}`
              }
              onChange={() => {
                void handleToggle(item);
              }}
              /*
               * Ticking a row is the one act a task list exists for, and a 16px
               * box is 16px to a finger: the invisible ring brings it to 24, the
               * same as the step boxes below (`ADR-0225`). Four pixels a side is
               * inside the row's own 12px gap, so it steals nothing.
               */
              data-hit-target
              className="mt-[0.3rem] h-4 w-4 cursor-pointer accent-brand-primary [--hit-ring:-4px]"
            />
          </div>
          {/*
            The title owns the first line on a phone, and the facts that qualify
            it wrap below. At a desk those facts return beside the title, where
            scanning across one row is still the cheaper reading.
          */}
          <div className="flex min-w-0 flex-1 flex-col gap-1.5 md:flex-row md:items-start md:gap-3">
            {/*
              The task's own words are the way into its panel (`ADR-0124`): a
              button rather than an inert span, because until now the one thing a
              row is *about* did nothing when it was clicked, and the three things
              a row cannot say were behind a menu that looks like a right-click.
            */}
            <button
              type="button"
              onClick={() => {
                if (isPanelTask(item)) {
                  closePanel();
                  return;
                }
                void openPanel(item);
              }}
              aria-expanded={isPanelTask(item)}
              data-task-title
              className={`line-clamp-2 min-w-0 flex-1 text-left text-small transition-colors hover:text-brand-primary md:line-clamp-1 ${
                item.task.done ? 'text-text-disabled line-through' : 'text-text-primary'
              }`}
            >
              {title}
            </button>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 md:shrink-0 md:justify-end">
              {item.task.priority !== null && (
                <span
                  title="优先级"
                  className="shrink-0 rounded-[3px] bg-bg-ui px-1.5 py-0.5 text-label font-medium text-text-secondary"
                >
                  #{item.task.priority}
                </span>
              )}
              {/*
                The document's own word for a state that is not a next action
                (`WAITING`, `SOMEDAY`). It is shown as written: we can read where a
                document put a keyword, not what the user meant by it.
              */}
              {item.task.parked && (
                <span
                  className="shrink-0 rounded-[3px] bg-bg-ui px-1.5 py-0.5 text-label font-medium text-text-secondary"
                >
                  {item.task.keyword}
                </span>
              )}
              {due.tone !== 'none' && (
                <span className={`shrink-0 text-label ${DUE_TONE_CLASSES[due.tone]}`}>
                  {due.label}
                </span>
              )}
              {due.note !== null && (
                <span className="shrink-0 text-label text-text-disabled">{due.note}</span>
              )}
              {repeater !== null && (
                <span title="重复" className="shrink-0 text-label text-text-disabled">
                  重复 {repeater}
                </span>
              )}
            </div>
          </div>
          {/*
            Time is spent on a task from this row (`F-TPM-007`): the control
            starts or stops the clock, and the total beside it is what the task
            recorded so far — read from the file, not kept here.
          */}
          <div className="flex shrink-0 items-center gap-0.5">
            <ClockButton
              label={title}
              isRunning={isRunningTask(item)}
              minutes={recordedMinutes(item)}
              total={formatClockDuration(recordedMinutes(item))}
              subtree={subtreeMinutes(item)}
              disabled={clock.isBusy}
              onToggle={() => {
                if (isRunningTask(item)) {
                  void clock.stop();
                  return;
                }
                void clock.start(item);
              }}
            />
            <button
              type="button"
              aria-pressed={inMyDay}
              aria-label={
                inMyDay ? `从我的一天移除：${title}` : `加入我的一天：${title}`
              }
              onClick={() => {
                if (inMyDay) {
                  myDay.remove(key);
                } else {
                  myDay.add(key);
                }
              }}
              /* 22px drawn, 28px to a finger — the row's 12px gaps leave room. */
              data-hit-target
              className={`shrink-0 rounded-full p-1 transition-colors ${
                inMyDay
                  ? 'bg-brand-primary/15 text-brand-primary'
                  : 'text-text-disabled hover:bg-bg-ui-hover hover:text-text-primary'
              }`}
            >
              <Sun size={14} />
            </button>
            {/*
              The two things a row cannot do from the row itself: give itself a
              date (written where Org keeps one, `ADR-0029`) and open the file it
              was written in. They wait one deliberate step away, because the row
              is for reading a task and the tick is for acting on it.
            */}
            <OverflowMenu
              label={`更多：${title}`}
              items={[
                {
                  id: 'dates',
                  label: '日期…',
                  onSelect: () => void openDates(item),
                },
                {
                  id: 'clocks',
                  label: '计时记录…',
                  onSelect: () => void openClockRecords(item),
                },
                {
                  id: 'source',
                  label: '打开源文件',
                  onSelect: () => navigate(documentHref(item.kind, item.id)),
                },
              ]}
            />
          </div>
        </div>
        {areStepsOpen && item.steps.length > 0 && (
          <ul className="mb-2 ml-8 space-y-1 border-l border-border-subtle pl-3">
            {item.steps.map((step) => (
              <li key={step.lineIndex} className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={step.done}
                  aria-label={`完成步骤：${step.text}`}
                  onChange={() => {
                    void handleToggle(item, step);
                  }}
                  data-hit-target
                  className="mt-[0.3rem] h-3.5 w-3.5 cursor-pointer accent-brand-primary [--hit-ring:-5px]"
                />
                <span
                  className={`font-content text-small ${
                    step.done ? 'text-text-disabled line-through' : 'text-text-secondary'
                  }`}
                >
                  {step.text}
                </span>
              </li>
            ))}
          </ul>
        )}
      </li>
    );
  };

  return (
    <PageShell className="flex">
      {/*
        The list and its panel stand side by side (`ADR-0124`): the point of the
        panel is deciding something *about* a task while looking at what else is
        on the list, so it takes a column rather than covering one. Below `lg`
        it is a sheet, where there is no room for a second column.
      */}
      <div className={`min-w-0 flex-1 pb-32 ${panelFor !== null ? 'lg:max-w-none' : ''}`}>
        <PageIdentity
          title={current?.label ?? '待办'}
          width={layout === 'board' ? 'wide' : 'measure'}
        />
        {/*
          The page is only what the list contains. Which list it is lives in the
          rail, together with every other destination (`F-TPM-001`), so nothing
          here repeats the application's navigation. The strip carries the date
          and count, while the list tabs below name the chosen list.
        */}
        <PageToolbar width={layout === 'board' ? 'wide' : 'measure'}>
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-label tabular-nums text-text-secondary">
            <p className="shrink-0">{formatCardDay(today)} ·</p>
            <p className="shrink-0">
              {openCount} 项未完成 · 共 {data?.total ?? 0} 项
            </p>
          </div>
          {/*
            The rail is gone below `md`, so the page keeps its own way back —
            and only there: beside a rail it would be a second navigation.
          */}
          <div className="ml-auto flex items-center gap-2">
            {/*
              Two shapes for the same list: a list to work through, a board to
              see where everything is standing. The choice lives with the
              workspace, like the note list's layout.
            */}
            <div
              role="group"
              aria-label="布局"
              className="flex items-center gap-0.5 rounded-[8px] bg-bg-ui p-0.5"
            >
              {(
                [
                  { value: 'list', label: '列表布局', Icon: List },
                  { value: 'board', label: '看板布局', Icon: KanbanSquare },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={layout === option.value}
                  aria-label={option.label}
                  title={option.label}
                  onClick={() => switchLayout(option.value)}
                  className={`grid size-7 place-items-center rounded-[8px] transition-colors ${
                    layout === option.value
                      ? 'bg-panel-strong text-text-primary'
                      : 'text-text-disabled hover:text-text-primary'
                  }`}
                >
                  <option.Icon size={16} strokeWidth={1.6} />
                </button>
              ))}
            </div>
            <Link
              to="/timeline"
              aria-label="回到随记"
              className={`${PAGE_ICON_ACTION_CLASS} md:hidden`}
            >
              <NotebookPen size={16} />
            </Link>
          </div>
        </PageToolbar>

        {/* A board needs the room three columns take; a list does not. */}
        <PageBody width={layout === 'board' ? 'wide' : 'measure'} className="pb-24">
          {/*
            The lists are the page's tabs (`ADR-0278`), at every width. They used
            to appear only where the rail had no room for them, which left a
            desktop with one visible list and no way to choose another.
          */}
          <div
            data-page-context-nav
            role="group"
            aria-label="切换清单"
            className="flex flex-wrap items-center gap-0.5 border-b border-border-toolbar pb-3"
          >
            {TASK_VIEWS.map((option) => {
              const Icon = TASK_VIEW_ICONS[option.value];
              const isActive = option.value === currentView;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={isActive}
                  title={option.description}
                  onClick={() => chooseView(option.value)}
                  className={`flex h-[26px] shrink-0 items-center gap-1.5 rounded-control px-2 text-label transition-colors ${
                    isActive ? ACTIVE_PILL_CLASS : QUIET_CHOICE_CLASS
                  }`}
                >
                  <Icon size={13} strokeWidth={1.6} aria-hidden="true" />
                  <span>{option.label}</span>
                  <span className="text-caption tabular-nums text-text-disabled">
                    {counts[option.value]}
                  </span>
                </button>
              );
            })}
          </div>

          {/*
            A clock left running across a restart is asked about, not silently
            closed (`F-TPM-007`, `ADR-0028`): the three answers are the three
            things that could have happened, and only the user knows which.
          */}
          {staleClock && clock.running !== null && (
            <div
              role="status"
              className="mb-6 border-y border-border-toolbar bg-quiet-surface px-3 py-3"
            >
              <p className="text-small text-text-primary">
                「{plainLine(clock.running.task.text)}」的计时还开着：从{' '}
                {clock.running.clock.startedAt.toLocaleString('zh-CN', {
                  month: 'numeric',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                起，已经 {formatClockDuration(clock.elapsedMinutes)}。
              </p>
              <p className="mt-1 text-label text-text-secondary">
                它多半是上一次会话留下的。结束它、扔掉它，还是继续计着？
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={clock.isBusy}
                  onClick={() => {
                    void clock.closeAt(new Date());
                  }}
                  className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-on-accent transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  结束于现在
                </button>
                <button
                  type="button"
                  disabled={clock.isBusy}
                  onClick={() => {
                    void clock.discard();
                  }}
                  className="rounded-full border border-border-default px-3 py-1.5 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-40"
                >
                  丢弃这条计时
                </button>
                <button
                  type="button"
                  onClick={() => setSettledClock(runningKey)}
                  className="inline-flex h-8 items-center rounded-[8px] px-3 text-ui text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                >
                  继续计时
                </button>
              </div>
            </div>
          )}

          {/*
          To Do's most-used gesture: the list has somewhere to type, so a task
          never needs a dialog. It sits above the list rather than in the header
          because it belongs to the list, not to the page.
        */}
          {currentView !== 'waiting' && (
            <div
              data-field
              className="mt-4 flex items-center gap-2.5 rounded-[8px] border border-border-subtle px-3 py-2"
            >
              <Plus size={16} strokeWidth={1.6} className="shrink-0 text-text-disabled" />
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (isImeComposing(event)) {
                    return;
                  }
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void handleAdd();
                  }
                }}
                aria-label="添加待办"
                placeholder={ADD_PLACEHOLDERS[currentView]}
                className="w-full bg-transparent text-body text-text-primary outline-none placeholder:text-text-disabled"
              />
            </div>
          )}

          {/*
            The one thing the page can say is happening now: the task the clock
            is running on, with the two controls that matter (`ADR-0278`). The
            block is absent whenever no clock is running, because "what to do
            next" is not a fact the files hold.
          */}
          {focusItem !== null && (
            <section aria-label="现在做" className="mt-6 border-y border-border-toolbar py-5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-caption tracking-[0.06em] text-text-secondary">现在做</span>
                <span className="text-caption tabular-nums text-text-disabled">
                  {formatClockDuration(recordedMinutes(focusItem))}
                </span>
              </div>
              <h2 className="mt-2 max-w-[38rem] font-content-serif text-h1-m font-medium tracking-[-0.01em] text-text-primary">
                {readableTaskTitle(focusItem)}
              </h2>
              {describeDue(focusItem.task, today, warningDays).tone !== 'none' && (
                <p className="mt-1.5 text-small text-text-secondary">
                  {describeDue(focusItem.task, today, warningDays).label}
                </p>
              )}
              <div className="mt-4 flex flex-wrap items-center gap-3">
                {/* The block exists because the clock is running, so the one act is stopping it. */}
                <button
                  type="button"
                  disabled={clock.isBusy}
                  onClick={() => {
                    void clock.stop();
                  }}
                  className="inline-flex h-8 items-center rounded-[8px] bg-brand-primary px-3.5 text-ui font-medium text-on-accent transition-opacity hover:opacity-90 disabled:opacity-40"
                >
                  停止
                </button>
                <button
                  type="button"
                  onClick={() => void openPanel(focusItem)}
                  className="text-ui text-text-secondary transition-colors hover:text-text-primary"
                >
                  打开这一件
                </button>
              </div>
            </section>
          )}

          {!isReady && <p className="text-small text-text-disabled">正在读取…</p>}

          {error !== undefined && (
            <p role="alert" className="text-small text-functional-error">
              读取失败：{error.message}
            </p>
          )}

          {isReady && layout === 'list' && sections.length === 0 && (
            <p className="text-small text-text-secondary">
              {emptyMessage(currentView, counts.all)}
            </p>
          )}

          {/*
          What the last move did, or why it could not do it. A card changing
          column is a write to a file, and a write that did not happen has to
          say so — otherwise the card springs back with no explanation.
        */}
          {notice !== '' && (
            <p
              role="status"
              className="mb-4 border-b border-border-toolbar px-1 pb-2 text-small text-text-secondary"
            >
              {notice}
            </p>
          )}

          {layout === 'board' ? (
            <TaskBoard
              columns={board}
              today={today}
              warningDays={warningDays}
              onMove={(item, state) => void handleMove(item, state)}
              clock={{
                minutesFor: recordedMinutes,
                subtreeFor: subtreeMinutes,
                isTiming: isRunningTask,
                isBusy: clock.isBusy,
                toggle: (item) => {
                  if (isRunningTask(item)) {
                    void clock.stop();
                    return;
                  }
                  void clock.start(item);
                },
              }}
            />
          ) : (
            <div className="space-y-6">
              {sections.map((section) => (
                <section key={section.key}>
                  {/*
                  A day section with no day is "未标注日期"; a text section with
                  no title is a list whose name is already the page's
                  (`ADR-0146`), and drawing it again would say the same words
                  twice.
                */}
                  {(section.format === 'day' || section.title !== '') && (
                    <h2
                      className={`mb-2 px-1 text-h3-d font-semibold tracking-tight ${
                        section.tone === 'overdue' ? 'text-functional-error' : 'text-text-primary'
                      }`}
                    >
                      {section.format === 'day'
                        ? section.title === ''
                          ? '未标注日期'
                          : formatJournalDay(section.title)
                        : section.title}
                    </h2>
                  )}
                  <ul
                    data-task-surface="ledger"
                    className={`${PAGE_LEDGER_CLASS} -ml-[var(--app-task-ledger-leading)] w-[calc(100%+var(--app-task-ledger-leading))]`}
                  >
                    {section.items.map(renderRow)}
                  </ul>
                </section>
              ))}
            </div>
          )}

          {layout === 'list' && done.length > 0 && (
            <section className="mt-12">
              <h2 className="mb-2">
                <button
                  type="button"
                  aria-expanded={isDoneOpen}
                  onClick={() => setIsDoneOpen((open) => !open)}
                  data-hit-target
                  className="flex items-center gap-1 text-label font-medium tracking-wide text-text-disabled hover:text-text-secondary [--hit-ring:-4px]"
                >
                  {isDoneOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  <span>已完成 · {done.length} 条</span>
                </button>
              </h2>
              {isDoneOpen && (
                <ul
                  data-task-surface="ledger"
                  className={`${PAGE_LEDGER_CLASS} -ml-[var(--app-task-ledger-leading)] w-[calc(100%+var(--app-task-ledger-leading))]`}
                >
                  {done.map(renderRow)}
                </ul>
              )}
            </section>
          )}
        </PageBody>

        {/*
          One dialog for the whole page, opened by the row it is about: the dates
          live in a file, and a dialog per row would be a form per row.
        */}
      </div>

      {panelFor !== null && (
        <TaskPanel
        taskText={readableTaskTitle(panelFor)}
          keyword={panelFor.task.keyword ?? null}
          priority={panelFor.task.priority ?? null}
          dueLabel={describeDue(panelFor.task, today, warningDays).label}
          repeater={repeaterOf(panelFor)}
          recordedMinutes={recordedMinutes(panelFor)}
          subtreeMinutes={
            clock.subtreeTotals.get(
              taskClockKey(panelFor.kind, panelFor.id, panelFor.task.lineIndex),
            ) ?? null
          }
          intervals={panelRecords}
          dates={panelDates}
          today={today}
          isBusy={clock.isBusy}
          onPickDate={(kind, day) => void applyDate(kind, day, panelFor)}
          onCorrectClock={(clockLine, start, end) => {
            const task = panelFor;
            if (task === null) {
              return;
            }
            void clock.correct(task, clockLine, start, end).then(async () => {
              setPanelRecords(await clock.intervalsOf(task));
            });
          }}
          onAddClock={(start, end) => {
            const task = panelFor;
            if (task === null) {
              return;
            }
            void clock.add(task, start, end).then(async () => {
              setPanelRecords(await clock.intervalsOf(task));
            });
          }}
          onRemoveClock={(clockLine) => {
            const task = panelFor;
            if (task === null) {
              return;
            }
            void clock.remove(task, clockLine).then(async () => {
              setPanelRecords(await clock.intervalsOf(task));
            });
          }}
          onMoveClock={(clockLine, target) => {
            const task = panelFor;
            if (task === null) {
              return;
            }
            void clock.move(task, clockLine, target).then(async () => {
              setPanelRecords(await clock.intervalsOf(task));
            });
          }}
          moveClockTargets={clockMoveTargets(panelFor)}
          onSplitClock={(clockLine, middle) => {
            const task = panelFor;
            if (task === null) {
              return;
            }
            void clock.split(task, clockLine, middle).then(async () => {
              setPanelRecords(await clock.intervalsOf(task));
            });
          }}
          newClockInterval={newClockInterval(panelFor, panelRecords)}
          recorded={clock.recorded}
          onDismissRecorded={(key) => void clock.dismissRecorded(key)}
          onOpenSource={() => navigate(documentHref(panelFor.kind, panelFor.id))}
          onClose={closePanel}
        />
      )}

      <TaskDateDialog
        open={dateTarget !== null}
        taskText={dateTarget === null ? '' : readableTaskTitle(dateTarget.item)}
        dates={dateTarget?.dates ?? { scheduled: null, deadline: null }}
        ownership={dateTarget?.ownership ?? null}
        today={today}
        onClose={() => setDateTarget(null)}
        onChange={(kind, day) => void applyDate(kind, day)}
      />

      {/*
        The record of one task's clocks, opened the same way and from the same
        row menu: the intervals are read when it opens, and the two corrections
        go through the same writers as starting and stopping a clock.
      */}
      <ClockRecordsDialog
        open={recordsFor !== null}
        taskLabel={recordsFor?.task.text ?? ''}
        intervals={records}
        isBusy={clock.isBusy}
        onCorrect={(clockLine, start, end) => {
          const task = recordsFor;
          if (task === null) {
            return;
          }
          void clock.correct(task, clockLine, start, end).then(() => readRecords(task));
        }}
        onAdd={(start, end) => {
          const task = recordsFor;
          if (task === null) {
            return;
          }
          void clock.add(task, start, end).then(() => readRecords(task));
        }}
        onRemove={(clockLine) => {
          const task = recordsFor;
          if (task === null) {
            return;
          }
          void clock.remove(task, clockLine).then(() => readRecords(task));
        }}
        onMove={(clockLine, target) => {
          const task = recordsFor;
          if (task === null) {
            return;
          }
          void clock.move(task, clockLine, target).then(() => readRecords(task));
        }}
        moveTargets={clockMoveTargets(recordsFor)}
        onSplit={(clockLine, middle) => {
          const task = recordsFor;
          if (task === null) {
            return;
          }
          void clock.split(task, clockLine, middle).then(() => readRecords(task));
        }}
        newInterval={newClockInterval(recordsFor, records)}
        recorded={clock.recorded}
        onDismissRecorded={(key) => void clock.dismissRecorded(key)}
        onClose={closeClockRecords}
      />
    </PageShell>
  );
};

export default TasksPage;
