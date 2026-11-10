import { useState } from 'react';
import { ACTIVE_FILL_CLASS } from '@/shared/components/ui/interaction';
import { dayLabel, type CalendarDay, type CalendarItem } from '../model/calendar';
import CalendarItemLink from './CalendarItemLink';
import {
  CALENDAR_COLORS,
  CALENDAR_TODAY_DOT,
  itemTimeLabel,
} from './calendar-tones';

/** How many bars a cell shows before it counts the rest, as Apple does. */
const BARS_PER_DAY = 3;

/** The weekdays across the top, Monday first. */
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'] as const;

interface CalendarMonthGridProps {
  /** Six weeks of days, Monday first. */
  readonly days: readonly CalendarDay[];
  /** The month the grid is about; days outside it are drawn quietly. */
  readonly month: string;
  /** The day whose list is showing below. */
  readonly selected: string;
  /** Selects a day (a single click, as Apple does). */
  readonly onSelect: (day: string) => void;
  /** Opens a day (a double click, as Apple does). */
  readonly onOpen: (day: string) => void;
  /**
   * Moves an appointment to another day.
   *
   * Only an item with a stamp can be moved at all (`ADR-0033`): a plan belongs
   * to a task's planning line, a clock interval is a record of what happened, and
   * an imported event is not in the file. Those are drawn as text and answer no
   * drag, which is what makes the ones that do move feel like the one kind of
   * thing a calendar owns.
   */
  readonly onMove?: (item: CalendarItem, day: string) => void;
}

/**
 * The month, the way Apple Calendar draws one.
 *
 * Six weeks starting on Monday, the date in the corner of each cell, today as a
 * filled red roundel, the neighbouring months' days dimmed, and the day's events
 * as coloured bars with the source's colour. Clicking a day selects it and its
 * own list appears below the grid — which is how the month answers "what is on
 * the 17th" without leaving the month.
 *
 * @param props - Component props.
 * @returns The rendered grid.
 */
const CalendarMonthGrid = ({
  days,
  month,
  selected,
  onSelect,
  onOpen,
  onMove,
}: CalendarMonthGridProps) => {
  /** The appointment being dragged, held here because a drag is a gesture. */
  const [dragging, setDragging] = useState<CalendarItem | null>(null);
  /** The day under the pointer, so a drop has somewhere to land. */
  const [over, setOver] = useState<string | null>(null);

  const drop = (day: string): void => {
    const item = dragging;
    setDragging(null);
    setOver(null);
    // Dropping something where it already is writes nothing.
    if (item !== null && item.day !== day) {
      onMove?.(item, day);
    }
  };

  return (
    <div
      data-calendar-surface="month"
      className="overflow-hidden border-t border-border-toolbar"
    >
    <div className="grid grid-cols-7 border-b border-border-subtle">
      {WEEKDAYS.map((weekday) => (
        <p key={weekday} className="px-2 py-1.5 text-center text-label text-text-secondary">
          {weekday}
        </p>
      ))}
    </div>
    <div className="grid grid-cols-7">
      {days.map((day) => (
        <MonthCell
          key={day.day}
          day={day}
          month={month}
          isSelected={day.day === selected}
          isDropTarget={over === day.day && dragging !== null && dragging.day !== day.day}
          onSelect={onSelect}
          onOpen={onOpen}
          onDragStart={(item) => setDragging(item)}
          onDragEnd={() => {
            setDragging(null);
            setOver(null);
          }}
          onDragOver={() => setOver(day.day)}
          onDrop={() => drop(day.day)}
        />
      ))}
      </div>
    </div>
  );
};

/** One day of the month. */
const MonthCell = ({
  day,
  month,
  isSelected,
  isDropTarget,
  onSelect,
  onOpen,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
}: {
  readonly day: CalendarDay;
  readonly month: string;
  readonly isSelected: boolean;
  /** Whether an appointment is hovering this cell, so it can say so. */
  readonly isDropTarget: boolean;
  readonly onSelect: (day: string) => void;
  readonly onOpen: (day: string) => void;
  readonly onDragStart: (item: CalendarItem) => void;
  readonly onDragEnd: () => void;
  readonly onDragOver: () => void;
  readonly onDrop: () => void;
}) => {
  const inMonth = day.day.startsWith(month);
  const shown = day.items.slice(0, BARS_PER_DAY);
  const hidden = day.items.length - shown.length;

  return (
    <div
      role="gridcell"
      tabIndex={0}
      aria-selected={isSelected}
      aria-label={day.day}
      data-day={day.day}
      onClick={() => onSelect(day.day)}
      onDoubleClick={() => onOpen(day.day)}
      onDragOver={(event) => {
        // Refusing the default is what makes a cell a drop target at all.
        event.preventDefault();
        onDragOver();
      }}
      onDrop={(event) => {
        event.preventDefault();
        onDrop();
      }}
      onKeyDown={(event) => {
        // A keyboard has no double click, so Enter is "open this day" and Space
        // is "show me its list" — the two things a pointer does here.
        if (event.key === 'Enter') {
          event.preventDefault();
          onOpen(day.day);
        }
        if (event.key === ' ') {
          event.preventDefault();
          onSelect(day.day);
        }
      }}
      className={`flex min-h-[6.5rem] cursor-default flex-col gap-0.5 border-b border-l border-border-subtle p-1 transition-colors [&:nth-child(7n + 1)]:border-l-0 ${
        isDropTarget ? 'bg-brand-primary/10 ring-1 ring-inset ring-brand-primary' : ''
      } ${isSelected ? ACTIVE_FILL_CLASS : 'hover:bg-bg-ui-hover'} ${inMonth ? '' : 'opacity-40'}`}
    >
      <span
        className={`mb-0.5 inline-flex h-5 w-5 items-center justify-center self-start rounded-full text-label tabular-nums ${
          day.isToday ? CALENDAR_TODAY_DOT : 'text-text-secondary'
        }`}
      >
        {day.date}
      </span>

      {/*
        Apple's month shows event *titles* rather than dots, because a title is
        what tells two appointments apart at a glance.
      */}
      {shown.map((item) => (
        <span
          key={item.id}
          /*
           * One draggable bar per appointment, wrapped rather than applied to the
           * link: the link follows a click, and a drag that ended as a click
           * would open the entry somebody was trying to move.
           */
          draggable={item.stamp !== null}
          onDragStart={(event) => {
            event.dataTransfer.setData('text/plain', item.title);
            event.dataTransfer.effectAllowed = 'move';
            onDragStart(item);
          }}
          onDragEnd={onDragEnd}
          className={item.stamp === null ? '' : 'cursor-grab active:cursor-grabbing'}
        >
          <CalendarItemLink
            item={item}
            title={`${itemTimeLabel(item)} ${item.title}`}
            onFollow={(event) => event.stopPropagation()}
            className={`block truncate rounded-[3px] px-1 text-label tabular-nums ${CALENDAR_COLORS[item.tone].bar}`}
          >
            {item.title}
          </CalendarItemLink>
        </span>
      ))}
      {hidden > 0 && <p className="px-1 text-label text-text-disabled">还有 {hidden} 项</p>}
    </div>
  );
};

/** The list under the grid, for the day that is selected. */
export const CalendarSelectedDay = ({
  day,
  keptUids,
  onKeep,
}: {
  readonly day: CalendarDay;
  /** Calendar identities this workspace already holds (`ADR-0148`). */
  readonly keptUids: ReadonlySet<string>;
  /** Keeps a subscribed event as a record of the user's own. */
  readonly onKeep: (item: CalendarItem) => void;
}) => (
  <section
    aria-label={`${day.day} 的日程`}
    data-calendar-surface="selected-day"
    className="mt-4"
  >
    <h2 className="mb-2 px-1 text-h3-d font-semibold tracking-tight text-text-primary">
      {dayLabel(day.day)}
      <span className="ml-2 text-small font-normal tabular-nums text-text-secondary">
        {day.items.length === 0 ? '没有安排' : `${day.items.length} 项`}
      </span>
    </h2>
    <ul className="border-y border-border-toolbar">
      {day.items.map((item) => (
        <li
          key={item.id}
          className="flex items-center gap-3 border-b border-border-subtle px-1 py-2.5 last:border-b-0"
        >
          <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${CALENDAR_COLORS[item.tone].dot}`} />
          <span className="w-24 shrink-0 text-label tabular-nums text-text-secondary">
            {itemTimeLabel(item)}
          </span>
          <CalendarItemLink
            item={item}
            className="min-w-0 flex-1 truncate rounded-control font-content text-body text-text-primary transition-colors hover:bg-bg-ui-hover"
          >
            {item.title}
          </CalendarItemLink>
          {/*
            The one act a subscription's event can answer (`ADR-0037` §2: those
            events are not in any file, so they are never dragged or edited). An
            event already kept says so instead of offering to keep it twice.
          */}
          {item.imported !== undefined &&
            (keptUids.has(item.imported.uid) ? (
              <span className="shrink-0 text-label text-text-disabled">已经在你的日历里</span>
            ) : (
              <button
                type="button"
                onClick={() => onKeep(item)}
                className="shrink-0 rounded-full border border-border-default px-2.5 py-0.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
              >
                收到我的日历
              </button>
            ))}
        </li>
      ))}
    </ul>
  </section>
);

export default CalendarMonthGrid;
