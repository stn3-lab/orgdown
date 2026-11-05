import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_EVENT_MINUTES,
  SNAP_MINUTES,
  boxOf,
  dayLabel,
  hourLabel,
  isAllDay,
  layoutOverlaps,
  snapMinutes,
  type CalendarDay,
  type CalendarItem,
} from '../model/calendar';
import {
  CALENDAR_COLORS,
  CALENDAR_NOW_CLASS,
  CALENDAR_TODAY_CLASS,
  itemTimeLabel,
} from './calendar-tones';
import CalendarItemLink from './CalendarItemLink';

/** How tall one hour is, which is the grid's whole scale. */
const HOUR_HEIGHT = 48;

/** Width of the column of hour labels. */
const GUTTER = 56;

/** A drag in progress: which item, and what it is being dragged to. */
interface DragState {
  readonly item: CalendarItem;
  readonly mode: 'move' | 'resize';
  /** Where the pointer was when the drag began. */
  readonly originY: number;
  /** The item's start when the drag began, in minutes. */
  readonly startMinutes: number;
  /** Its end when the drag began, or a default when it had none. */
  readonly endMinutes: number;
  /** What the drag currently proposes. */
  readonly day: string;
  readonly start: number;
  readonly end: number;
}

interface CalendarTimeGridProps {
  /** The days to draw, left to right. */
  readonly days: readonly CalendarDay[];
  /** The current time in minutes, for the now line. */
  readonly nowMinutes: number;
  /** Called when an empty slot is clicked. */
  readonly onCreate: (day: string, startMinutes: number) => void;
  /** Called when a drag finishes somewhere else. */
  readonly onMoveItem: (
    item: CalendarItem,
    next: { readonly day: string; readonly startMinutes: number; readonly endMinutes: number },
  ) => void;
}

/** The weekday, short, as a column heading. */
const weekdayShort = (day: string): string =>
  ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(`${day}T00:00:00`).getDay()] ??
  '';

/**
 * The day and week grid (`F-OI-006`), drawn the way Apple Calendar draws one.
 *
 * A column of hours down the left, one column per day, an all-day row under the
 * headings, filled blocks where events are, and a red line where "now" is.
 * Overlapping events share the column's width rather than covering each other,
 * and the whole thing is a *grid* rather than a list because time is the axis a
 * meeting is actually read against.
 *
 * Three interactions, all of them Apple's: click an empty slot to start an event
 * there, drag a block to move it (up and down for the hour, sideways for the
 * day), and drag its bottom edge to change how long it lasts. A drag is not
 * committed until it is dropped, and what it commits is a rewrite of the
 * timestamp in the user's own file (`rewriteStamp`).
 *
 * @param props - Component props.
 * @returns The rendered grid.
 */
const CalendarTimeGrid = ({
  days,
  nowMinutes,
  onCreate,
  onMoveItem,
}: CalendarTimeGridProps) => {
  const bodyRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  /*
   * The grid opens on the working day, not on midnight: the first thing a
   * calendar should show is where the user's day is, and scrolling past seven
   * empty hours is a tax paid on every visit.
   */
  useEffect(() => {
    const body = bodyRef.current;
    if (body !== null) {
      body.scrollTop = 7 * HOUR_HEIGHT;
    }
  }, []);

  /** The day column a horizontal position falls in. */
  const dayAt = (clientX: number): string | null => {
    const body = bodyRef.current;
    if (body === null) {
      return null;
    }
    const rect = body.getBoundingClientRect();
    const width = rect.width / days.length;
    const index = Math.min(days.length - 1, Math.max(0, Math.floor((clientX - rect.left) / width)));
    return days[index]?.day ?? null;
  };

  /** Minutes after midnight for a vertical position, snapped to the grid. */
  const minutesAt = (clientY: number): number => {
    const body = bodyRef.current;
    if (body === null) {
      return 0;
    }
    const rect = body.getBoundingClientRect();
    const offset = clientY - rect.top + body.scrollTop;
    return snapMinutes((offset / HOUR_HEIGHT) * 60);
  };

  /** Starts a drag, from the block itself or from its bottom edge. */
  const startDrag =
    (item: CalendarItem, mode: 'move' | 'resize') => (event: React.PointerEvent) => {
      /*
       * Only what has a stamp can be moved: a plan belongs to a task's planning
       * line, a clock interval is a record of what happened, and an imported
       * event is not in the file at all (`ADR-0028`, `ADR-0037`) — so none of
       * them may answer a drag, however much they look like a block.
       */
      if (item.stamp === null || item.startMinutes === null) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      (event.target as HTMLElement).setPointerCapture(event.pointerId);
      setDrag({
        item,
        mode,
        originY: event.clientY,
        startMinutes: item.startMinutes,
        endMinutes: item.endMinutes ?? item.startMinutes + DEFAULT_EVENT_MINUTES,
        day: item.day,
        start: item.startMinutes,
        end: item.endMinutes ?? item.startMinutes + DEFAULT_EVENT_MINUTES,
      });
    };

  /** Moves the drag's proposal, without writing anything. */
  const moveDrag = (event: React.PointerEvent): void => {
    if (drag === null) {
      return;
    }
    const delta = Math.round((event.clientY - drag.originY) / (HOUR_HEIGHT / 60) / SNAP_MINUTES) *
      SNAP_MINUTES;
    const day = dayAt(event.clientX) ?? drag.day;

    if (drag.mode === 'resize') {
      const end = snapMinutes(Math.max(drag.startMinutes + SNAP_MINUTES, drag.endMinutes + delta));
      setDrag({ ...drag, day, end });
      return;
    }

    const length = drag.endMinutes - drag.startMinutes;
    const start = snapMinutes(
      Math.min(24 * 60 - length, Math.max(0, drag.startMinutes + delta)),
    );
    setDrag({ ...drag, day, start, end: start + length });
  };

  /** Commits the drag where it was dropped. */
  const endDrag = (): void => {
    if (drag === null) {
      return;
    }
    const moved =
      drag.day !== drag.item.day ||
      drag.start !== drag.item.startMinutes ||
      drag.end !== (drag.item.endMinutes ?? drag.startMinutes + DEFAULT_EVENT_MINUTES);
    setDrag(null);
    if (moved) {
      onMoveItem(drag.item, { day: drag.day, startMinutes: drag.start, endMinutes: drag.end });
    }
  };

  return (
    <div
      data-calendar-surface="time-grid"
      className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-border-toolbar"
    >
      {/* Headings: the weekday over the day number, as a calendar prints them. */}
      <div className="flex border-b border-border-subtle" style={{ paddingLeft: GUTTER }}>
        {days.map((day) => (
          <div key={day.day} className="min-w-0 flex-1 border-l border-border-subtle px-1 py-1.5 text-center">
            <p className={`text-label ${day.isToday ? CALENDAR_TODAY_CLASS : 'text-text-secondary'}`}>
              {weekdayShort(day.day)}
            </p>
            <p
              className={`mx-auto mt-0.5 flex h-6 w-6 items-center justify-center rounded-full text-small tabular-nums ${
                day.isToday ? 'bg-functional-error font-semibold text-on-accent' : 'text-text-primary'
              }`}
            >
              {day.date}
            </p>
          </div>
        ))}
      </div>

      {/*
        The all-day row: what says *which day* rather than *which hour*. Plans and
        promises live here, which is exactly where Apple puts an all-day event.
      */}
      <div className="flex border-b border-border-subtle" style={{ paddingLeft: GUTTER }}>
        {days.map((day) => {
          const allDay = day.items.filter(isAllDay);
          return (
            <div
              key={day.day}
              aria-label={`${day.day} 全天`}
              className="min-h-[1.75rem] min-w-0 flex-1 border-l border-border-subtle px-0.5 py-0.5"
            >
              {allDay.map((item) => (
                <CalendarItemLink
                  key={item.id}
                  item={item}
                  title={`${itemTimeLabel(item)} ${item.title}`}
                  className={`mb-0.5 block truncate rounded-[3px] px-1 py-0.5 text-label ${CALENDAR_COLORS[item.tone].bar}`}
                >
                  {item.title}
                </CalendarItemLink>
              ))}
            </div>
          );
        })}
      </div>

      {/* The hours themselves. */}
      <div ref={bodyRef} className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="relative flex" style={{ height: 24 * HOUR_HEIGHT }}>
          <div className="shrink-0" style={{ width: GUTTER }}>
            {Array.from({ length: 24 }, (_, hour) => (
              <div
                key={hour}
                className="pr-2 text-right"
                style={{ height: HOUR_HEIGHT }}
              >
                {/*
                  The label straddles the line it names, the way a printed
                  calendar's hour numbers do: half above the rule, half below.
                */}
                {hour === 0 ? null : (
                  <span className="-translate-y-1/2 text-label tabular-nums text-text-disabled">
                    {hourLabel(hour)}
                  </span>
                )}
              </div>
            ))}
          </div>

          {days.map((day) => {
            const laid = layoutOverlaps(day.items);
            return (
              <div
                key={day.day}
                role="gridcell"
                tabIndex={0}
                aria-label={dayLabel(day.day)}
                className="relative min-w-0 flex-1 border-l border-border-subtle outline-none focus-visible:ring-1 focus-visible:ring-brand-primary"
                onKeyDown={(event) => {
                  // The keyboard's way to start an event on a day: Enter puts a
                  // one-hour block at nine, and the dialog is where it is named.
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    onCreate(day.day, 9 * 60);
                  }
                }}
                onClick={(event) => {
                  /*
                   * A click on the day starts an event at that hour — Apple's
                   * most-used gesture. Clicks that landed on an event block are
                   * that block's business, and the hour rows are children of the
                   * column, so the test is "was a block involved", not "was the
                   * column itself the target".
                   */
                  if ((event.target as HTMLElement).closest('button') !== null) {
                    return;
                  }
                  onCreate(day.day, minutesAt(event.clientY));
                }}
              >
                {Array.from({ length: 24 }, (_, hour) => (
                  <div
                    key={hour}
                    className="border-b border-border-subtle/60"
                    style={{ height: HOUR_HEIGHT }}
                  />
                ))}

                {day.isToday && (
                  <div
                    aria-label="现在"
                    className="pointer-events-none absolute inset-x-0 z-10"
                    style={{ top: (nowMinutes / 60) * HOUR_HEIGHT }}
                  >
                    <div className={`h-px w-full ${CALENDAR_NOW_CLASS}`} />
                    <div
                      className={`absolute -left-1 -top-[3px] h-[7px] w-[7px] rounded-full ${CALENDAR_NOW_CLASS}`}
                    />
                  </div>
                )}

                {laid.map(({ item, column, columns }) => {
                  const dragging = drag !== null && drag.item.id === item.id;
                  const shown = dragging
                    ? { ...item, startMinutes: drag.start, endMinutes: drag.end }
                    : item;
                  const box = boxOf(shown, HOUR_HEIGHT);
                  const width = 100 / columns;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-label={`${item.title} ${itemTimeLabel(item)}`}
                      title={`${itemTimeLabel(item)} ${item.title}`}
                      onPointerDown={startDrag(item, 'move')}
                      onPointerMove={moveDrag}
                      onPointerUp={endDrag}
                      onPointerCancel={endDrag}
                      className={`absolute z-20 overflow-hidden rounded-[8px] px-1.5 pb-1 pt-0.5 text-left shadow-card ${
                        CALENDAR_COLORS[item.tone].block
                      } ${item.stamp === null ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'}`}
                      style={{
                        top: box.top,
                        height: box.height,
                        left: `${column * width}%`,
                        width: `calc(${width}% - 2px)`,
                      }}
                    >
                      <span className="block truncate text-label font-medium">{item.title}</span>
                      {/*
                        The time is written only when the block is tall enough to
                        hold it: a half-hour meeting is one line, the way Apple
                        draws one, rather than a line and a half with the second
                        one cut off.
                      */}
                      {box.height >= 44 && (
                        <span className="block truncate text-label opacity-80">
                          {itemTimeLabel(item)}
                        </span>
                      )}
                      {item.stamp !== null && (
                        <span
                          aria-label={`调整时长：${item.title}`}
                          onPointerDown={startDrag(item, 'resize')}
                          className="absolute inset-x-0 bottom-0 h-1.5 cursor-ns-resize"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default CalendarTimeGrid;
