import { Navigate, NavLink, useParams } from 'react-router-dom';
import { addDays, startOfWeek } from '@/shared/lib/date/day-arithmetic';
import { formatCardDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import TimePanel from '@/features/review/panels/TimePanel';
import OrganisePanel from '@/features/review/panels/OrganisePanel';
import DiscoverPanel from '@/features/review/panels/DiscoverPanel';

/** The three readings of one place. */
const VIEWS = [
  { view: 'time', label: '时间' },
  { view: 'organise', label: '整理' },
  { view: 'discover', label: '发现' },
] as const;

type ReviewView = (typeof VIEWS)[number]['view'];

const isReviewView = (value: string | undefined): value is ReviewView =>
  VIEWS.some((entry) => entry.view === value);

/**
 * 回看: the week, read three ways (`ADR-0266`).
 *
 * A calendar, a review and an insights page used to be three destinations in
 * the rail. They are three questions about the same stretch of time — what
 * happened, what still has no home, and what keeps coming back — so they are
 * one place with three readings, and the address names which one is open.
 *
 * The shell owns the place's name, its week and its tabs. Each panel keeps its
 * own toolbar because what a reader needs while reading the week differs:
 * 时间 needs a scale and a date, 整理 a count of what is left, 发现 the time
 * range its numbers cover.
 *
 * @returns The review shell with the reading named by the address.
 */
const ReviewPage = () => {
  const { view } = useParams<{ view: string }>();

  if (view !== undefined && !isReviewView(view)) {
    return <Navigate to="/review/time" replace />;
  }

  const active: ReviewView = isReviewView(view) ? view : 'time';
  const today = toLocalDay(new Date());
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);

  return (
    <div className="flex h-full min-h-0 flex-col" data-review-shell>
      <header
        data-app-topbar
        data-window-drag
        className="flex min-h-[var(--app-toolbar-height)] shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border-toolbar px-[var(--app-page-gutter)]"
      >
        <h1 className="text-ui font-semibold text-text-primary">回看</h1>
        <p className="text-label text-text-secondary">
          本周 · {formatCardDay(weekStart)} – {formatCardDay(weekEnd)}
        </p>
        <nav aria-label="回看视图" className="ml-auto flex items-center gap-1">
          {VIEWS.map((entry) => (
            <NavLink
              key={entry.view}
              to={`/review/${entry.view}`}
              aria-current={active === entry.view ? 'page' : undefined}
              className={`flex h-7 items-center rounded-[8px] px-2.5 text-label transition-colors ${
                active === entry.view
                  ? 'bg-bg-active-pill font-medium text-text-primary shadow-[inset_0_0_0_1px_var(--app-border-active-ring)]'
                  : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
              }`}
            >
              {entry.label}
            </NavLink>
          ))}
        </nav>
      </header>

      <div className="min-h-0 flex-1">
        {active === 'time' && <TimePanel />}
        {active === 'organise' && <OrganisePanel />}
        {active === 'discover' && <DiscoverPanel />}
      </div>
    </div>
  );
};

export default ReviewPage;
