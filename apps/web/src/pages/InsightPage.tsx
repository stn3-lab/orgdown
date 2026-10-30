import { addDays, startOfWeek } from '@/shared/lib/date/day-arithmetic';
import { formatCardDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import InsightStats from '@/features/insight/components/InsightStats';
import InsightCalendar from '@/features/insight/components/InsightCalendar';
import {
  PageBody,
  PageHeading,
  PageShell,
  PageToolbar,
} from '@/shared/components/layouts/PageFrame';

/**
 * 光阴: what the time went on, and what is coming (`ADR-0288`).
 *
 * The calendar, the weekly count and the statistics used to be three readings
 * of one place with tabs between them. They answer one question — where the
 * time went, and when something is due — so they are one page that scrolls:
 * the numbers first, because they are the answer, and the calendar after them,
 * because it is the detail.
 *
 * @returns The rendered page.
 */
const InsightPage = () => {
  const today = toLocalDay(new Date());
  const weekStart = startOfWeek(today);
  const weekEnd = addDays(weekStart, 6);

  return (
    <PageShell data-insight-shell>
      <PageToolbar>
        <PageHeading
          title="光阴"
          meta={
            <p className="text-label tabular-nums text-text-secondary">
              本周 · {formatCardDay(weekStart)} – {formatCardDay(weekEnd)}
            </p>
          }
        />
      </PageToolbar>

      <PageBody className="pb-24 pt-5">
        <InsightStats />
        <div className="mt-10">
          <InsightCalendar />
        </div>
      </PageBody>
    </PageShell>
  );
};

export default InsightPage;
