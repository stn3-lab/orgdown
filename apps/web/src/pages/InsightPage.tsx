import { addDays, startOfWeek } from '@/shared/lib/date/day-arithmetic';
import { formatCardDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import InsightStats from '@/features/insight/components/InsightStats';
import InsightCalendar from '@/features/insight/components/InsightCalendar';
import {
  SystemPageBody,
  SystemPageFrame,
} from '@/shared/components/layouts/SystemPageFrame';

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
    <SystemPageFrame archetype="overview" title="光阴">
      <SystemPageBody className="pb-24">
        <p className="mb-5 text-label tabular-nums text-text-secondary">
          本周 · {formatCardDay(weekStart)} – {formatCardDay(weekEnd)}
        </p>
        <InsightStats />
        <div className="mt-10">
          <InsightCalendar />
        </div>
      </SystemPageBody>
    </SystemPageFrame>
  );
};

export default InsightPage;
