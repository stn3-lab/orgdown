import { useMemo } from 'react';
import { useRequest } from 'ahooks';
import {
  BookText,
  CalendarDays,
  ListTodo,
  MessageCircle,
  NotebookPen,
  Plus,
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
import AppearanceToggle from '@/widgets/appearance-toggle/AppearanceToggle';
import { removeSavedQuery, savedQueryHref } from '@/features/journal-search/model/saved-queries';
import {
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';

/** One compact row of the rail. */
interface NavRowProps {
  readonly to: string;
  readonly label: string;
  readonly icon: typeof BookText;
  readonly count?: number;
  readonly end?: boolean;
  readonly onClick?: (() => void) | undefined;
}

const rowClass = ({ isActive }: { readonly isActive: boolean }): string =>
  `flex h-[31px] items-center gap-[9px] rounded-[9px] px-[9px] text-[12.5px] transition-colors ${
    isActive
      ? 'bg-white/50 font-semibold text-text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.72),0_2px_8px_rgba(36,67,96,0.04)] dark:bg-white/10'
      : 'text-text-secondary hover:bg-white/25 hover:text-text-primary dark:hover:bg-white/[0.06]'
  }`;

const NavRow = ({ to, label, icon: Icon, count, end = false, onClick }: NavRowProps) => (
  <NavLink to={to} end={end} onClick={onClick} className={rowClass}>
    <Icon size={15} strokeWidth={1.55} aria-hidden="true" />
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {count !== undefined && (
      <span className="text-[10px] tabular-nums text-text-disabled">{count}</span>
    )}
  </NavLink>
);

interface AppSidebarProps {
  readonly variant?: 'rail' | 'sheet';
  readonly onNavigate?: (() => void) | undefined;
}

/**
 * The window's compact left rail.
 *
 * The rail and the work surface share the shell material; the rail is not a
 * second panel. Its rows are the places a person returns to, without grouping
 * them into a forced collect / organise / produce sequence. Counts are read from
 * the same workspace snapshot as the page, so the rail cannot claim a different
 * number.
 */
const AppSidebar = ({ variant = 'rail', onNavigate }: AppSidebarProps) => {
  const { status, settings, updateSettings } = useWorkspace();
  const savedQueries = useMemo(() => settings.savedQueries ?? [], [settings.savedQueries]);
  const isReady = status !== 'resolving';
  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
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

  const location = useLocation();
  const isOnTasks = location.pathname === '/tasks';
  const currentView = parseTaskListView(new URLSearchParams(location.search).get('list'));

  const removeView = (name: string): void => {
    void updateSettings({ savedQueries: removeSavedQuery(savedQueries, name) });
  };

  return (
    <aside
      aria-label="工作区"
      className={
        variant === 'rail'
          ? 'relative z-10 hidden w-[262px] shrink-0 flex-col px-[15px] pb-[14px] pt-[17px] lg:flex lg:h-full'
          : 'app-material relative z-10 flex h-full w-[288px] max-w-[85vw] shrink-0 flex-col rounded-r-shell-card px-[15px] pb-[14px] pt-[17px]'
      }
    >
      {/*
        macOS draws the real traffic lights in this strip. It is absent on the
        web and in the drawer; only the native window contributes window chrome.
      */}
      <div
        aria-hidden="true"
        data-window-drag
        className={variant === 'rail' ? 'window-drag-row -mx-[15px]' : 'hidden'}
      />

      <div className="flex items-center gap-[10px] px-[7px] pb-4 pt-5">
        <img
          src="/logo.svg"
          alt=""
          aria-hidden="true"
          className="size-[34px] shrink-0 rounded-[7.4px] shadow-[0_5px_14px_rgba(28,54,86,0.18)]"
        />
        <span className="min-w-0">
          <p className="truncate text-[16px] font-[650] tracking-[0.01em] text-text-primary">orgdown</p>
          <p className="mt-0.5 truncate text-[10px] tracking-[0.03em] text-text-disabled">
            有限精力 · 更大产出
          </p>
        </span>
      </div>

      <section aria-label="下一步" className="mb-[14px]">
        <Link
          to="/timeline?compose=1"
          onClick={onNavigate}
          className="flex h-[38px] w-full min-w-0 items-center gap-[9px] rounded-[12px] border border-white/80 bg-white/40 px-[13px] text-[12.5px] font-semibold text-text-primary shadow-[inset_0_1px_0_rgba(255,255,255,0.72)] transition-colors hover:bg-white/55 dark:border-white/10 dark:bg-white/[0.07] dark:hover:bg-white/[0.11]"
        >
          <span className="grid size-5 shrink-0 place-items-center rounded-[7px] bg-[#254c7a] text-white dark:bg-brand-primary">
            <Plus size={14} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span className="truncate">记下此刻</span>
          <kbd className="ml-auto font-sans text-[9.5px] font-medium tracking-normal text-text-disabled">
            ⌘ N
          </kbd>
        </Link>
        {/*
          Kept as an accessible sentence rather than a second button: the rail's
          task rows already take the user to the same place, and the prototype's
          capture action is one full-width row, not a split control.
        */}
        <span className="sr-only" role="status">
          今天还有 {counts['my-day']} 件事
        </span>
      </section>

      <nav className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <NavRow
          to="/timeline"
          end
          label="随记"
          icon={BookText}
          count={stats?.entries ?? 0}
          onClick={onNavigate}
        />
        <NavRow
          to="/notes"
          label="文稿"
          icon={NotebookPen}
          count={notes?.length ?? 0}
          onClick={onNavigate}
        />

        <Link
          to={taskViewHref(DEFAULT_TASK_VIEW)}
          replace={isOnTasks}
          onClick={onNavigate}
          className="flex h-[31px] items-center gap-[9px] rounded-[9px] px-[9px] text-[12.5px] text-text-secondary transition-colors hover:bg-white/25 hover:text-text-primary dark:hover:bg-white/[0.06]"
        >
          <ListTodo size={15} strokeWidth={1.55} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">待办</span>
          <span className="text-[10px] tabular-nums text-text-disabled">{tasks?.open.length ?? 0}</span>
        </Link>
        <div role="group" aria-label="待办清单" className="flex flex-col gap-px pl-[19px]">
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
                className={`flex h-[29px] items-center gap-2 rounded-[8px] px-2 text-[12px] transition-colors ${
                  isCurrent
                    ? 'bg-white/45 font-semibold text-text-primary dark:bg-white/10'
                    : 'text-text-secondary hover:bg-white/25 hover:text-text-primary dark:hover:bg-white/[0.06]'
                }`}
              >
                <Icon size={13} strokeWidth={1.55} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
                <span className="text-[10px] tabular-nums text-text-disabled">
                  {counts[option.value]}
                </span>
              </Link>
            );
          })}
        </div>
        <NavRow to="/calendar" label="日历" icon={CalendarDays} onClick={onNavigate} />

        {savedQueries.length > 0 && (
          <div role="group" aria-label="视图" className="mt-1 flex flex-col gap-px">
            <p className="flex h-[25px] items-center px-2 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-text-disabled">
              视图
            </p>
            {savedQueries.map((view) => (
              <div key={view.name} className="group/view flex items-center gap-0.5">
                <Link
                  to={savedQueryHref(view.query)}
                  onClick={onNavigate}
                  title={view.query}
                  className="flex h-[29px] min-w-0 flex-1 items-center gap-2 rounded-[8px] px-2 text-[12px] text-text-secondary transition-colors hover:bg-white/25 hover:text-text-primary dark:hover:bg-white/[0.06]"
                >
                  <Search size={13} strokeWidth={1.55} aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate">{view.name}</span>
                  {viewCounts?.get(view.name) !== undefined && (
                    <span className="text-[10px] tabular-nums text-text-disabled">
                      {viewCounts.get(view.name)}
                    </span>
                  )}
                </Link>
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

        <NavRow
          to="/insights"
          label="洞察"
          icon={Search}
          count={stats?.days ?? 0}
          onClick={onNavigate}
        />
        <NavRow to="/review" label="回顾" icon={Sparkles} onClick={onNavigate} />
      </nav>

      <div className="mt-auto border-t border-border-subtle/70 px-[5px] pt-[10px]">
        <RunningClock />
        {chat.isAvailable && (
          <button
            type="button"
            aria-pressed={chat.isOpen}
            onClick={() => {
              chat.toggle();
              onNavigate?.();
            }}
            className={`flex h-[31px] w-full items-center gap-[9px] rounded-[9px] px-[9px] text-[12px] transition-colors ${
              chat.isOpen
                ? 'bg-white/45 font-semibold text-text-primary dark:bg-white/10'
                : 'text-text-secondary hover:bg-white/25 hover:text-text-primary dark:hover:bg-white/[0.06]'
            }`}
          >
            <MessageCircle size={15} strokeWidth={1.55} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-left">对话</span>
            <span className="text-[9.5px] text-text-disabled">⌘I</span>
          </button>
        )}
        <AppearanceToggle onToggle={onNavigate} />
        <button
          type="button"
          onClick={() => {
            settingsDialog.open();
            onNavigate?.();
          }}
          className="flex h-[31px] w-full items-center gap-[9px] rounded-[9px] px-[9px] text-[12px] text-text-secondary transition-colors hover:bg-white/25 hover:text-text-primary dark:hover:bg-white/[0.06]"
        >
          <Settings size={15} strokeWidth={1.55} aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-left">设置</span>
        </button>
      </div>
    </aside>
  );
};

export default AppSidebar;
