/**
 * The calendar, built out of what the files already say (`F-OI-006`, `ADR-0028`).
 *
 * There is no calendar store. A day is a window onto four things the workspace
 * holds:
 *
 * * `SCHEDULED:` — when the user meant to start, drawn on that day;
 * * `DEADLINE:` — the promise, drawn on that day and louder;
 * * `CLOCK:` lines — what actually happened, with its hours;
 * * entries captured that day — that the day was written in at all.
 *
 * The first two come from the task list (one task can appear twice, once as a
 * plan and once as a promise, because those are two dates), the third from the
 * clock records, and the fourth is a count. Nothing here is stored, so the
 * calendar can be deleted without touching a file.
 */

import type {
  WorkspaceClockRecord,
  WorkspaceStampRecord,
  WorkspaceTask,
} from '@/entities/journal-entry/api/journal-repository';
import { documentHref } from '@/shared/lib/org/document-href';
import type { FeedEvent } from '@/shared/api/calendar-bridge';
import {
  addDays,
  dateOf,
  dayOf,
  startOfMonth,
  startOfWeek,
} from '@/shared/lib/date/day-arithmetic';
export { yearOf } from '@/shared/lib/date/year-of';

/** The four sizes a calendar is read at, in the order Apple offers them. */
export type CalendarScale = 'day' | 'week' | 'month' | 'year';

/** One size, and what it is called. */
export interface CalendarScaleOption {
  readonly value: CalendarScale;
  readonly label: string;
}

/** The sizes, in the order the toolbar shows them. */
export const CALENDAR_SCALES: readonly CalendarScaleOption[] = [
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
  { value: 'year', label: '年' },
];

/** One thing on one day. */
export interface CalendarItem {
  /** Stable key for rendering: the task or interval, and which date this is. */
  readonly id: string;
  /** What it is called. */
  readonly title: string;
  /** Local day it sits on, `YYYY-MM-DD`. */
  readonly day: string;
  /** Which half of the calendar it belongs to. */
  readonly source: 'planned' | 'recorded' | 'event' | 'imported';
  /** The word the row leads with: 计划 / 截止 / 事件 / 实际. */
  readonly label: string;
  /** Minutes after midnight it starts, when the file says. */
  readonly startMinutes: number | null;
  /** Minutes after midnight it ends, when the file says. */
  readonly endMinutes: number | null;
  /** How many minutes it covers: recorded time, or none for a plan. */
  readonly minutes: number;
  /** How loudly to draw it. */
  readonly tone: 'deadline' | 'planned' | 'event' | 'recorded' | 'imported';
  /**
   * Where to go and read the thing itself, or `''` when it is not in a file.
   *
   * Empty for an imported event: a subscription is somebody else's calendar
   * passing through, and there is nothing of the user's to open (`ADR-0037`).
   */
  readonly href: string;
  /** Whether it is still running. */
  readonly running: boolean;
  /**
   * Where the timestamp behind this item is, when it is one that can be edited.
   *
   * A timed event is a stamp in a document, so dragging it is a rewrite of that
   * stamp (`retimeStamp`) rather than a move of a database row. Plans and clock
   * records have no stamp of their own to move: a `SCHEDULED:` day belongs to a
   * task's planning line and a clock interval is a record of what happened, and
   * moving either from a calendar would be rewriting history.
   */
  readonly stamp: CalendarStampRef | null;
  /**
   * What the feed said about an imported event, and what it called it
   * (`ADR-0148`).
   *
   * Carried because a subscription's events are the only ones a file does not
   * hold, so keeping one is a *copy* rather than an edit — and a copy needs the
   * identity to keep and what the invitation said. Absent for everything that is
   * already in a file.
   */
  readonly imported?: {
    /** The feed's own identity for the event, kept by the copy. */
    readonly uid: string;
    readonly location: string | null;
    readonly description: string | null;
  };
}

/** Where an editable timestamp lives. */
export interface CalendarStampRef {
  /** Which family the document belongs to. */
  readonly kind: 'journal' | 'note';
  /** Entry identifier or note slug. */
  readonly id: string;
  /** Zero-based line of the stamp. */
  readonly lineIndex: number;
  /** Zero-based column the stamp starts at. */
  readonly column: number;
}

/** One cell of the calendar. */
export interface CalendarDay {
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Day of the month, for the cell's heading. */
  readonly date: number;
  /** Everything on it, plans first and by time within each half. */
  readonly items: readonly CalendarItem[];
  /** Minutes recorded that day. */
  readonly recordedMinutes: number;
  /** How many entries were captured that day. */
  readonly written: number;
  /** Whether it is the day the user is standing in. */
  readonly isToday: boolean;
}

/** A row of the month grid; always seven days, Monday first. */
export type CalendarWeek = readonly CalendarDay[];

/*
 * The day arithmetic this module is built on lives in `shared` because the
 * task list sets dates too; re-exported so a caller that thinks in calendar
 * days has one import to reach for.
 */
export {
  addDays,
  addMonths,
  dateOf,
  dayOf,
  startOfMonth,
  startOfWeek,
} from '@/shared/lib/date/day-arithmetic';

/** The range a screen asks for. */
export interface CalendarRange {
  readonly from: string;
  /** Exclusive, as {@link WorkspaceClockRecord} ranges are. */
  readonly to: string;
}

/**
 * The rows a month is drawn in.
 *
 * Whole weeks, so the first and last rows are filled with the neighbouring
 * months' days rather than with gaps: a grid with holes in it makes the eye
 * count, and every calendar people already know does this.
 *
 * @param month - Any day in the month.
 * @returns The range to read, `from` included and `to` exclusive.
 */
export const monthGridRange = (month: string): CalendarRange => {
  const first = startOfMonth(month);
  const from = startOfWeek(first);
  // Six weeks is enough for any month, and a fixed count keeps the grid steady
  // from one month to the next.
  return { from, to: addDays(from, 42) };
};

/** The day an item's minutes are measured from, or `null` when it names none. */
const startOf = (startedAt: Date): number => startedAt.getHours() * 60 + startedAt.getMinutes();

/** The order the three kinds of item read in on a day. */
const ORDER_OF_SOURCE: Readonly<Record<CalendarItem['source'], number>> = {
  planned: 0,
  event: 1,
  imported: 1,
  recorded: 2,
};

/**
 * The plans and promises of a set of tasks, inside a range.
 *
 * A task with both dates becomes **two** items: the day it was meant to start
 * and the day it is due are different days of the calendar, and drawing only one
 * of them would make the other invisible.
 *
 * @param tasks - Open and finished tasks.
 * @param range - Days to keep.
 * @returns The items, in day and time order.
 */
export const plannedItems = (
  tasks: readonly WorkspaceTask[],
  range: CalendarRange,
): readonly CalendarItem[] => {
  const items: CalendarItem[] = [];

  for (const task of tasks) {
    const href = documentHref(task.kind, task.id);
    const dates: readonly { readonly day: string | undefined; readonly label: string }[] = [
      { day: task.task.scheduled?.day, label: '计划' },
      { day: task.task.deadline?.day, label: '截止' },
    ];

    for (const date of dates) {
      if (date.day === undefined || date.day < range.from || date.day >= range.to) {
        continue;
      }
      items.push({
        id: `${task.kind}:${task.id}:${task.task.lineIndex}:${date.label}`,
        title: task.task.text,
        day: date.day,
        source: 'planned',
        label: date.label,
        startMinutes: null,
        endMinutes: null,
        minutes: 0,
        tone: date.label === '截止' ? 'deadline' : 'planned',
        href,
        running: false,
        stamp: null,
      });
    }
  }

  return items;
};

/**
 * The recorded intervals of a set, inside a range, filed by the day they began.
 * @param records - Clock records.
 * @param range - Days to keep.
 * @returns The items, in time order.
 */
export const recordedItems = (
  records: readonly WorkspaceClockRecord[],
  range: CalendarRange,
): readonly CalendarItem[] =>
  records
    .map((record): CalendarItem | null => {
      const day = dayOf(record.startedAt);
      if (day < range.from || day >= range.to) {
        return null;
      }
      return {
        id: `clock:${record.kind}:${record.id}:${record.startedAt.getTime()}`,
        title: record.text,
        day,
        source: 'recorded',
        label: '实际',
        startMinutes: startOf(record.startedAt),
        endMinutes: record.endedAt === null ? null : startOf(record.endedAt),
        minutes: record.minutes,
        tone: 'recorded',
        href: documentHref(record.kind, record.id),
        running: record.running,
        stamp: null,
      };
    })
    .filter((item): item is CalendarItem => item !== null);

/**
 * The appointments a set of documents holds, inside a range.
 *
 * A timestamp with an hour is what Org uses for "this happens then": a meeting,
 * a call, a class. It is neither a plan (nobody had to decide to do it) nor a
 * record (nobody measured it), so it is drawn as its own kind of thing.
 *
 * @param stamps - Timestamps read out of the documents.
 * @param range - Days to keep.
 * @returns The items, in time order.
 */
export const eventItems = (
  stamps: readonly WorkspaceStampRecord[],
  range: CalendarRange,
): readonly CalendarItem[] =>
  stamps
    .filter((stamp) => stamp.day >= range.from && stamp.day < range.to)
    .map((stamp, index): CalendarItem => ({
      id: `event:${stamp.kind}:${stamp.id}:${stamp.day}:${index}`,
      title: stamp.title,
      day: stamp.day,
      source: 'event',
      label: '事件',
      startMinutes: stamp.startMinutes,
      endMinutes: stamp.endMinutes,
      minutes:
        stamp.endMinutes === null ? 0 : Math.max(0, stamp.endMinutes - stamp.startMinutes),
      tone: 'event',
      href: documentHref(stamp.kind, stamp.id),
      running: false,
      // An event is the one item a calendar may move: it is a moment written in
      // the text, and its stamp is where that moment lives.
      stamp: {
        kind: stamp.kind,
        id: stamp.id,
        lineIndex: stamp.lineIndex,
        column: stamp.column,
      },
    }));

/**
 * The events a subscribed calendar is showing, inside a range.
 *
 * These are the one kind of item the calendar draws that is not in a file, and
 * the difference is visible on purpose: no `href`, because there is nothing of
 * the user's to open, and no `stamp`, because there is nothing to rewrite — a
 * subscription is somebody else's calendar passing through (`ADR-0037`), so an
 * imported event is never dragged, never edited and never written down. If the
 * user wants it kept, that is promotion (`F-IA-007`), not a calendar gesture.
 *
 * @param events - Events read from the feed.
 * @param range - Days to keep, `from` included and `to` excluded.
 * @returns The items, in time order.
 */
export const importedItems = (
  events: readonly FeedEvent[],
  range: CalendarRange,
): readonly CalendarItem[] =>
  events
    .filter((event) => event.day >= range.from && event.day < range.to)
    .map((event): CalendarItem => ({
      id: `imported:${event.uid}:${event.day}`,
      title: event.summary,
      day: event.day,
      source: 'imported',
      label: '订阅',
      startMinutes: event.startMinutes,
      endMinutes: event.endMinutes,
      minutes:
        event.startMinutes === null || event.endMinutes === null
          ? 0
          : Math.max(0, event.endMinutes - event.startMinutes),
      tone: 'imported',
      href: '',
      running: false,
      stamp: null,
      imported: {
        uid: event.uid,
        location: event.location,
        description: event.description,
      },
    }));

/**
 * Builds the days of a range.
 *
 * @param range - Days to build, `from` included and `to` exclusive.
 * @param sources - What to put on them.
 * @returns One entry per day, with its items already sorted.
 */
export const buildDays = (
  range: CalendarRange,
  sources: {
    readonly items: readonly CalendarItem[];
    readonly written?: ReadonlyMap<string, number>;
    readonly today?: string;
  },
): readonly CalendarDay[] => {
  const byDay = new Map<string, CalendarItem[]>();
  for (const item of sources.items) {
    const existing = byDay.get(item.day);
    if (existing === undefined) {
      byDay.set(item.day, [item]);
    } else {
      existing.push(item);
    }
  }

  const days: CalendarDay[] = [];
  for (let day = range.from; day < range.to; day = addDays(day, 1)) {
    const items = [...(byDay.get(day) ?? [])].sort(
      (left, right) =>
        // Plans, then what happens, then what happened: the order a day is
        // lived, not the order the sources were read in.
        ORDER_OF_SOURCE[left.source] - ORDER_OF_SOURCE[right.source] ||
        (left.startMinutes ?? 0) - (right.startMinutes ?? 0) ||
        left.title.localeCompare(right.title),
    );

    days.push({
      day,
      date: Number(day.slice(8, 10)),
      items,
      recordedMinutes: items
        .filter((item) => item.source === 'recorded')
        .reduce((total, item) => total + item.minutes, 0),
      written: sources.written?.get(day) ?? 0,
      isToday: sources.today === day,
    });
  }

  return days;
};

/**
 * Chops a run of days into weeks for the month grid.
 * @param days - Days in order, starting on a Monday.
 * @returns Rows of seven.
 */
export const toWeeks = (days: readonly CalendarDay[]): readonly CalendarWeek[] => {
  const weeks: CalendarDay[][] = [];
  for (let index = 0; index < days.length; index += 7) {
    weeks.push(days.slice(index, index + 7));
  }
  return weeks;
};

/**
 * The label on a month's heading.
 * @param month - Any day in the month.
 * @returns The month, in words.
 */
export const monthLabel = (month: string): string => {
  const [year, monthNumber] = month.split('-').map(Number);
  return `${year}年${monthNumber}月`;
};

/**
 * The label on a week's or day's heading.
 * @param day - Local day.
 * @returns The day, in words.
 */
export const dayLabel = (day: string): string => {
  const date = dateOf(day);
  const weekday = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][date.getDay()] ?? '';
  return `${date.getMonth() + 1}月${date.getDate()}日 ${weekday}`;
};

/**
 * The label on a week's heading: both of its ends.
 *
 * A week is named by where it starts and where it stops rather than by a number,
 * because the ISO week number is not something most people carry around.
 *
 * @param range - The week, `from` included and `to` exclusive.
 * @returns The label.
 */
export const weekLabel = (range: CalendarRange): string => {
  const last = addDays(range.from, 6);
  const short = (day: string): string => `${Number(day.slice(5, 7))}月${Number(day.slice(8, 10))}日`;
  return `${short(range.from)} – ${short(last)}`;
};

/*
 * Below: what a grid needs that a list does not — slots, overflow layout, and
 * the split between "all day" and "at this hour".
 */

/** Minutes in a day, which is how tall the time grid is. */
export const MINUTES_IN_DAY = 24 * 60;

/** Where a click or a drag snaps to, in minutes. */
export const SNAP_MINUTES = 15;

/** How long an event created from a click is, in minutes. */
export const DEFAULT_EVENT_MINUTES = 60;

/**
 * Snaps a moment to the grid.
 * @param minutes - Minutes after midnight.
 * @returns The nearest slot, clamped to the day.
 */
export const snapMinutes = (minutes: number): number =>
  Math.min(MINUTES_IN_DAY, Math.max(0, Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES));

/**
 * Whether an item belongs in the all-day row rather than on an hour.
 *
 * Plans and promises say *which day* — a date with no time is a day, not a slot
 * — and a clock record without times is still a fact about the day. Only an
 * event that names an hour goes on the grid.
 *
 * @param item - Calendar item.
 * @returns `true` when it belongs to the all-day row.
 */
export const isAllDay = (item: CalendarItem): boolean => item.startMinutes === null;

/** Which sources a calendar draws: the four colours of the source list. */
export type CalendarSource = CalendarItem['tone'];

/** Every source, in the order the source list shows them. */
export const CALENDAR_SOURCES: readonly CalendarSource[] = [
  'planned',
  'deadline',
  'event',
  'recorded',
  'imported',
];

/** What each source is called in the calendar's own list. */
export const CALENDAR_SOURCE_LABELS: Readonly<Record<CalendarSource, string>> = {
  planned: '计划',
  deadline: '截止',
  event: '日程',
  recorded: '时间记录',
  imported: '订阅',
};

/**
 * Keeps only the sources the user has switched on.
 * @param items - Items to filter.
 * @param sources - The sources to keep.
 * @returns The items whose source is on.
 */
export const visibleItems = (
  items: readonly CalendarItem[],
  sources: readonly CalendarSource[],
): readonly CalendarItem[] => items.filter((item) => sources.includes(item.tone));

/** A timed item with the column it is drawn in, when items overlap. */
export interface LaidOutItem {
  /** The item. */
  readonly item: CalendarItem;
  /** Which column of its overlap cluster it occupies, from zero. */
  readonly column: number;
  /** How many columns the cluster has. */
  readonly columns: number;
}

/** The end used for layout: an item with no end still takes a slot. */
const endOf = (item: CalendarItem): number =>
  Math.max(
    (item.startMinutes ?? 0) + SNAP_MINUTES,
    item.endMinutes ?? (item.startMinutes ?? 0) + DEFAULT_EVENT_MINUTES,
  );

/**
 * Lays out the timed items of one day, side by side when they overlap.
 *
 * A calendar that drew overlapping events on top of each other would hide one
 * of them, and the hidden one is usually the meeting the user forgot. This is
 * the layout every week view uses: gather items that touch each other into a
 * cluster, give each a column, and divide the cluster's width between them.
 *
 * @param items - The day's items, in any order.
 * @returns The timed ones, with their column and the cluster's column count.
 */
export const layoutOverlaps = (items: readonly CalendarItem[]): readonly LaidOutItem[] => {
  const timed = items
    .filter((item) => item.startMinutes !== null)
    .slice()
    .sort(
      (left, right) =>
        (left.startMinutes ?? 0) - (right.startMinutes ?? 0) ||
        left.title.localeCompare(right.title),
    );

  const laid: LaidOutItem[] = [];
  let cluster: CalendarItem[] = [];
  let clusterEnd = -1;

  /** Empties the cluster into the result, with its column count settled. */
  const flush = (): void => {
    if (cluster.length === 0) {
      return;
    }
    const columns: CalendarItem[][] = [];
    for (const item of cluster) {
      // The first column whose last item has already ended.
      const free = columns.find(
        (column) => endOf(column[column.length - 1] as CalendarItem) <= (item.startMinutes ?? 0),
      );
      if (free === undefined) {
        columns.push([item]);
      } else {
        free.push(item);
      }
    }
    columns.forEach((column, index) => {
      for (const item of column) {
        laid.push({ item, column: index, columns: columns.length });
      }
    });
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of timed) {
    if (cluster.length > 0 && (item.startMinutes ?? 0) >= clusterEnd) {
      flush();
    }
    cluster.push(item);
    clusterEnd = Math.max(clusterEnd, endOf(item));
  }
  flush();

  return laid;
};

/** One day of a mini month in the year view. */
export interface YearDay {
  /** Local day, `YYYY-MM-DD`. */
  readonly day: string;
  /** Day of the month. */
  readonly date: number;
  /** Whether it belongs to the month this box is about. */
  readonly inMonth: boolean;
  /** How many items are on it, so the box can be shaded. */
  readonly items: number;
}

/** One mini month of the year view. */
export interface YearMonth {
  /** The month, `YYYY-MM`. */
  readonly month: string;
  /** Its label, e.g. `9月`. */
  readonly label: string;
  /** Six weeks of days, Monday first. */
  readonly days: readonly YearDay[];
  /** Whether the user is standing in it. */
  readonly isCurrent: boolean;
}

/**
 * Builds the twelve boxes of the year view.
 * @param year - The year to draw.
 * @param options - Today, and how many items each day holds.
 * @returns One entry per month, January first.
 */
export const buildYear = (
  year: number,
  options: { readonly today: string; readonly counts: ReadonlyMap<string, number> },
): readonly YearMonth[] =>
  Array.from({ length: 12 }, (_, index) => {
    const month = `${year}-${String(index + 1).padStart(2, '0')}`;
    const range = monthGridRange(`${month}-01`);
    const days: YearDay[] = [];

    for (let day = range.from; day < range.to; day = addDays(day, 1)) {
      days.push({
        day,
        date: Number(day.slice(8, 10)),
        inMonth: day.startsWith(month),
        items: options.counts.get(day) ?? 0,
      });
    }

    return {
      month,
      label: `${index + 1}月`,
      days,
      isCurrent: options.today.startsWith(month),
    };
  });

/**
 * The label of an hour on the grid, the way a calendar writes it: `9:00`, not
 * `09:00` — a column of times is scanned, and the padding is noise.
 *
 * @param hour - Hour of the day, `0`–`23`.
 * @returns The label.
 */
export const hourLabel = (hour: number): string => `${hour}:00`;

/** The shortest an event block may be drawn, in pixels. */
export const MIN_BLOCK_HEIGHT = 30;

/**
 * A timed item's box inside a day column.
 * @param item - Timed item.
 * @param hourHeight - Pixels one hour occupies.
 * @returns Top offset and height in pixels.
 */
export const boxOf = (
  item: CalendarItem,
  hourHeight: number,
): { readonly top: number; readonly height: number } => {
  const perMinute = hourHeight / 60;
  const start = item.startMinutes ?? 0;
  return {
    top: start * perMinute,
    /*
     * A short meeting is still a target, and still has to say what it is: the
     * floor is one line for the title and one for the time, which is what Apple
     * does too — a quarter-hour event overlaps its neighbour slightly rather
     * than becoming a sliver nobody can read or click.
     */
    height: Math.max(MIN_BLOCK_HEIGHT, (endOf(item) - start) * perMinute),
  };
};
