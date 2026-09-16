import { ChevronLeft, ChevronRight, Plus, Rss } from 'lucide-react';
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
   * The toolbar wraps (`ADR-0142`). A calendar puts six controls and the period
   * on one line, and a 320px window has room for none of that: the period was
   * squeezed to nothing and the size switcher ran off the window where nothing
   * could reach it. So below `lg` the period takes its own line and the controls
   * flow under it — the shape a phone's calendar has — while a window with room
   * keeps the one line this was designed as.
   */
  <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border-subtle px-4 py-2.5">
    <button
      type="button"
      aria-label="新建日程"
      title="新建日程"
      onClick={onCreate}
      className="rounded-full p-1.5 text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
    >
      <Plus size={18} strokeWidth={1.75} />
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
      className="rounded-full p-1.5 text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
    >
      <Rss size={18} strokeWidth={1.75} />
    </button>

    {/*
      A minimum width, not `min-w-0`: the period is the thing the toolbar is
      *about*, and a title that may be squeezed to nothing is how this read as
      vertical text at 320px. It still truncates rather than pushing things out.
    */}
    <h1 className="min-w-[6.5rem] flex-1 truncate text-center text-h3-d font-semibold tracking-tight text-text-primary">
      {title}
    </h1>

    <div className="flex items-center gap-1">
      <button
        type="button"
        aria-label="上一个"
        onClick={() => onStep(-1)}
        className="rounded-full p-1.5 text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
      >
        <ChevronLeft size={18} strokeWidth={1.75} />
      </button>
      <button
        type="button"
        onClick={onToday}
        className="rounded-full border border-border-default px-3 py-1 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
      >
        今天
      </button>
      <button
        type="button"
        aria-label="下一个"
        onClick={() => onStep(1)}
        className="rounded-full p-1.5 text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
      >
        <ChevronRight size={18} strokeWidth={1.75} />
      </button>
    </div>

    <div
      role="group"
      aria-label="视图"
      className="flex items-center gap-0.5 rounded-full bg-bg-ui p-0.5"
    >
      {CALENDAR_SCALES.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={scale === option.value}
          onClick={() => onScale(option.value)}
          className={`rounded-full px-3 py-1 text-small transition-colors ${
            scale === option.value
              ? 'bg-brand-primary font-medium text-white'
              : 'text-text-secondary hover:text-text-primary'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  </header>
);

export default CalendarToolbar;
