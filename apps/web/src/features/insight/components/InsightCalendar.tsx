import { useMemo, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { useSearchParams } from 'react-router-dom';
import { formatStamp, rewriteStamp } from '@orgdown/orgdown-core';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { toLocalDay } from '@/shared/lib/date/format-captured-at';
import Modal from '@/shared/components/Modal';
import CalendarToolbar from '@/features/calendar/components/CalendarToolbar';
import CalendarSourceList from '@/features/calendar/components/CalendarSourceList';
import CalendarTimeGrid from '@/features/calendar/components/CalendarTimeGrid';
import CalendarMonthGrid, {
  CalendarSelectedDay,
} from '@/features/calendar/components/CalendarMonthGrid';
import CalendarYearGrid from '@/features/calendar/components/CalendarYearGrid';
import {
  CALENDAR_SOURCES,
  addDays,
  addMonths,
  buildDays,
  buildYear,
  dayLabel,
  eventItems,
  monthGridRange,
  monthLabel,
  plannedItems,
  recordedItems,
  startOfMonth,
  startOfWeek,
  visibleItems,
  weekLabel,
  yearOf,
  type CalendarScale,
  type CalendarDay,
  type CalendarItem,
  type CalendarRange,
  type CalendarSource,
} from '@/features/calendar/model/calendar';

/** How tall the day and week grids stand on the scrolling page. */
const TIME_GRID_HEIGHT = '32rem';

/**
 * The calendar (`F-OI-006`, `ADR-0028`), shaped like Apple's.
 *
 * Four sizes — day, week, month, year — over one set of files: the plans and
 * promises a task carries, the appointments written into the text, and the
 * intervals that were actually recorded. Nothing here is a second store, so
 * every gesture ends in an edit to a line somebody wrote: clicking a slot adds
 * an entry for that day, and dragging an event rewrites its timestamp in place.
 *
 * The address carries the size and the day it is anchored on, so a month is a
 * place that can be linked to and walked back to.
 *
 * It stands at the end of 光阴 (`ADR-0288`), on a page that scrolls: the grids
 * that used to fill the card now take the height they need, and the month and
 * year read in the page's own scroll rather than in a second one.
 *
 * @returns The calendar section.
 */
const InsightCalendar = () => {
  const { settings, updateSettings } = useWorkspace();
  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
  const revision = useWorkspaceRevision();
  const [searchParams, setSearchParams] = useSearchParams();

  const today = toLocalDay(new Date());
  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const rawScale = searchParams.get('scale');
  const scale: CalendarScale =
    rawScale === 'day' || rawScale === 'week' || rawScale === 'year' ? rawScale : 'month';
  const anchor = searchParams.get('anchor') ?? today;
  const selectedDay = searchParams.get('day') ?? anchor;

  const sources: readonly CalendarSource[] = useMemo(
    () => (settings.calendarSources ?? CALENDAR_SOURCES) as readonly CalendarSource[],
    [settings.calendarSources],
  );

  /** What the current size reads. */
  const range: CalendarRange = useMemo(() => {
    if (scale === 'day') {
      return { from: anchor, to: addDays(anchor, 1) };
    }
    if (scale === 'week') {
      const from = startOfWeek(anchor);
      return { from, to: addDays(from, 7) };
    }
    if (scale === 'year') {
      return { from: `${yearOf(anchor)}-01-01`, to: `${yearOf(anchor) + 1}-01-01` };
    }
    return monthGridRange(anchor);
  }, [scale, anchor]);

  const { data: tasks, refresh: refreshTasks } = useRequest(
    async () => repository.tasks(),
    { refreshDeps: [repository, revision] },
  );
  const { data: records, refresh: refreshRecords } = useRequest(
    async () => repository.clockRecords(range),
    { refreshDeps: [repository, revision, range.from, range.to] },
  );
  const { data: stamps, refresh: refreshStamps } = useRequest(
    async () => repository.calendarStamps(range),
    { refreshDeps: [repository, revision, range.from, range.to] },
  );
  /*
   * Where the time in this window went (`ADR-0184`): the same range the grid is
   * drawing, because "this month" is what the reader is looking at.
   */
  const { data: timeByTag } = useRequest(
    async () => repository.clockByTag(range),
    { refreshDeps: [repository, revision, range.from, range.to] },
  );

  /** Everything the current range holds, before the source list filters it. */
  const allItems: readonly CalendarItem[] = useMemo(
    () => [
      ...plannedItems([...(tasks?.open ?? []), ...(tasks?.done ?? [])], range),
      ...eventItems(stamps ?? [], range),
      ...recordedItems(records ?? [], range),
    ],
    [tasks, stamps, records, range],
  );

  const items = useMemo(() => visibleItems(allItems, sources), [allItems, sources]);
  const days = useMemo(() => buildDays(range, { items, today }), [range, items, today]);

  /** The day whose list shows under the month grid. */
  const selected: CalendarDay | undefined = days.find((day) => day.day === selectedDay) ?? days[0];

  /** How many items each day of the year holds, for the year view's shading. */
  const yearCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of allItems) {
      counts.set(item.day, (counts.get(item.day) ?? 0) + 1);
    }
    return counts;
  }, [allItems]);

  const title =
    scale === 'year'
      ? `${yearOf(anchor)}年`
      : scale === 'month'
        ? monthLabel(anchor)
        : scale === 'week'
          ? weekLabel(range)
          : dayLabel(anchor);

  /** Moves by one of whatever is on screen, the way the arrows do. */
  const step = useMemoizedFn((direction: -1 | 1) => {
    const next =
      scale === 'year'
        ? addMonths(anchor, direction * 12)
        : scale === 'month'
          ? addMonths(anchor, direction)
          : addDays(anchor, direction * (scale === 'week' ? 7 : 1));
    const params = new URLSearchParams(searchParams);
    params.set('anchor', next);
    params.set('day', next);
    setSearchParams(params, { replace: true });
  });

  const goToday = useMemoizedFn(() => {
    const params = new URLSearchParams(searchParams);
    params.set('anchor', scale === 'month' ? startOfMonth(today) : today);
    params.set('day', today);
    setSearchParams(params, { replace: true });
  });

  const chooseScale = useMemoizedFn((next: CalendarScale) => {
    const params = new URLSearchParams(searchParams);
    params.set('scale', next);
    params.set('anchor', next === 'month' ? startOfMonth(anchor) : anchor);
    setSearchParams(params, { replace: true });
  });

  const selectDay = useMemoizedFn((day: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('day', day);
    setSearchParams(params, { replace: true });
  });

  const openDay = useMemoizedFn((day: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('scale', 'day');
    params.set('anchor', day);
    params.set('day', day);
    setSearchParams(params, { replace: true });
  });

  const openMonth = useMemoizedFn((month: string) => {
    const params = new URLSearchParams(searchParams);
    params.set('scale', 'month');
    params.set('anchor', `${month}-01`);
    params.set('day', `${month}-01`);
    setSearchParams(params, { replace: true });
  });

  /** Shows or hides one of the four sources, and remembers the choice. */
  const toggleSource = useMemoizedFn((source: CalendarSource) => {
    const next = sources.includes(source)
      ? sources.filter((candidate) => candidate !== source)
      : CALENDAR_SOURCES.filter(
          (candidate) => candidate === source || sources.includes(candidate),
        );
    void updateSettings({ calendarSources: next });
  });

  /** What a click on an empty slot is about to create. */
  const [draft, setDraft] = useState<{
    readonly day: string;
    readonly startMinutes: number;
  } | null>(null);
  const [draftTitle, setDraftTitle] = useState('新日程');

  const reload = useMemoizedFn(() => {
    refreshTasks();
    refreshRecords();
    refreshStamps();
  });

  /**
   * Writes a new appointment into the day's own journal.
   *
   * An event is text, so creating one is writing an entry: the title becomes the
   * entry's headline and the stamp underneath it is the moment.
   */
  const createEvent = useMemoizedFn(async () => {
    const open = draft;
    if (open === null) {
      return;
    }
    const end = Math.min(24 * 60, open.startMinutes + 60);
    const title = draftTitle.trim() === '' ? '新日程' : draftTitle.trim();
    const at = new Date(`${open.day}T00:00:00`);
    at.setMinutes(open.startMinutes);

    await repository.capture(
      `${title}\n${formatStamp(open.day, open.startMinutes, end)}`,
      {},
      { day: open.day, at: at.toISOString() },
    );
    setDraft(null);
    setDraftTitle('新日程');
    reload();
  });

  /**
   * Moves an appointment by rewriting its timestamp, wherever it was written.
   *
   * A drag ends in one line of one file changing: the same edit the user could
   * have made by hand, on the same undo history as every other write.
   */
  const moveItem = useMemoizedFn(
    async (
      item: CalendarItem,
      next: {
        readonly day: string;
        readonly startMinutes: number | null;
        readonly endMinutes: number | null;
      },
    ) => {
      const stamp = item.stamp;
      if (stamp === null) {
        return;
      }

      if (stamp.kind === 'note') {
        const note = await noteRepository.read(stamp.id);
        if (note === null) {
          return;
        }
        const written = rewriteStamp(
          note.body,
          { lineIndex: stamp.lineIndex, column: stamp.column },
          next,
        );
        if (written !== note.body) {
          await noteRepository.save(stamp.id, written);
        }
        reload();
        return;
      }

      const refs = await repository.readEntries(await repository.listBuckets());
      const ref = refs.find((candidate) => candidate.entry.id === stamp.id);
      if (ref === undefined) {
        return;
      }
      const written = rewriteStamp(
        ref.entry.content,
        { lineIndex: stamp.lineIndex, column: stamp.column },
        next,
      );
      if (written !== ref.entry.content) {
        await repository.update(ref, written);
      }
      reload();
    },
  );

  const year = yearOf(anchor);

  return (
    <section aria-label="日历" data-content-surface="calendar">
      <CalendarToolbar
        title={title}
        scale={scale}
        onCreate={() => {
          setDraft({ day: selectedDay, startMinutes: 9 * 60 });
          setDraftTitle('新日程');
        }}
        onStep={step}
        onToday={goToday}
        onScale={chooseScale}
      />

      <div className="mt-3 flex gap-4">
        {/*
          Apple's calendar list: the four things a day holds, each with a colour
          and a checkbox. It is the calendar's own pane, not a second rail.
        */}
        <div className="hidden shrink-0 lg:block">
          <CalendarSourceList
            sources={sources}
            onToggle={toggleSource}
            timeByTag={timeByTag ?? []}
            period={title}
          />
        </div>

        <div className="min-w-0 flex-1">
          {(scale === 'day' || scale === 'week') && (
            <div className="flex flex-col overflow-hidden rounded-control border border-border-toolbar" style={{ height: TIME_GRID_HEIGHT }}>
              <CalendarTimeGrid
                days={days}
                nowMinutes={nowMinutes}
                onCreate={(day, startMinutes) => {
                  setDraft({ day, startMinutes });
                  setDraftTitle('新日程');
                }}
                onMoveItem={(item, next) => {
                  void moveItem(item, next);
                }}
              />
            </div>
          )}

          {scale === 'month' && (
            <>
              <CalendarMonthGrid
                days={days}
                month={anchor.slice(0, 7)}
                selected={selected?.day ?? selectedDay}
                onSelect={selectDay}
                onOpen={openDay}
                onMove={(item, day) => {
                  /*
                   * The times travel with the day, or stay absent: a drag in the
                   * month moves *when* something happens, and never invents one.
                   */
                  void moveItem(item, {
                    day,
                    startMinutes: item.startMinutes,
                    endMinutes: item.endMinutes,
                  });
                }}
              />
              {selected !== undefined && (
                <CalendarSelectedDay day={selected} />
              )}
            </>
          )}

          {scale === 'year' && (
            <CalendarYearGrid
              months={buildYear(year, { today, counts: yearCounts })}
              onOpenMonth={openMonth}
            />
          )}
        </div>
      </div>

      <Modal open={draft !== null} title="新建日程" onClose={() => setDraft(null)}>
        {draft !== null && (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void createEvent();
            }}
            className="flex flex-col gap-3"
          >
            <p className="text-small text-text-secondary">
              {dayLabel(draft.day)} ·{' '}
              {`${String(Math.floor(draft.startMinutes / 60)).padStart(2, '0')}:${String(
                draft.startMinutes % 60,
              ).padStart(2, '0')}`}{' '}
              – 一小时
            </p>
            <input
              aria-label="日程标题"
              value={draftTitle}
              onChange={(event) => setDraftTitle(event.target.value)}
              className="w-full rounded-control border border-border-default bg-transparent px-3 py-2 text-body text-text-primary outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="inline-flex h-8 items-center rounded-control px-3 text-ui text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
              >
                取消
              </button>
              <button
                type="submit"
                className="inline-flex h-8 items-center justify-center rounded-control bg-brand-primary px-4 text-ui font-medium text-on-accent transition-opacity hover:opacity-90"
              >
                添加
              </button>
            </div>
          </form>
        )}
      </Modal>

    </section>
  );
};

export default InsightCalendar;
