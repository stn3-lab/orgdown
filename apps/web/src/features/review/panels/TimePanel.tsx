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
  importedItems,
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
import CalendarSubscriptionDialog from '@/features/calendar/components/CalendarSubscriptionDialog';
import type { SubscriptionStatus } from '@/features/calendar/components/CalendarSubscriptionDialog';
import { createCalendarBridge } from '@/shared/api/calendar-bridge';
import type { PublishedFeeds } from '@/shared/api/calendar-bridge';
import { clientEnv } from '@/shared/config/env';
import {
  bucketsInWeek,
  formatTrackedMinutes,
  weekStats,
  type ReviewWeek,
} from '@/features/review/model/week-stats';
import { StatCell, StatGrid } from '@/shared/components/ui/StatGrid';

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
 * place that can be linked to and walked back to, and the source list's choice
 * is kept with the workspace because it is a way of reading these notes.
 *
 * @returns The rendered page.
 */
const TimePanel = () => {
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
   * drawing, because "this month" is what the reader is looking at — and derived
   * on every read like everything else here.
   */
  const { data: timeByTag } = useRequest(
    async () => repository.clockByTag(range),
    { refreshDeps: [repository, revision, range.from, range.to] },
  );

  /*
   * The week the page names, counted (`ADR-0284`): the same Monday-to-Sunday
   * stretch the header writes, whatever size the calendar is drawing. The
   * journal is read through the files that can hold those days rather than the
   * whole inbox, so the calendar does not pay for the timeline to put three
   * numbers above itself.
   */
  const weekRange: ReviewWeek = useMemo(
    () => ({ start: startOfWeek(today), end: addDays(startOfWeek(today), 6) }),
    [today],
  );
  const { data: weekRecords } = useRequest(
    async () =>
      repository.readEntries(
        bucketsInWeek(
          await repository.listBuckets(),
          weekRange,
          settings.journalGranularity,
        ),
      ),
    {
      refreshDeps: [
        repository,
        revision,
        weekRange.start,
        weekRange.end,
        settings.journalGranularity,
      ],
    },
  );
  const { data: weekClocks } = useRequest(
    async () => repository.clockRecords({ from: weekRange.start, to: addDays(weekRange.end, 1) }),
    { refreshDeps: [repository, revision, weekRange.start, weekRange.end] },
  );
  const counts = useMemo(
    () =>
      weekStats(
        weekRecords ?? [],
        weekClocks ?? [],
        tasks ?? { open: [], done: [], total: 0 },
        weekRange,
      ),
    [weekRecords, weekClocks, tasks, weekRange],
  );

  /*
   * The subscribed calendar (`F-OI-006`, `ADR-0037`).
   *
   * The page cannot fetch a feed from another origin, so the local bridge does
   * it and this asks for exactly the window on screen: nothing is cached, because
   * a calendar is a view (`ADR-0028`) and a cache would be a second answer to
   * "what is on Thursday". The address is only read when the source is switched
   * on, so switching it off stops the traffic as well as the drawing.
   */
  const bridge = useMemo(() => createCalendarBridge(clientEnv.apiBaseUrl), []);
  const feedUrl = settings.calendarFeedUrl ?? null;
  const wanted = feedUrl !== null && sources.includes('imported');
  const { data: feed } = useRequest(
    async () => (feedUrl === null ? null : bridge.read(feedUrl, range)),
    {
      ready: wanted,
      refreshDeps: [bridge, feedUrl, range.from, range.to, revision],
    },
  );
  const imported = useMemo(
    () => (feed !== undefined && feed !== null && 'feed' in feed ? importedItems(feed.feed.events, range) : []),
    [feed, range],
  );

  /**
   * What to say about the subscription, if anything.
   *
   * Silence while it is working and nothing is wrong: a line that is always
   * there stops being read. A failure is the one thing worth saying out loud,
   * and it says what to do about it, because the bridge's message is written
   * where the address was known (`apps/api/src/calendar/feed.ts`).
   */
  const subscriptionStatus: SubscriptionStatus | null = (() => {
    if (feedUrl === null || !wanted) {
      return null;
    }
    if (feed === undefined || feed === null) {
      return { isError: false, text: '正在读订阅…' };
    }
    if ('error' in feed) {
      return { isError: true, text: feed.error };
    }
    const name = feed.feed.name ?? '订阅日历';
    const count = imported.length;
    return {
      isError: false,
      text: `${name} · 本时段 ${count} 项${feed.feed.truncated ? '（内容过多，已截断）' : ''}`,
    };
  })();

  /** Everything the current range holds, before the source list filters it. */
  const allItems: readonly CalendarItem[] = useMemo(
    () => [
      ...plannedItems([...(tasks?.open ?? []), ...(tasks?.done ?? [])], range),
      ...eventItems(stamps ?? [], range),
      ...recordedItems(records ?? [], range),
      ...imported,
    ],
    [tasks, stamps, records, imported, range],
  );

  const items = useMemo(() => visibleItems(allItems, sources), [allItems, sources]);
  /** Which subscribed events this workspace already holds as its own records. */
  const keptUids = useMemo(
    () =>
      new Set(
        (stamps ?? [])
          .map((stamp) => stamp.calendarUid)
          .filter((uid): uid is string => uid !== null && uid !== ''),
      ),
    [stamps],
  );
  const days = useMemo(
    () => buildDays(range, { items, today }),
    [range, items, today],
  );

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
      : CALENDAR_SOURCES.filter((candidate) => candidate === source || sources.includes(candidate));
    void updateSettings({ calendarSources: next });
  });

  /** What a click on an empty slot is about to create. */
  const [draft, setDraft] = useState<{
    readonly day: string;
    readonly startMinutes: number;
  } | null>(null);
  const [draftTitle, setDraftTitle] = useState('新日程');
  const [isSubscribing, setIsSubscribing] = useState(false);

  /*
   * What this workspace offers to a subscriber. Asked for when the dialog opens
   * rather than at startup: it is one request for the screen that shows the
   * answer, and the token it carries is the service's to hand out.
   */
  const { data: published, mutate: setPublished } = useRequest(
    async () => {
      const answer = await bridge.listFeeds();
      return 'feeds' in answer ? answer.feeds : null;
    },
    { ready: isSubscribing, refreshDeps: [bridge] },
  );

  /**
   * Turns publishing on, off, or over.
   *
   * The answer *is* the new state, so the dialog updates from what the service
   * said rather than from what was asked for — which is the difference that
   * makes a service controlled by `ORGDOWN_CALENDAR_TOKEN` visible here instead
   * of silently disagreeing with the screen.
   */
  const changePublishing = useMemoizedFn(
    async (input: { readonly enabled: boolean; readonly rotate?: boolean }) => {
      const answer = await bridge.setPublishing(input);
      if ('feeds' in answer) {
        setPublished(answer.feeds);
      }
    },
  );

  const reload = useMemoizedFn(() => {
    refreshTasks();
    refreshRecords();
    refreshStamps();
  });

  /**
   * Writes a new appointment into the day's own journal.
   *
   * An event is text, so creating one is writing an entry: the title becomes the
   * entry's headline and the stamp underneath it is the moment, which is exactly
   * what an Org user would have typed. `:CREATED:` is the event's own time, so
   * the timeline sorts it where it belongs rather than where the user was
   * standing when they typed it.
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
   * Keeps a subscribed event as a record of the user's own (`ADR-0148`).
   *
   * A subscription writes nothing (`ADR-0037` §2), and the one thing a user may
   * want from somebody else's calendar is to *have* an appointment — so this is
   * the copy that `ADR-0037` calls promotion: an entry in the day the event is
   * about, with the moment written the way Org writes one, and the **feed's own
   * identity** in the drawer. That identity is what stops a round trip from
   * duplicating: publishing this workspace hands it back verbatim, so a
   * subscriber updates the event it already has (`ADR-0037` §3).
   */
  const keepImported = useMemoizedFn(async (item: CalendarItem) => {
    const event = item.imported;
    if (event === undefined) {
      return;
    }
    const stamp = formatStamp(item.day, item.startMinutes, item.endMinutes);
    /*
     * What the invitation said, when it said anything: an appointment without
     * its place and its details is a title and a time, which is exactly what the
     * feed's own row already shows.
     */
    const details = [event.location, event.description]
      .map((line) => (line ?? '').trim())
      .filter((line) => line !== '');
    const content = [item.title, stamp, ...(details.length === 0 ? [] : ['', ...details])].join(
      '\n',
    );
    const at = new Date(`${item.day}T00:00:00`);
    if (item.startMinutes !== null) {
      at.setMinutes(item.startMinutes);
    }

    await repository.capture(content, { calendarUid: event.uid }, { day: item.day, at: at.toISOString() });
    reload();
  });

  /**
   * Saves the address of a subscribed calendar, and makes sure it is visible.
   *
   * Turning the source on as well is the point of subscribing: an address that
   * was saved but not drawn would look like a subscription that failed. Turning
   * it off again when the address goes away keeps the source list honest — a row
   * that can only ever be empty is a row that lies about what it does.
   */
  const saveSubscription = useMemoizedFn((url: string | null) => {
    if (url === null) {
      void updateSettings({
        calendarFeedUrl: null,
        calendarSources: sources.filter((candidate) => candidate !== 'imported'),
      });
      return;
    }
    const next = sources.includes('imported')
      ? sources
      : CALENDAR_SOURCES.filter(
          (candidate) => candidate === 'imported' || sources.includes(candidate),
        );
    void updateSettings({ calendarFeedUrl: url, calendarSources: next });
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
        /**
         * The times move with the day, or stay absent: a whole-day appointment
         * dragged to another day is still a whole-day appointment, and inventing
         * midnight for it would be the drag changing what the file says.
         */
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
    <div className="flex h-full min-h-0">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <CalendarToolbar
          title={title}
          scale={scale}
          onCreate={() => {
            setDraft({ day: selectedDay, startMinutes: 9 * 60 });
            setDraftTitle('新日程');
          }}
          onSubscribe={() => setIsSubscribing(true)}
          onStep={step}
          onToday={goToday}
          onScale={chooseScale}
        />

        {/*
          What the week held, before the grid asks which day (`ADR-0284`). Three
          numbers, each read from a file: what was written, what was timed, and
          which promises came due. There is no 深度: nothing in the workspace
          says which of those minutes were deep work.
        */}
        <div className="px-[var(--app-page-gutter)] pt-1">
          <StatGrid label="本周" columns={3}>
            <StatCell
              size="compact"
              value={String(counts.records)}
              label="随记"
              hint="本周写下"
            />
            <StatCell
              size="compact"
              value={formatTrackedMinutes(counts.trackedMinutes)}
              label="计时"
              hint="本周记下"
            />
            <StatCell
              size="compact"
              value={
                counts.promisesTotal === 0
                  ? '0'
                  : `${String(counts.promisesDone)}/${String(counts.promisesTotal)}`
              }
              label="到期"
              hint="本周截止"
            />
          </StatGrid>
        </div>

        {/*
          The subscription's own line, above the grid rather than in a toast:
          an address that failed is an address to fix, and this is where the
          calendar says which calendar it is drawing.
        */}
        {subscriptionStatus !== null && (
          <p
            role={subscriptionStatus.isError ? 'alert' : 'status'}
            className={`px-[var(--app-page-gutter)] pb-1 pt-2 text-label ${
              subscriptionStatus.isError ? 'text-functional-error' : 'text-text-secondary'
            }`}
          >
            {subscriptionStatus.text}
          </p>
        )}

        <div className="flex min-h-0 flex-1 gap-4 overflow-hidden px-[var(--app-page-gutter)] pb-4 pt-3">
          {/*
            Apple's calendar list: the four things a day holds, each with a
            colour and a checkbox. It is the calendar's own toolbar pane, not a
            second rail, so it sits on the shared card with no dividing line.
          */}
          <div className="hidden lg:block">
            <CalendarSourceList
              sources={sources}
              onToggle={toggleSource}
              timeByTag={timeByTag ?? []}
              period={title}
            />
          </div>

          <div className="min-h-0 min-w-0 flex-1">
          {(scale === 'day' || scale === 'week') && (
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
          )}

          {scale === 'month' && (
            <div className="h-full overflow-y-auto pr-1">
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
                <CalendarSelectedDay
                  day={selected}
                  /* Built from the same read the calendar already did: a record
                     that carries a feed's identity *is* that event, kept. */
                  keptUids={keptUids}
                  onKeep={(item) => {
                    void keepImported(item);
                  }}
                />
              )}
            </div>
          )}

          {scale === 'year' && (
            <div className="h-full overflow-y-auto pr-1">
              <CalendarYearGrid
                months={buildYear(year, { today, counts: yearCounts })}
                onOpenMonth={openMonth}
              />
            </div>
          )}
          </div>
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
                className="inline-flex h-8 items-center rounded-control px-3 text-ui text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
              >
                取消
              </button>
              <button
                type="submit"
                className="inline-flex h-8 items-center justify-center rounded-control bg-brand-primary px-4 text-ui font-medium text-white transition-opacity hover:opacity-90"
              >
                添加
              </button>
            </div>
          </form>
        )}
      </Modal>

      <CalendarSubscriptionDialog
        open={isSubscribing}
        url={feedUrl}
        status={feedUrl === null ? null : subscriptionStatus}
        published={(published as PublishedFeeds | undefined) ?? null}
        onPublish={(input) => {
          void changePublishing(input);
        }}
        onSave={saveSubscription}
        onClose={() => setIsSubscribing(false)}
      />
    </div>
  );
};

export default TimePanel;
