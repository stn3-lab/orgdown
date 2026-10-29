import { useRef, type ReactNode } from 'react';
import { useRequest } from 'ahooks';
import {
  CalendarDays,
  ChevronRight,
  FileText,
  List,
  ListChecks,
  PenLine,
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

/*
 * The rail's report carries Apple Journal's Insights *content* (`ADR-0275`): a
 * figure large, a cadence and a total beside it, three answers in one card. The
 * arrangement is borrowed because it is the shortest one; the drawing is ours —
 * Mist's own surface, ink and icon, no accent fill and no gradient, because the
 * rail is a neutral plane and the work card is the only object that gets to be
 * a colour.
 */

/** One compact row of the rail. */
interface NavRowProps {
  readonly to: string;
  readonly label: string;
  readonly icon: typeof List;
  readonly end?: boolean;
  readonly onClick?: (() => void) | undefined;
}

/**
 * A destination row: 32px tall, one icon, one word.
 *
 * The selected row is a white pill with an inner hairline rather than a raised
 * card — the rail reports where you are without pretending to be a surface
 * (`docs/design-system.md` §2).
 *
 * The icon is 14px beside a 13px word, and drawn at three quarters ink until the
 * row is the one you are on. A glyph at the size of its label competes with it:
 * the rail is read by its words, and the mark only says which kind of place each
 * word is (`ADR-0273`).
 */
const rowClass = ({ isActive }: { readonly isActive: boolean }): string =>
  `flex h-8 items-center gap-[9px] rounded-[8px] px-[9px] text-label transition-colors ${
    isActive
      ? 'bg-bg-active-pill font-medium text-text-primary shadow-[0_1px_2px_rgba(16,24,40,0.05),inset_0_0_0_1px_var(--app-border-active-ring)]'
      : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
  }`;

const NavRow = ({ to, label, icon: Icon, end = false, onClick }: NavRowProps) => (
  <NavLink to={to} end={end} onClick={onClick} className={rowClass}>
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

interface AppSidebarProps {
  readonly variant?: 'rail' | 'sheet';
  readonly onNavigate?: (() => void) | undefined;
  /** A window-level status line, drawn last in the foot. */
  readonly footerNotice?: ReactNode;
}

/**
 * The window's rail: the activity card, then the three destinations.
 *
 * A rail is a map, not a dashboard. It reports the writing in one card — this
 * year's records, the days they were written on and the characters written
 * altogether (`ADR-0275`) — and names the three places work happens: the
 * journal, the documents and the tasks. It paints nothing itself; the work card
 * beside it is the window's surface, and the report is a quiet panel on the
 * rail rather than a second card (`docs/design-system.md` §2).
 *
 * Counts, task sub-lists and saved views used to live here. They turned the
 * map into a second index of the workspace: a number beside every destination,
 * five rows for one page's filters, and a list of searches nobody could
 * distinguish from the destinations they looked like. Those facts still exist;
 * they belong to the page they describe, and saved views now open from the
 * command palette (`ADR-0266`).
 *
 * The name and the mark used to stand at the top of the rail. They left with
 * the window's chrome (`ADR-0270`): the host already says which application
 * this is, and the rail's first row is now the first place, not a logo with a
 * subtitle explaining what a local plain-text journal is.
 *
 * @param props - Which shape to draw, and what to do after a row is taken.
 * @returns The rail or the drawer's contents.
 */
const AppSidebar = ({ variant = 'rail', onNavigate, footerNotice }: AppSidebarProps) => {
  const { status } = useWorkspace();
  const isReady = status !== 'resolving';
  const repository = useJournalRepository();
  const revision = useWorkspaceRevision();
  const location = useLocation();

  /*
   * The rail's body scrolls, not just its destinations: the 回看 card stands
   * above them (`ADR-0273`), so it travels with the same scrollport.
   */
  const body = useRef<HTMLDivElement | null>(null);
  useAutoHideScrollbar(body);

  const today = toLocalDay(new Date());

  /*
   * One read, three figures (`ADR-0275`). The activity days are the same
   * snapshot the review page counts, so the rail's "this year" and the page's
   * totals are two readings of one record rather than two records.
   */
  const { data: activity } = useRequest(
    async () => (isReady ? repository.activity() : undefined),
    { refreshDeps: [repository, isReady, revision] },
  );

  const days = activity?.days ?? [];
  const year = today.slice(0, 4);
  let yearEntries = 0;
  let yearDays = 0;
  let characters = 0;
  for (const day of days) {
    characters += day.characters;
    if (day.day.startsWith(year)) {
      yearEntries += day.entries;
      yearDays += 1;
    }
  }

  /** Whether the card has anything to report. An untouched workspace has not. */
  const hasActivity = characters > 0 || days.length > 0;
  const isOnReview = location.pathname.startsWith('/review');

  return (
    <aside
      aria-label="工作区"
      className={
        variant === 'rail'
          ? 'relative z-10 hidden w-[var(--app-rail-width)] shrink-0 flex-col px-2 pb-2 pt-0.5 lg:flex lg:h-full'
          : 'app-material relative z-10 flex h-full w-72 max-w-[85vw] shrink-0 flex-col rounded-r-[var(--app-shell-radius)] px-2 pb-2 pt-0.5'
      }
    >
      {/*
        The rail's first row stands level with the work card's top edge
        (`ADR-0273`): two columns that begin at the same height read as one
        window, and the 12px it used to start lower read as a rail hanging from
        the title bar.
      */}
      <div ref={body} className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        {/*
          The report stands **above** the three destinations (`ADR-0273`): it is
          where the rail reports, and a report is read before a map is walked.
          The gap under it keeps it from joining the list — it is a card about
          the writing, not a fourth place.
        */}
        {hasActivity && (
          <Link
            to="/review/time"
            onClick={onNavigate}
            aria-current={isOnReview ? 'page' : undefined}
            aria-label="回看"
            data-insight-card
            className={`mb-4 flex flex-col rounded-[12px] px-3 pb-3 pt-2.5 text-left transition-colors ${
              isOnReview
                ? 'bg-bg-active-pill shadow-[0_1px_2px_rgba(16,24,40,0.05),inset_0_0_0_1px_var(--app-border-active-ring)]'
                : 'bg-rail-card shadow-[0_1px_2px_rgba(16,24,40,0.04),inset_0_0_0_1px_var(--app-border-subtle)] hover:bg-rail-card-hover'
            }`}
          >
            <span className="flex items-center justify-between text-label font-semibold text-text-secondary">
              回看
              <ChevronRight size={13} strokeWidth={1.6} aria-hidden="true" className="opacity-70" />
            </span>
            {/*
              Three figures, one glance (`ADR-0275`): how much was written this
              year, how many days that was spread over, and how much has been
              written altogether. The arrangement is Apple Journal's Insights
              card; the drawing is Mist's — the rail's quiet panel, four levels
              of ink, no accent fill and no gradient. The card explains nothing
              beyond its labels.
            */}
            <span className="mt-1.5 flex items-start justify-between gap-2">
              <span className="flex min-w-0 flex-col">
                <b
                  data-insight-value="entries"
                  className="text-h1-m font-semibold leading-none tabular-nums tracking-[-0.02em] text-text-primary"
                >
                  {yearEntries.toLocaleString('zh-CN')}
                </b>
                <span className="mt-1.5 text-label text-text-secondary">条记录</span>
                <span className="text-caption text-text-disabled">今年</span>
              </span>
              <span className="flex shrink-0 flex-col gap-2">
                <span className="flex flex-col">
                  <span className="flex items-center gap-1">
                    <CalendarDays
                      size={12}
                      strokeWidth={1.6}
                      aria-hidden="true"
                      className="text-text-secondary"
                    />
                    <b
                      data-insight-value="days"
                      className="text-h3-d font-semibold leading-none tabular-nums text-text-primary"
                    >
                      {yearDays.toLocaleString('zh-CN')}
                    </b>
                  </span>
                  <span className="mt-1 text-caption text-text-disabled">记录天数</span>
                </span>
                <span className="flex flex-col">
                  <span className="flex items-center gap-1">
                    <PenLine
                      size={12}
                      strokeWidth={1.6}
                      aria-hidden="true"
                      className="text-text-secondary"
                    />
                    <b
                      data-insight-value="characters"
                      className="text-h3-d font-semibold leading-none tabular-nums text-text-primary"
                    >
                      {characters.toLocaleString('zh-CN')}
                    </b>
                  </span>
                  <span className="mt-1 text-caption text-text-disabled">累计字数</span>
                </span>
              </span>
            </span>
          </Link>
        )}

        <nav aria-label="三个目的地" className="flex shrink-0 flex-col gap-px">
          <NavRow to="/timeline" end label="随记" icon={List} onClick={onNavigate} />
          <NavRow to="/notes" label="文稿" icon={FileText} onClick={onNavigate} />
          <NavRow to="/tasks" label="待办" icon={ListChecks} onClick={onNavigate} />
        </nav>
      </div>

      <div className="mt-auto border-t border-border-subtle/70 px-1 pt-2.5">
        <RunningClock />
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
          <Settings size={14} strokeWidth={1.6} aria-hidden="true" className="opacity-75" />
          <span className="min-w-0 flex-1 truncate text-left">设置</span>
        </NavLink>
        {footerNotice}
      </div>
    </aside>
  );
};

export default AppSidebar;
