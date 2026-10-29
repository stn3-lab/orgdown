import { Navigate, NavLink, useParams } from 'react-router-dom';
import { addDays, startOfWeek } from '@/shared/lib/date/day-arithmetic';
import { formatCardDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import TimePanel from '@/features/review/panels/TimePanel';
import OrganisePanel from '@/features/review/panels/OrganisePanel';
import DiscoverPanel from '@/features/review/panels/DiscoverPanel';
import {
  PageHeading,
  PageShell,
  PageToolbar,
} from '@/shared/components/layouts/PageFrame';
import { ACTIVE_PILL_CLASS, QUIET_CHOICE_CLASS } from '@/shared/components/ui/surface';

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
 * The shell owns the place's name, its week and its tabs. A panel draws the
 * body only: a second toolbar under this one made the week look like two
 * places, and the calendar's period was a second `h1` on the same screen.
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
    <PageShell className="flex min-h-full flex-col" data-review-shell>
      <PageToolbar>
        <PageHeading
          title="回看"
          meta={
            <p className="text-label tabular-nums text-text-secondary">
              本周 · {formatCardDay(weekStart)} – {formatCardDay(weekEnd)}
            </p>
          }
        />
        <nav aria-label="回看视图" className="ml-auto flex shrink-0 items-center gap-1">
          {VIEWS.map((entry) => (
            <NavLink
              key={entry.view}
              to={`/review/${entry.view}`}
              aria-current={active === entry.view ? 'page' : undefined}
              className={`flex h-7 items-center rounded-control px-2.5 text-label transition-colors ${
                active === entry.view ? ACTIVE_PILL_CLASS : QUIET_CHOICE_CLASS
              }`}
            >
              {entry.label}
            </NavLink>
          ))}
        </nav>
      </PageToolbar>

      <div className="min-h-0 flex-1">
        {active === 'time' && <TimePanel />}
        {active === 'organise' && <OrganisePanel />}
        {active === 'discover' && <DiscoverPanel />}
      </div>
    </PageShell>
  );
};

export default ReviewPage;
