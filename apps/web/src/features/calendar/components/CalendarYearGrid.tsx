import type { YearMonth } from '../model/calendar';

/** The weekdays of a mini month, as letters, the way Apple prints them. */
const WEEKDAY_INITIALS = ['一', '二', '三', '四', '五', '六', '日'] as const;

interface CalendarYearGridProps {
  /** The twelve boxes, January first. */
  readonly months: readonly YearMonth[];
  /** Opens a month (a click, as Apple does). */
  readonly onOpenMonth: (month: string) => void;
}

/**
 * The year, the way Apple Calendar draws one: twelve mini months, each with its
 * days, and a day that holds anything marked with a dot so a busy stretch is
 * visible without opening it.
 *
 * @param props - Component props.
 * @returns The rendered year.
 */
const CalendarYearGrid = ({ months, onOpenMonth }: CalendarYearGridProps) => (
  <div data-calendar-surface="year" className="grid grid-cols-3 gap-4 xl:grid-cols-4">
    {months.map((month) => (
      <section
        key={month.month}
        aria-label={month.label}
        className="border-t border-border-toolbar pt-3"
      >
        <button
          type="button"
          onClick={() => onOpenMonth(month.month)}
          className={`mb-1.5 w-full rounded-control px-1 text-left text-small font-medium transition-colors hover:bg-bg-ui-hover ${
            month.isCurrent ? 'text-functional-error' : 'text-text-primary'
          }`}
        >
          {month.label}
        </button>

        <div className="grid grid-cols-7 gap-y-0.5">
          {WEEKDAY_INITIALS.map((initial) => (
            <span key={initial} className="text-center text-label text-text-disabled">
              {initial}
            </span>
          ))}
          {month.days.map((day) => (
            <span
              key={day.day}
              className={`mx-auto flex h-4 w-4 items-center justify-center rounded-full text-label tabular-nums ${
                day.inMonth ? 'text-text-secondary' : 'text-transparent'
              } ${day.items > 0 && day.inMonth ? 'bg-brand-primary/25 font-medium text-brand-primary' : ''}`}
            >
              {day.date}
            </span>
          ))}
        </div>
      </section>
    ))}
  </div>
);

export default CalendarYearGrid;
