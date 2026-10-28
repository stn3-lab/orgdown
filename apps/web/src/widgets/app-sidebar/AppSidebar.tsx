import { useRef, type ReactNode } from 'react';
import { useRequest } from 'ahooks';
import {
  BookText,
  ChevronRight,
  ListTodo,
  MessageCircle,
  NotebookPen,
  Plus,
  Settings,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { formatClockDuration } from '@orgdown/orgdown-core';
import { addDays, startOfWeek } from '@/shared/lib/date/day-arithmetic';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import { useAutoHideScrollbar } from '@/shared/hooks/use-auto-hide-scrollbar';
import { useWorkspace } from '@/app/providers/workspace-context';
import { useChatPanel } from '@/features/universal-chat/store/chat-panel-context';
import RunningClock from '@/features/time-tracking/components/RunningClock';
import AppearanceToggle from '@/widgets/appearance-toggle/AppearanceToggle';
import {
  useJournalRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';

/** One compact row of the rail. */
interface NavRowProps {
  readonly to: string;
  readonly label: string;
  readonly icon: typeof BookText;
  readonly end?: boolean;
  readonly onClick?: (() => void) | undefined;
}

/**
 * A destination row: 32px tall, one icon, one word.
 *
 * The selected row is a white pill with an inner hairline rather than a raised
 * card — the rail reports where you are without pretending to be a surface
 * (`docs/design-system.md` §2).
 */
const rowClass = ({ isActive }: { readonly isActive: boolean }): string =>
  `flex h-8 items-center gap-[9px] rounded-[8px] px-[9px] text-label transition-colors ${
    isActive
      ? 'bg-bg-active-pill font-medium text-text-primary shadow-[0_1px_2px_rgba(16,24,40,0.05),inset_0_0_0_1px_var(--app-border-active-ring)]'
      : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
  }`;

const NavRow = ({ to, label, icon: Icon, end = false, onClick }: NavRowProps) => (
  <NavLink to={to} end={end} onClick={onClick} className={rowClass}>
    <Icon size={16} strokeWidth={1.6} aria-hidden="true" className="shrink-0 opacity-80" />
    <span className="min-w-0 flex-1 truncate">{label}</span>
  </NavLink>
);

interface AppSidebarProps {
  readonly variant?: 'rail' | 'sheet';
  readonly onNavigate?: (() => void) | undefined;
  /** A window-level status line, drawn last in the foot. */
  readonly footerNotice?: ReactNode;
}

/**
 * The window's rail: three destinations and the week.
 *
 * A rail is a map, not a dashboard. It names the three places work happens —
 * the journal, the documents and the tasks — and then reports the week in one
 * card. It paints nothing itself; the work card beside it is the only raised
 * surface (`docs/design-system.md` §2).
 *
 * Counts, task sub-lists and saved views used to live here. They turned the
 * map into a second index of the workspace: a number beside every destination,
 * five rows for one page's filters, and a list of searches nobody could
 * distinguish from the destinations they looked like. Those facts still exist;
 * they belong to the page they describe, and saved views now open from the
 * command palette (`ADR-0266`).
 *
 * @param props - Which shape to draw, and what to do after a row is taken.
 * @returns The rail or the drawer's contents.
 */
const AppSidebar = ({ variant = 'rail', onNavigate, footerNotice }: AppSidebarProps) => {
  const { status } = useWorkspace();
  const isReady = status !== 'resolving';
  const repository = useJournalRepository();
  const revision = useWorkspaceRevision();
  const chat = useChatPanel();
  const location = useLocation();
  const nav = useRef<HTMLElement | null>(null);
  useAutoHideScrollbar(nav);

  const today = toLocalDay(new Date());
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 7);

  /*
   * The card speaks for the week, so it asks for the week: the activity days
   * give "how much was written", the clock records give "how long it was
   * worked on". Both are derived reads of the same files the pages show.
   */
  const { data: activity } = useRequest(
    async () => (isReady ? repository.activity() : undefined),
    { refreshDeps: [repository, isReady, revision] },
  );
  const { data: weekRecords } = useRequest(
    async () => (isReady ? repository.clockRecords({ from: weekStart, to: weekEnd }) : undefined),
    { refreshDeps: [repository, isReady, revision, weekStart, weekEnd] },
  );

  const days = new Map((activity?.days ?? []).map((day) => [day.day, day.entries]));
  const weekDays = Array.from({ length: 7 }, (_, index) => addDays(weekStart, index));
  const weekEntries = weekDays.reduce((total, day) => total + (days.get(day) ?? 0), 0);
  const busiest = Math.max(1, ...weekDays.map((day) => days.get(day) ?? 0));
  const focusMinutes = (weekRecords ?? []).reduce((total, record) => total + record.minutes, 0);

  /** Whether the card has anything to report. An untouched workspace has not. */
  const hasWeek = (activity?.days.length ?? 0) > 0 || (weekRecords?.length ?? 0) > 0;
  const isOnReview = location.pathname.startsWith('/review');

  return (
    <aside
      aria-label="工作区"
      className={
        variant === 'rail'
          ? 'relative z-10 hidden w-[var(--app-rail-width)] shrink-0 flex-col px-2 pb-2 pt-2 lg:flex lg:h-full'
          : 'app-material relative z-10 flex h-full w-72 max-w-[85vw] shrink-0 flex-col rounded-r-[var(--app-shell-radius)] px-2 pb-2 pt-2'
      }
    >
      {/*
        macOS draws the real traffic lights in this strip. It is absent on the
        web and in the drawer; only the native window contributes window chrome.
      */}
      <div
        aria-hidden="true"
        data-window-drag
        className={variant === 'rail' ? 'window-drag-row -mx-2' : 'hidden'}
      />

      <div className="flex items-center gap-[9px] px-[9px] pb-5 pt-4">
        <img src="/logo.svg" alt="" aria-hidden="true" className="size-[26px] shrink-0 rounded-[3px]" />
        <span className="min-w-0">
          <p className="truncate text-ui font-semibold tracking-[-0.022em] text-text-primary">
            OrgDown
          </p>
          <p className="mt-0.5 truncate text-caption text-text-disabled">本地 · 纯文本</p>
        </span>
      </div>

      <section aria-label="下一步" className="mb-4">
        <Link
          to="/timeline?compose=1"
          onClick={onNavigate}
          className="flex h-8 w-full min-w-0 items-center gap-[9px] rounded-[8px] px-[9px] text-label font-medium text-text-primary transition-colors hover:bg-bg-ui"
        >
          <span className="grid size-4 shrink-0 place-items-center rounded-[3px] bg-brand-primary/12 text-brand-text">
            <Plus size={12} strokeWidth={2} aria-hidden="true" />
          </span>
          <span className="truncate">记下此刻</span>
          <kbd className="ml-auto font-sans text-caption font-normal tracking-normal text-text-disabled">
            ⌘ N
          </kbd>
        </Link>
      </section>

      <nav ref={nav} aria-label="三个目的地" className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto">
        <NavRow to="/timeline" end label="随记" icon={BookText} onClick={onNavigate} />
        <NavRow to="/notes" label="文稿" icon={NotebookPen} onClick={onNavigate} />
        <NavRow to="/tasks" label="待办" icon={ListTodo} onClick={onNavigate} />

        {/*
          The week sits below the three destinations rather than beside them:
          it is where the rail reports, not a fourth place. The numbers are the
          affordance, so the card is read before it is clicked.
        */}
        {hasWeek && (
          <Link
            to="/review/time"
            onClick={onNavigate}
            aria-current={isOnReview ? 'page' : undefined}
            aria-label="回看，查看这一周"
            className={`mt-4 flex flex-col gap-[7px] rounded-[12px] px-[11px] pb-[9px] pt-[10px] text-left transition-colors ${
              isOnReview
                ? 'bg-bg-active-pill shadow-[0_1px_2px_rgba(16,24,40,0.05),inset_0_0_0_1px_var(--app-border-active-ring)]'
                : 'bg-rail-card shadow-[0_1px_2px_rgba(16,24,40,0.04),inset_0_0_0_1px_var(--app-border-subtle)] hover:bg-rail-card-hover'
            }`}
          >
            <span className="flex items-center justify-between text-caption text-text-secondary">
              回看
              <ChevronRight size={13} strokeWidth={1.6} aria-hidden="true" className="opacity-70" />
            </span>
            <span className="flex items-baseline gap-[5px]">
              <b className="font-mono text-h2-d font-semibold tabular-nums tracking-[-0.02em] text-text-primary">
                {weekEntries}
              </b>
              <span className="text-caption text-text-secondary">条记录</span>
            </span>
            <span
              aria-hidden="true"
              className="flex h-[18px] items-end justify-between gap-1 border-b border-border-subtle pb-[3px]"
            >
              {weekDays.map((day) => {
                const count = days.get(day) ?? 0;
                return (
                  <i
                    key={day}
                    className={`max-w-3 flex-1 rounded-[1px] ${
                      day === today ? 'bg-text-soft' : 'bg-border-default'
                    }`}
                    style={{ height: `${3 + (count / busiest) * 12}px` }}
                  />
                );
              })}
            </span>
            <span className="overflow-hidden text-ellipsis whitespace-nowrap text-caption text-text-disabled">
              本周{focusMinutes > 0 ? ` · 专注 ${formatClockDuration(focusMinutes)}` : ''}
            </span>
          </Link>
        )}
      </nav>

      <div className="mt-auto border-t border-border-subtle/70 px-1 pt-2.5">
        <RunningClock />
        {chat.isAvailable && (
          <button
            type="button"
            aria-pressed={chat.isOpen}
            onClick={() => {
              chat.toggle();
              onNavigate?.();
            }}
            className={`flex h-8 w-full items-center gap-[9px] rounded-[8px] px-[9px] text-label transition-colors ${
              chat.isOpen
                ? 'bg-bg-active-pill font-medium text-text-primary'
                : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
            }`}
          >
            <MessageCircle size={16} strokeWidth={1.6} aria-hidden="true" className="opacity-80" />
            <span className="min-w-0 flex-1 truncate text-left">对话</span>
            <span className="text-caption text-text-disabled">⌘I</span>
          </button>
        )}
        <AppearanceToggle onToggle={onNavigate} />
        <NavLink
          to="/settings"
          onClick={onNavigate}
          className={({ isActive }) =>
            `flex h-8 w-full items-center gap-[9px] rounded-[8px] px-[9px] text-label transition-colors ${
              isActive
                ? 'bg-bg-active-pill font-medium text-text-primary'
                : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
            }`
          }
        >
          <Settings size={16} strokeWidth={1.6} aria-hidden="true" className="opacity-80" />
          <span className="min-w-0 flex-1 truncate text-left">设置</span>
        </NavLink>
        {footerNotice}
      </div>
    </aside>
  );
};

export default AppSidebar;
