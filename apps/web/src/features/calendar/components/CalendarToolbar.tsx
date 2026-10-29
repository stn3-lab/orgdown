import { ChevronLeft, ChevronRight, Plus, Rss } from 'lucide-react';
import { PAGE_ICON_ACTION_CLASS } from '@/shared/components/layouts/PageFrame';
import { QUIET_SURFACE_CLASS } from '@/shared/components/ui/surface';
import { CALENDAR_SCALES, type CalendarScale } from '../model/calendar';

interface CalendarToolbarProps {
  /** What period is on screen, e.g. `2026年9月`. */
  readonly title: string;
  /** Which size is on screen. */
  readonly scale: CalendarScale;
  /** Opens the new-event dialog. */
  readonly onCreate: () => void;
  /** Opens the subscription dialog (`F-OI-006`). */
  readonly onSubscribe: () => void;
  /** Moves by one of whatever is on screen. */
  readonly onStep: (direction: -1 | 1) => void;
  /** Goes back to today. */
  readonly onToday: () => void;
  /** Changes size. */
  readonly onScale: (scale: CalendarScale) => void;
}

/**
 * The toolbar, the way Apple Calendar arranges one.
 *
 * Left to right: a plus for a new event, the period the user is looking at, the
 * three ways to move through time (back, today, forward), and a segmented
 * control for the four sizes. The period is centred and the controls sit at the
 * edges, which is what makes a calendar read as a window onto time rather than
 * as a form: the title is what it is about, everything else is navigation.
 *
 * @param props - Component props.
 * @returns The rendered toolbar.
 */
const CalendarToolbar = ({
  title,
  scale,
  onCreate,
  onSubscribe,
  onStep,
  onToday,
  onScale,
}: CalendarToolbarProps) => (
  /*
   * The calendar's own row, not a second page toolbar: the review shell already
   * owns the 46px strip with 回看 and the three readings (`ADR-0281`). The row
   * wraps (`ADR-0142`). A calendar puts six controls and the period on one line,
   * and a 320px window has room for none of that: the period was squeezed to
   * nothing and the size switcher ran off the window where nothing could reach
   * it. So below `lg` the period takes its own line and the controls flow under
   * it — the shape a phone's calendar has — while a window with room keeps the
   * one line this was designed as.
   */
  <div
    data-calendar-toolbar
    className="flex flex-wrap items-center gap-x-2 px-[var(--app-page-gutter)] pb-2 pt-3"
  >
    <button
      type="button"
      aria-label="新建日程"
      title="新建日程"
      onClick={onCreate}
      className={PAGE_ICON_ACTION_CLASS}
    >
      <Plus size={16} strokeWidth={1.6} />
    </button>

    {/*
      Two ways to put something on a calendar, next to each other: writing one
      yourself, and subscribing to somebody else's. They are the only two ways,
      which is why they share the left edge and the period stays in the middle.
    */}
    <button
      type="button"
      aria-label="订阅日历"
      title="订阅日历"
      onClick={onSubscribe}
      className={PAGE_ICON_ACTION_CLASS}
    >
      <Rss size={16} strokeWidth={1.6} />
    </button>

    {/*
      A minimum width, not `min-w-0`: the period is the thing the toolbar is
      *about*, and a title that may be squeezed to nothing is how this read as
      vertical text at 320px. It still truncates rather than pushing things out.
    */}
    <h2 className="min-w-[6.5rem] flex-1 truncate text-center text-h2-d font-semibold tracking-[-0.025em] text-text-primary">
      {title}
    </h2>

    <div className={`${QUIET_SURFACE_CLASS} flex items-center gap-0.5 p-0.5`}>
      <button
        type="button"
        aria-label="上一个"
        onClick={() => onStep(-1)}
        className="grid size-7 place-items-center rounded-control text-text-secondary transition-colors hover:bg-panel-strong hover:text-text-primary"
      >
        <ChevronLeft size={16} strokeWidth={1.6} />
      </button>
      <button
        type="button"
        onClick={onToday}
        className="h-7 rounded-control px-2.5 text-caption text-text-secondary transition-colors hover:bg-panel-strong hover:text-text-primary"
      >
        今天
      </button>
      <button
        type="button"
        aria-label="下一个"
        onClick={() => onStep(1)}
        className="grid size-7 place-items-center rounded-control text-text-secondary transition-colors hover:bg-panel-strong hover:text-text-primary"
      >
        <ChevronRight size={16} strokeWidth={1.6} />
      </button>
    </div>

    <div
      role="group"
      aria-label="视图"
      className={`${QUIET_SURFACE_CLASS} flex items-center gap-0.5 p-0.5`}
    >
      {CALENDAR_SCALES.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={scale === option.value}
          onClick={() => onScale(option.value)}
          className={`h-7 rounded-control px-2.5 text-caption transition-colors ${
            scale === option.value
              ? 'bg-panel-strong font-medium text-text-primary'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  </div>
);

export default CalendarToolbar;
