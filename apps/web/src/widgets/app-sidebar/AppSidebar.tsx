import { useMemo, useRef, type ReactNode } from 'react';
import { useRequest } from 'ahooks';
import {
  ChevronRight,
  FileText,
  List,
  ListChecks,
  Settings,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { useAutoHideScrollbar } from '@/shared/hooks/use-auto-hide-scrollbar';
import { useWorkspace } from '@/app/providers/workspace-context';
import RunningClock from '@/features/time-tracking/components/RunningClock';
import {
  useJournalRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { useOpenDocuments } from '@/features/open-documents';
import {
  countsFor,
  parseTaskListView,
  taskViewHref,
  TASK_VIEWS,
} from '@/features/task-views/model/task-lists';
import { useMyDayKeys } from '@/features/task-views/store/my-day-context';
import { TASK_VIEW_ICONS } from '@/features/task-views/components/task-view-icons';
import { SETTINGS_SECTIONS } from '@/features/journal-settings/model/settings-sections';
import { useNoteNames } from '@/shared/lib/org/note-names';
import { QUIET_CHOICE_CLASS } from '@/shared/components/ui/surface';
import { APP_HOME_STATE } from '@/shared/lib/navigation/app-home';
import NoteOutline from '@/features/note-outline/components/NoteOutline';
import { useRegisteredNoteOutline } from '@/features/note-outline/model/note-outline-context';

const RAIL_ACTIVE_CLASS =
  'bg-bg-active-pill text-text-primary shadow-[inset_0_0_0_1px_var(--app-border-active-ring)]';

/** One compact row of the rail. */
interface NavRowProps {
  readonly to: string;
  readonly label: string;
  readonly icon: typeof List;
  readonly end?: boolean;
  /** Keeps the parent destination quiet while its own map names a child. */
  readonly softActive?: boolean;
  readonly onClick?: (() => void) | undefined;
}

/**
 * A destination row: 32px tall, one icon, one word.
 *
 * The selected row is a white pill with an inner hairline. A top-level
 * destination that has opened a second-level map is only strengthened in ink,
 * so the child row remains the one selected object on the rail.
 */
const rowClass = (isActive: boolean, softActive = false): string =>
  `flex h-8 items-center gap-[9px] rounded-control px-[9px] text-caption transition-colors ${
    softActive && isActive
      ? 'bg-bg-ui text-text-primary'
      : isActive
        ? RAIL_ACTIVE_CLASS
        : QUIET_CHOICE_CLASS
  }`;

const NavRow = ({
  to,
  label,
  icon: Icon,
  end = false,
  softActive = false,
  onClick,
}: NavRowProps) => (
  <NavLink
    to={to}
    end={end}
    onClick={onClick}
    className={({ isActive }) => rowClass(isActive, softActive)}
  >
    {({ isActive }) => (
      <>
        <Icon
          size={14}
          strokeWidth={1.6}
          aria-hidden="true"
          className={`shrink-0 transition-opacity ${isActive ? 'opacity-100' : 'opacity-75'}`}
        />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </>
    )}
  </NavLink>
);

interface ContextRowProps {
  readonly to: string;
  readonly label: string;
  readonly icon?: typeof List;
  readonly current: boolean;
  readonly count?: number;
  readonly onClick?: (() => void) | undefined;
}

/** One row in the active function's own map. */
const ContextRow = ({
  to,
  label,
  icon: Icon,
  current,
  count,
  onClick,
}: ContextRowProps) => (
  <Link
    to={to}
    onClick={onClick}
    aria-current={current ? 'page' : undefined}
    className={`flex h-8 items-center gap-[9px] rounded-control px-[9px] text-caption transition-colors ${
      current ? RAIL_ACTIVE_CLASS : QUIET_CHOICE_CLASS
    }`}
  >
    {Icon === undefined ? (
      <span aria-hidden="true" className="size-[14px] shrink-0" />
    ) : (
      <Icon
        size={14}
        strokeWidth={1.6}
        aria-hidden="true"
        className={`shrink-0 ${current ? 'opacity-100' : 'opacity-70'}`}
      />
    )}
    <span className="min-w-0 flex-1 truncate">{label}</span>
    {count !== undefined && count > 0 && (
      <span className="shrink-0 text-caption tabular-nums text-text-disabled">{count}</span>
    )}
  </Link>
);

const SECTION_LABEL_CLASS =
  'px-[9px] pb-1.5 text-caption font-medium tracking-[0.08em] text-text-disabled';
const OUTLINE_LABEL_CLASS =
  'select-none pl-[9px] pr-[9px] pb-2.5 text-caption font-medium leading-4 tracking-[0.08em] text-text-disabled';

interface AppSidebarProps {
  readonly variant?: 'rail' | 'sheet';
  readonly onNavigate?: (() => void) | undefined;
  /** A window-level status line, drawn last in the foot. */
  readonly footerNotice?: ReactNode;
}

/**
 * The window's rail.
 *
 * The visual frame is Mist's prototype: a transparent 176px column, a compact
 * set of destinations, the 回看 card, and the workspace controls at the foot.
 * The application mark and product name sit above the destinations and return
 * to the configured home.
 * Craft contributes only the navigation logic: the active function extends the
 * same column with its own map instead of asking the page to draw a second
 * navigation beside it.
 */
const AppSidebar = ({ variant = 'rail', onNavigate, footerNotice }: AppSidebarProps) => {
  const { status } = useWorkspace();
  const isReady = status !== 'resolving';
  const repository = useJournalRepository();
  const revision = useWorkspaceRevision();
  const location = useLocation();
  const documents = useOpenDocuments();
  const notes = useNoteNames();
  const myDayKeys = useMyDayKeys();

  /*
   * The rail's body scrolls, not just its destinations: the 回看 card sits
   * below the map and travels with the same scrollport.
   */
  const body = useRef<HTMLDivElement | null>(null);
  useAutoHideScrollbar(body);

  const today = toLocalDay(new Date());
  const isTasks = location.pathname.startsWith('/tasks');
  const isNotes = location.pathname.startsWith('/notes');
  const isSettings = location.pathname.startsWith('/settings');
  const isOnInsight = location.pathname.startsWith('/insight');
  const noteOutline = useRegisteredNoteOutline();
  const isOpenNote =
    location.pathname.startsWith('/notes/') && location.pathname !== '/notes/';

  const { data: activity } = useRequest(
    async () => (isReady ? repository.activity() : undefined),
    { refreshDeps: [repository, isReady, revision] },
  );
  const { data: taskWorkspace } = useRequest(
    async () => (isReady && isTasks ? repository.tasks() : undefined),
    { refreshDeps: [repository, isReady, isTasks, revision] },
  );

  const days = useMemo(() => activity?.days ?? [], [activity]);
  let characters = 0;
  for (const day of days) {
    characters += day.characters;
  }

  /*
   * The prototype reports the shape of the last seven days, not a dashboard.
   * The bars are derived from the same activity snapshot as 光阴.
   */
  const week = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => {
        const date = new Date();
        date.setDate(date.getDate() - (6 - index));
        const day = toLocalDay(date);
        const recorded = days.find((candidate) => candidate.day === day);
        return {
          day,
          entries: recorded?.entries ?? 0,
          isToday: index === 6,
        };
      }),
    [days],
  );
  const weekEntries = week.reduce((sum, day) => sum + day.entries, 0);
  const peak = Math.max(1, ...week.map((day) => day.entries));
  const hasActivity = characters > 0;

  const currentTaskView = parseTaskListView(
    new URLSearchParams(location.search).get('list'),
  );
  const openTasks = useMemo(() => taskWorkspace?.open ?? [], [taskWorkspace]);
  const taskCounts = useMemo(
    () =>
      countsFor(openTasks, {
        today,
        myDayKeys,
      }),
    [myDayKeys, openTasks, today],
  );
  const pinnedNotes = documents?.pinned ?? [];
  const requestedSettingsSection = new URLSearchParams(location.search).get('section');
  const currentSettingsSection =
    SETTINGS_SECTIONS.find((section) => section.id === requestedSettingsSection)?.id ??
    SETTINGS_SECTIONS[0]?.id;
  const contextMode = isTasks
    ? 'tasks'
    : isNotes
      ? 'notes'
      : isSettings
        ? 'settings'
        : 'none';

  return (
    <aside
      aria-label="工作区"
      data-sidebar-rail
      className={
        variant === 'rail'
          ? 'relative z-10 hidden h-full w-[var(--app-rail-width)] shrink-0 flex-col px-2 pb-2 pt-0.5 lg:flex'
          : 'app-material relative z-10 flex h-full w-72 max-w-[85vw] shrink-0 flex-col rounded-r-[var(--app-shell-radius)] px-2 pb-2 pt-0.5'
      }
    >
      <Link
        to="/"
        state={APP_HOME_STATE}
        aria-label="回到应用主页"
        title="回到应用主页"
        data-app-home
        className="flex h-8 shrink-0 items-center gap-[9px] rounded-control px-[9px] text-caption text-text-secondary transition-colors hover:bg-bg-ui focus-visible:bg-bg-ui focus-visible:outline-none"
      >
        <img
          src="/logo.svg"
          alt=""
          aria-hidden="true"
          className="size-[22px] shrink-0 rounded-[5px]"
        />
        <span className="truncate font-medium text-text-primary">OrgDown</span>
      </Link>

      <div
        ref={body}
        data-sidebar-body
        className="flex min-h-0 flex-1 flex-col overflow-y-auto pt-3"
      >
        <nav aria-label="三个目的地" className="flex shrink-0 flex-col gap-px">
          <NavRow to="/timeline" end label="随记" icon={List} onClick={onNavigate} />
          <NavRow
            to="/notes"
            label="文稿"
            icon={FileText}
            softActive={isNotes}
            onClick={onNavigate}
          />
          <NavRow
            to="/tasks"
            label="待办"
            icon={ListChecks}
            softActive={isTasks}
            onClick={onNavigate}
          />
        </nav>

        {contextMode !== 'none' && (
          <section
            key={contextMode}
            data-sidebar-context={contextMode}
            data-sidebar-context-enter
            aria-label={
              contextMode === 'tasks'
                ? '待办清单'
                : contextMode === 'notes' && isOpenNote && noteOutline !== null
                  ? '文稿大纲'
                  : contextMode === 'notes'
                    ? '文稿快捷入口'
                    : '设置分节'
            }
            className="mt-5 border-t border-border-subtle/70 pt-4"
          >
            <p
              className={
                contextMode === 'notes' && isOpenNote && noteOutline !== null
                  ? OUTLINE_LABEL_CLASS
                  : SECTION_LABEL_CLASS
              }
            >
              {contextMode === 'tasks'
                ? '清单'
                : contextMode === 'notes' && isOpenNote && noteOutline !== null
                  ? '大纲'
                  : contextMode === 'notes'
                  ? '文稿'
                  : '设置'}
            </p>

            {contextMode === 'tasks' && (
              <nav aria-label="待办清单" className="flex flex-col gap-px">
                {TASK_VIEWS.map((option) => (
                  <ContextRow
                    key={option.value}
                    to={taskViewHref(option.value)}
                    label={option.label}
                    icon={TASK_VIEW_ICONS[option.value]}
                    current={option.value === currentTaskView}
                    count={taskCounts[option.value]}
                    onClick={onNavigate}
                  />
                ))}
              </nav>
            )}

            {contextMode === 'notes' && isOpenNote && noteOutline !== null ? (
              <div data-note-outline-rail>
                {noteOutline.entries.length === 0 ? (
                  <p className="py-1.5 text-caption text-text-disabled">还没有分节</p>
                ) : (
                  <NoteOutline
                    entries={noteOutline.entries}
                    current={noteOutline.current}
                    variant="rail"
                    onOpen={(anchor) => {
                      noteOutline.onOpen(anchor);
                      onNavigate?.();
                    }}
                  />
                )}
              </div>
            ) : contextMode === 'notes' ? (
              <nav aria-label="文稿快捷入口" className="flex flex-col gap-px">
                <ContextRow
                  to="/notes"
                  label="所有文稿"
                  icon={FileText}
                  current={location.pathname === '/notes'}
                  onClick={onNavigate}
                />
                {pinnedNotes.length > 0 && (
                  <>
                    <p className="px-[9px] pb-1 pt-2 text-caption text-text-disabled">固定</p>
                    {pinnedNotes.map((slug) => (
                      <ContextRow
                        key={slug}
                        to={`/notes/${encodeURIComponent(slug)}`}
                        label={notes.titleOf(slug)}
                        icon={FileText}
                        current={location.pathname === `/notes/${encodeURIComponent(slug)}`}
                        onClick={onNavigate}
                      />
                    ))}
                  </>
                )}
              </nav>
            ) : null}

            {contextMode === 'settings' && (
              <nav aria-label="设置分节" className="flex flex-col gap-px">
                {SETTINGS_SECTIONS.map((section) => (
                  <ContextRow
                    key={section.id}
                    to={
                      section.id === SETTINGS_SECTIONS[0]?.id
                        ? '/settings'
                        : `/settings?section=${encodeURIComponent(section.id)}`
                    }
                    label={section.label}
                    current={section.id === currentSettingsSection}
                    onClick={onNavigate}
                  />
                ))}
              </nav>
            )}
          </section>
        )}

        <div className="flex-1" />
      </div>

      <div className="mt-auto shrink-0 px-1 pb-0.5 pt-2">
        {hasActivity && (
          <Link
            to="/insight"
            onClick={onNavigate}
            aria-current={isOnInsight ? 'page' : undefined}
            aria-label="回看"
            data-insight-card
            className={`mb-2 flex h-8 items-center gap-2 rounded-[9px] px-2 text-left transition-colors ${
              isOnInsight
                ? RAIL_ACTIVE_CLASS
                : 'bg-rail-card shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:bg-rail-card-hover'
            }`}
          >
            <b
              data-insight-value="week"
              className="shrink-0 font-mono text-ui font-semibold leading-none tabular-nums tracking-[-0.02em] text-text-primary"
            >
              {weekEntries}
            </b>
            <span className="shrink-0 text-caption text-text-secondary">条</span>
            <span
              data-activity-week
              aria-hidden="true"
              className="flex h-3 min-w-0 flex-1 items-end justify-between gap-1"
            >
              {week.map((day) => (
                <i
                  key={day.day}
                  title={`${day.day} · ${day.entries} 条`}
                  className={`max-w-3 flex-1 rounded-[1px] ${
                    day.isToday ? 'bg-text-soft' : 'bg-border-default'
                  }`}
                  style={{ height: `${Math.max(2, Math.round((day.entries / peak) * 10))}px` }}
                />
              ))}
            </span>
            <ChevronRight size={12} strokeWidth={1.6} aria-hidden="true" className="shrink-0 opacity-60" />
          </Link>
        )}
        <div className="border-t border-border-subtle/70 pt-2">
          <RunningClock />
          <NavLink
            to="/settings"
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex h-8 w-full items-center gap-[9px] rounded-[8px] px-[9px] text-label transition-colors ${
                isActive
                  ? isSettings
                    ? 'bg-bg-ui text-text-primary'
                    : RAIL_ACTIVE_CLASS
                  : 'text-text-secondary hover:bg-bg-ui-hover hover:text-text-primary'
              }`
            }
          >
            <Settings size={14} strokeWidth={1.6} aria-hidden="true" className="opacity-75" />
            <span className="min-w-0 flex-1 truncate text-left">设置</span>
          </NavLink>
          {footerNotice}
        </div>
      </div>
    </aside>
  );
};

export default AppSidebar;
