import { useMemo, useRef, type ReactNode } from 'react';
import { useRequest } from 'ahooks';
import { ChevronRight, FileText, type LucideIcon } from 'lucide-react';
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
import {
  navRowClass,
  RAIL_CARD_CLASS,
} from '@/shared/components/ui/interaction';
import { ACTIVE_SURFACE_CLASS } from '@/shared/components/ui/surface';
import { APP_HOME_STATE } from '@/shared/lib/navigation/app-home';
import {
  PRIMARY_SYSTEM_DESTINATIONS,
  SYSTEM_DESTINATIONS,
  isSystemDestinationCurrent,
  systemLocationAt,
} from '@/shared/lib/navigation/system-destinations';
import NoteOutline from '@/features/note-outline/components/NoteOutline';
import { useRegisteredNoteOutline } from '@/features/note-outline/model/note-outline-context';

/** One compact row of the rail. */
interface NavRowProps {
  readonly to: string;
  readonly label: string;
  readonly icon: LucideIcon;
  readonly onClick?: (() => void) | undefined;
}

/**
 * A destination row: 32px tall, one icon, one word.
 *
 * The selected row is a white pill with an inner hairline. Every primary
 * destination uses this same state whether or not it also owns a contextual
 * map; the map is subordinate structure, not a second definition of selection.
 */
const rowClass = (isActive: boolean): string =>
  navRowClass(isActive ? 'selected' : 'rest');

const NavRow = ({
  to,
  label,
  icon: Icon,
  onClick,
}: NavRowProps) => (
  <NavLink
    to={to}
    onClick={onClick}
    data-interaction-role="nav-row"
    className={({ isActive }) => rowClass(isActive)}
  >
    {({ isActive }) => (
      <>
        <Icon
          size={14}
          strokeWidth={1.6}
          aria-hidden="true"
          className={`shrink-0 transition-opacity duration-fast ease-standard ${
            isActive ? 'opacity-100' : 'opacity-75'
          }`}
        />
        <span className="min-w-0 flex-1 truncate">{label}</span>
      </>
    )}
  </NavLink>
);

interface ContextRowProps {
  readonly to: string;
  readonly label: string;
  readonly icon?: LucideIcon;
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
    data-interaction-role="nav-row"
    data-interaction-state={current ? 'selected' : 'rest'}
    aria-current={current ? 'location' : undefined}
    className={navRowClass(current ? 'selected' : 'rest')}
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
  const systemLocation = systemLocationAt(location.pathname);
  const currentDestination = systemLocation?.destination ?? null;
  const isTasks = isSystemDestinationCurrent(SYSTEM_DESTINATIONS.tasks.id, location.pathname);
  const isNotes = isSystemDestinationCurrent(SYSTEM_DESTINATIONS.notes.id, location.pathname);
  const isOnInsight = isSystemDestinationCurrent(
    SYSTEM_DESTINATIONS.insight.id,
    location.pathname,
  );
  const noteOutline = useRegisteredNoteOutline();
  const isOpenNote = isNotes && systemLocation?.isRoot === false;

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
  const contextMode = currentDestination?.context ?? 'none';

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
        data-interaction-role="nav-row"
        className={`${navRowClass('rest')} shrink-0 focus-visible:bg-bg-ui-hover focus-visible:outline-none`}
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
          {PRIMARY_SYSTEM_DESTINATIONS.map((destination) => (
            <NavRow
              key={destination.id}
              to={destination.path}
              label={destination.label}
              icon={destination.icon}
              onClick={onNavigate}
            />
          ))}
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
            data-interaction-role="pickable-card"
            data-interaction-state={isOnInsight ? 'selected' : 'rest'}
            className={`mb-2 flex h-8 items-center gap-2 rounded-control px-2 text-left transition-colors duration-fast ease-standard ${
              isOnInsight ? ACTIVE_SURFACE_CLASS : RAIL_CARD_CLASS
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
            to={SYSTEM_DESTINATIONS.settings.path}
            onClick={onNavigate}
            data-interaction-role="nav-row"
            className={({ isActive }) =>
              `${navRowClass(isActive ? 'selected' : 'rest')} w-full text-label`
            }
          >
            <SYSTEM_DESTINATIONS.settings.icon
              size={14}
              strokeWidth={1.6}
              aria-hidden="true"
              className="opacity-75"
            />
            <span className="min-w-0 flex-1 truncate text-left">
              {SYSTEM_DESTINATIONS.settings.label}
            </span>
          </NavLink>
          {footerNotice}
        </div>
      </div>
    </aside>
  );
};

export default AppSidebar;
