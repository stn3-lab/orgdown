import { useMemo } from 'react';
import { useRequest } from 'ahooks';
import {
  BookText,
  CalendarDays,
  ListTodo,
  MessageCircle,
  NotebookPen,
  Search,
  Sparkles,
  Settings,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { TASK_VIEW_ICONS } from '@/features/task-views/components/task-view-icons';
import {
  countsFor,
  DEFAULT_TASK_VIEW,
  parseTaskListView,
  TASK_VIEWS,
  taskViewHref,
} from '@/features/task-views/model/task-lists';
import { useMyDay } from '@/features/task-views/store/my-day-context';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useSettingsDialog } from '@/features/journal-settings/store/settings-dialog-context';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import RunningClock from '@/features/time-tracking/components/RunningClock';
import { removeSavedQuery, savedQueryHref } from '@/features/journal-search/model/saved-queries';
import {
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';

/** One row of the rail: a destination, its icon, and how much is behind it. */
interface NavRowProps {
  readonly to: string;
  readonly label: string;
  readonly icon: typeof BookText;
  /**
   * How much is behind this destination.
   *
   * Absent for a destination whose contents are not a number anybody counts —
   * the calendar holds days, not rows, and "0" beside it would be a claim that
   * this month is empty rather than that this row has nothing to report.
   */
  readonly count?: number;
  readonly end?: boolean;
  /** Called when the row is chosen; the drawer closes itself with this. */
  readonly onClick?: (() => void) | undefined;
}

/**
 * A destination in the sidebar.
 *
 * The current one is a filled pill rather than a highlight bar: it is the only
 * place in the interface where colour marks position, so it can be loud.
 */
const NavRow = ({ to, label, icon: Icon, count, end = false, onClick }: NavRowProps) => (
  <NavLink
    to={to}
    end={end}
    onClick={onClick}
    className={({ isActive }) =>
      `flex items-center gap-2.5 rounded-control px-3 py-2 text-small transition-colors ${
        isActive
          ? 'bg-brand-primary font-medium text-white'
          : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
      }`
    }
  >
    <Icon size={16} strokeWidth={1.75} />
    <span className="flex-1 truncate">{label}</span>
    {count !== undefined && (
      <span className="text-label tabular-nums opacity-70">{count}</span>
    )}
  </NavLink>
);

/**
 * How the rail is being drawn (`ADR-0123`).
 *
 * There is one rail and there are two shapes for it. `rail` is the window
 * column a wide screen has room for; `sheet` is the same list inside the
 * drawer the compact shell opens from its bottom bar. The difference is layout
 * only — every row, count and view is the same component, so the two cannot
 * drift into two different navigations.
 */
interface AppSidebarProps {
  /** Which shape to draw. Defaults to the window column. */
  readonly variant?: 'rail' | 'sheet';
  /**
   * Called when a row takes the reader somewhere.
   *
   * The drawer needs it — a drawer that stays open over the page it just
   * opened is covering the answer — and the rail does not, so it is optional
   * and the rail passes nothing (`ADR-0123`).
   */
  readonly onNavigate?: (() => void) | undefined;
}

/**
 * The window's left rail.
 *
 * It answers two questions before the user reads anything: how much is here
 * (the summary) and where am I (the nav). Both come from the same snapshot the
 * journal reads, so opening the app still costs one pass over the workspace.
 *
 * The task lists are rows of this rail rather than a second column beside the
 * content (`F-TPM-001`). Four smart lists drawn next to the page made the page
 * look like two applications stapled together, and they were never a second
 * interface: they are four answers to "what am I looking at", which is what a
 * rail is for. Microsoft To Do — where the lists come from — keeps them in one
 * rail for the same reason, and any of them can be opened from any page.
 *
 * Drawn as a column only where a window has room for one beside a document
 * (`lg`, `ADR-0123`). Below that the same list is the compact shell's drawer —
 * the bottom bar names the four places a narrow window is used for and opens
 * this rail for everything else, so nothing is unreachable on a phone.
 */
const AppSidebar = ({ variant = 'rail', onNavigate }: AppSidebarProps) => {
  const { status, settings, updateSettings } = useWorkspace();
  /**
   * The queries the user named, which the rail lists as views (`F-OE-014`).
   *
   * Kept stable across renders: the count request below refreshes when this
   * changes, and a fresh `[]` on every render would ask it to run forever.
   */
  const savedQueries = useMemo(() => settings.savedQueries ?? [], [settings.savedQueries]);
  const isReady = status !== 'resolving';
  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
  // Any write anywhere invalidates the numbers, so they follow the workspace
  // instead of the page load.
  const revision = useWorkspaceRevision();

  const { data: stats } = useRequest(async () => (isReady ? repository.stats() : undefined), {
    refreshDeps: [repository, isReady, revision],
  });
  const { data: notes } = useRequest(async () => (isReady ? noteRepository.list() : undefined), {
    refreshDeps: [noteRepository, isReady, revision],
  });
  const { data: tasks } = useRequest(async () => (isReady ? repository.tasks() : undefined), {
    refreshDeps: [repository, isReady, revision],
  });

  /*
   * How much is behind each view (`F-OE-014` US14.9). A list of names with no
   * numbers makes the reader open every one to find out whether it is worth
   * opening; the number costs one uncapped pass per view over a snapshot that is
   * already in memory, and it is the same engine opening the view would run, so
   * the two cannot disagree.
   */
  const { data: viewCounts } = useRequest(
    async () =>
      new Map(
        await Promise.all(
          savedQueries.map(
            async (view) => [view.name, await repository.countMatches(view.query)] as const,
          ),
        ),
      ),
    { refreshDeps: [repository, isReady, revision, savedQueries] },
  );


  const myDay = useMyDay();
  const settingsDialog = useSettingsDialog();
  const chat = useChatPanel();
  const today = toLocalDay(new Date());
  const counts = useMemo(
    () => countsFor(tasks?.open ?? [], { today, myDayKeys: myDay.keys }),
    [tasks, today, myDay.keys],
  );

  /*
   * Which list is current is a fact about the address, not about a click, so
   * the rail reads it the same way the page does.
   */
  const location = useLocation();
  const isOnTasks = location.pathname === '/tasks';
  const currentView = parseTaskListView(new URLSearchParams(location.search).get('list'));

  /**
   * Keeps a view's name out of the rail.
   *
   * Removing by name rather than by index: the list is stored with the
   * workspace, so an index is a fact about this render and not about the file.
   *
   * @param name - The view to drop.
   */
  const removeView = (name: string): void => {
    void updateSettings({ savedQueries: removeSavedQuery(savedQueries, name) });
  };

  return (
    <aside
      aria-label="工作区"
      /*
       * The rail is a window column, not a column of the document: the shell
       * gives it the window's height (`Layout`), and the destinations are the
       * only thing inside it that scrolls. Its foot — where settings live —
       * therefore stays on screen however long the page beside it is.
       *
       * It is a column while the window has room for a column beside a
       * document — `lg`, not `md` (`ADR-0123`): the rail is 256px and a
       * document asks for 768, so at a 768-wide window a rail would leave the
       * writing 512 and the app would be a rail with a margin. Below that the
       * same list is the compact shell's drawer, and this element is not drawn
       * at all.
       */
      className={
        variant === 'rail'
          ? 'hidden w-64 shrink-0 flex-col border-r border-border-subtle bg-bg-sidebar lg:flex lg:h-full'
          : 'flex h-full w-72 max-w-[85vw] shrink-0 flex-col border-r border-border-subtle bg-bg-sidebar'
      }
    >
      <div className="px-5 pt-6">
        <p className="text-h3-d font-semibold tracking-tight text-text-primary">OrgDown</p>
        <p className="mt-0.5 text-label text-text-secondary">本地优先的第二大脑</p>
      </div>

      {stats !== undefined && (
        /*
         * The card is the way into the statistics page (`F-DP-004`). The
         * numbers and the place they are about are one thing: a reader who sees
         * "3 记录天数" and wonders what else is counted clicks the number, not a
         * separate row that repeats the idea with a different word.
         */
        <NavLink
          to="/insights"
          aria-label={`统计：${stats.entries} 条目 · ${stats.days} 记录天数 · ${stats.characters.toLocaleString('zh-CN')} 字数`}
          className={({ isActive }) =>
            `mx-3 mt-5 block rounded-card px-4 py-3 transition-colors ${
              isActive
                ? 'bg-brand-primary/20 ring-1 ring-brand-primary/40'
                : 'bg-brand-primary/10 hover:bg-brand-primary/15'
            }`
          }
        >
          <p className="text-label font-medium text-text-secondary">洞察</p>
          <p className="mt-1 text-h1-m font-semibold tabular-nums text-text-primary">
            {stats.entries}
          </p>
          <p className="text-label text-text-secondary">条目</p>
          <dl className="mt-3 flex gap-5">
            <div>
              <dd className="text-small font-medium tabular-nums text-text-primary">
                {stats.days}
              </dd>
              <dt className="text-label text-text-secondary">记录天数</dt>
            </div>
            <div>
              <dd className="text-small font-medium tabular-nums text-text-primary">
                {stats.characters.toLocaleString('zh-CN')}
              </dd>
              <dt className="text-label text-text-secondary">字数</dt>
            </div>
          </dl>
        </NavLink>
      )}

      {/*
        The destinations scroll and the last row does not: a rail with many saved
        views grows past the window, and settings pushed off the bottom would be
        the one row nobody can reach. `min-h-0` is what lets a flex child shrink
        below its content instead of overflowing the rail.
      */}
      <nav className="mt-6 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3">
        {/*
          The first row is the timeline, not a diary (`ADR-0025`): it holds
          everything that was captured, and a diary is one way of reading it.
        */}
        <NavRow to="/timeline" end label="时间线" icon={BookText} count={stats?.entries ?? 0} onClick={onNavigate} />
        <NavRow to="/notes" label="笔记" icon={NotebookPen} count={notes?.length ?? 0} onClick={onNavigate} />

        {/*
          The group's name is also a way in — it opens My Day, the list the page
          opens on — but position is stated by the list, so this row never wears
          the filled pill: two highlighted rows would say "you are here" twice.
        */}
        <Link
          to={taskViewHref(DEFAULT_TASK_VIEW)}
          /*
           * Changing which list is open is not a journey — the back button
           * should not fill up with lists the user browsed past. Arriving from
           * another page is a journey, so that one is pushed.
           */
          replace={isOnTasks}
          onClick={onNavigate}
          className="mt-1 flex items-center gap-2.5 rounded-control px-3 py-2 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          <ListTodo size={16} strokeWidth={1.75} />
          <span className="flex-1 truncate">待办</span>
        </Link>
        <div role="group" aria-label="待办清单" className="flex flex-col gap-0.5">
          {TASK_VIEWS.map((option) => {
            const Icon = TASK_VIEW_ICONS[option.value];
            const isCurrent = isOnTasks && option.value === currentView;

            return (
              <Link
                key={option.value}
                to={taskViewHref(option.value)}
                replace={isOnTasks}
                onClick={onNavigate}
                title={option.description}
                aria-current={isCurrent ? 'page' : undefined}
                className={`ml-3 flex items-center gap-2 rounded-control py-1.5 pl-2.5 pr-3 text-small transition-colors ${
                  isCurrent
                    ? 'bg-brand-primary font-medium text-white'
                    : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
                }`}
              >
                <Icon size={14} strokeWidth={1.75} />
                <span className="flex-1 truncate">{option.label}</span>
                <span className="text-label tabular-nums opacity-70">
                  {counts[option.value]}
                </span>
              </Link>
            );
          })}
        </div>

        {/*
          The calendar sits under the task lists because it is their longer
          view: the same `SCHEDULED:` and `DEADLINE:` days, drawn as a month,
          with the `CLOCK:` lines beside them (`ADR-0028`). A row of its own
          rather than a fifth list, because it is a different shape of answer.
        */}
        <NavRow to="/calendar" label="日历" icon={CalendarDays} onClick={onNavigate} />
        {/*
          The review sits beside the calendar because it is about the same
          stretch of time read the other way: not what happened when, but what
          has not been dealt with yet (`ADR-0032`).
        */}
        <NavRow to="/review" label="回顾" icon={Sparkles} onClick={onNavigate} />

        {/*
          Views (`F-OE-014` US14.9): the queries the user named, which are the
          rail's business because they are places to go — opening one runs the
          same search the box would have run. Absent until there are any, so the
          rail does not grow a heading for nothing.
        */}
        {savedQueries.length > 0 && (
          <div role="group" aria-label="视图" className="mt-3 flex flex-col gap-0.5">
            <p className="px-3 py-1 text-label text-text-secondary">视图</p>
            {savedQueries.map((view) => (
              <div key={view.name} className="group/view flex items-center gap-0.5">
                <Link
                  to={savedQueryHref(view.query)}
                  onClick={onNavigate}
                  title={view.query}
                  className="ml-3 flex min-w-0 flex-1 items-center gap-2 rounded-control py-1.5 pl-2.5 pr-2 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                >
                  <Search size={14} strokeWidth={1.75} />
                  <span className="flex-1 truncate">{view.name}</span>
                  {viewCounts?.get(view.name) !== undefined && (
                    <span className="text-label tabular-nums opacity-70">
                      {viewCounts.get(view.name)}
                    </span>
                  )}
                </Link>
                {/*
                  Removal is secondary, so it waits for a pointer or a tab stop
                  rather than taking half the row: the rail is for going
                  somewhere, not for managing a list.
                */}
                <button
                  type="button"
                  aria-label={`移除视图：${view.name}`}
                  data-hover-affordance
                  onClick={() => removeView(view.name)}
                  className="rounded p-1 text-text-disabled opacity-0 transition-opacity hover:text-text-primary focus-visible:opacity-100 group-hover/view:opacity-100"
                >
                  <X size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </nav>

      {/*
        Settings live at the foot of the rail, where a window keeps them: the
        rail answers "where can I go", and the last row is the one place that is
        about the workspace itself rather than about its contents. It is pushed
        down rather than listed with the destinations, so the destinations keep
        the top of the rail and the numbers above the fold.
      */}
      <div className="mt-auto border-t border-border-subtle px-3 py-3">
        {/*
          The clock, when one is running (`F-TPM-007` AC1.5). It sits with the
          window's other persistent things rather than on a page: a clock started
          on the task list has to stay visible while the user writes.
        */}
        <RunningClock />
        {chat.isAvailable && (
          <button
            type="button"
            aria-pressed={chat.isOpen}
            onClick={() => {
              chat.toggle();
              onNavigate?.();
            }}
            className={`flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-small transition-colors ${
              chat.isOpen
                ? 'bg-brand-primary font-medium text-white'
                : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
            }`}
          >
            <MessageCircle size={16} strokeWidth={1.75} />
            <span className="flex-1 truncate text-left">对话</span>
            <span className="text-label opacity-70">⌘I</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            settingsDialog.open();
            onNavigate?.();
          }}
          className="flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          <Settings size={16} strokeWidth={1.75} />
          <span className="flex-1 truncate text-left">设置</span>
        </button>
      </div>
    </aside>
  );
};

export default AppSidebar;
