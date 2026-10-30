import { useMemo, useState } from 'react';
import { useRequest } from 'ahooks';
import { Clock, Flame } from 'lucide-react';
import { useWorkspace } from '@/app/providers/workspace-context';
import {
  useJournalRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import {
  buildInsights,
  DEFAULT_WEEKS,
  TOP_TAG_LIMIT,
  type HeatCell,
} from '@/features/insights/model/insights';
import TimeReportSection from '@/features/time-report/components/TimeReportSection';
import { timeReport } from '@/features/time-report/model/time-report';
import RenameTagDialog from '@/features/insights/components/RenameTagDialog';
import MergeTagDialog from '@/features/insights/components/MergeTagDialog';
import TagVocabulary from '@/features/insights/components/TagVocabulary';
import {
  PAGE_LEDGER_CLASS,
  PAGE_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';
import { StatCell, StatGrid } from '@/shared/components/ui/StatGrid';
import { addDays, startOfWeek } from '@/shared/lib/date/day-arithmetic';
import { formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import {
  bucketsInWeek,
  formatTrackedMinutes,
  weekStats,
  type ReviewWeek,
} from '@/features/insight/model/week-stats';

/*
 * Shade per level, written as whole class names: Tailwind reads the source, so
 * a computed `bg-brand-primary/${level}` would produce nothing at all.
 */
const LEVEL_CLASSES: Readonly<Record<HeatCell['level'], string>> = {
  0: 'bg-bg-ui',
  1: 'bg-brand-primary/25',
  2: 'bg-brand-primary/45',
  3: 'bg-brand-primary/70',
  4: 'bg-brand-primary',
};

/** How far back the time report looks. A week is the unit people plan in. */
const TIME_REPORT_DAYS = 7;

/**
 * What 光阴 counts, above the calendar (`ADR-0288`).
 *
 * Every figure is counted from the same files the timeline reads, so the page
 * cannot drift away from what is actually written (`ADR-0002`): the week's
 * three numbers come from the journal files that can hold those days, the
 * cumulative four from the activity snapshot, and the time report out of the
 * `CLOCK:` lines the tasks already carry.
 *
 * @returns The statistics sections.
 */
const InsightStats = () => {
  const { status, settings } = useWorkspace();
  const isReady = status !== 'resolving';
  const repository = useJournalRepository();
  const revision = useWorkspaceRevision();
  const today = toLocalDay(new Date());
  /** Tag being renamed or merged, and what the last one did (`F-OE-010`). */
  const [renaming, setRenaming] = useState<string | null>(null);
  const [merging, setMerging] = useState<string | null>(null);
  const [renameStatus, setRenameStatus] = useState<string | null>(null);

  /*
   * The week the header names, counted: the same Monday-to-Sunday stretch,
   * whatever the calendar below is drawing. The journal is read through the
   * files that can hold those days rather than the whole inbox.
   */
  const weekRange: ReviewWeek = useMemo(
    () => ({ start: startOfWeek(today), end: addDays(startOfWeek(today), 6) }),
    [today],
  );
  const { data: weekRecords } = useRequest(
    async () =>
      repository.readEntries(
        bucketsInWeek(await repository.listBuckets(), weekRange, settings.journalGranularity),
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
  const { data: tasks } = useRequest(async () => repository.tasks(), {
    refreshDeps: [repository, revision],
  });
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

  /* An entry written in another editor changes the numbers too (`F-DP-005`). */
  const { data, error } = useRequest(
    async () => (isReady ? repository.activity() : undefined),
    { refreshDeps: [repository, isReady, revision] },
  );
  /*
   * Asked for separately, and after the numbers: the statistics are counted
   * from one snapshot, while the time report also wants each note's own file
   * time.
   */
  const { data: material } = useRequest(
    async () => (isReady ? repository.documentMaterial() : undefined),
    { refreshDeps: [repository, isReady, revision] },
  );

  const insights = useMemo(
    () =>
      data === undefined
        ? null
        : buildInsights({ days: data.days, tags: data.tags, today, weeks: DEFAULT_WEEKS }),
    [data, today],
  );
  const time = useMemo(
    () => timeReport(material ?? [], { today, days: TIME_REPORT_DAYS }),
    [material, today],
  );

  const isEmpty = insights !== null && insights.totals.entries === 0;

  return (
    <>
      {/*
        What the week held (`ADR-0284`): three numbers, each read from a file —
        what was written, what was timed, and which promises came due. There is
        no 深度: nothing in the workspace says which of those minutes were deep.
      */}
      <StatGrid label="本周" columns={3}>
        <StatCell size="compact" value={String(counts.records)} label="随记" hint="本周写下" />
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

      {!isReady && <p className="mt-6 text-small text-text-disabled">正在读取…</p>}

      {error !== undefined && (
        <p role="alert" className="mt-6 text-small text-functional-error">
          读取失败：{error.message}
        </p>
      )}

      {isEmpty && (
        <p className="mt-6 text-small text-text-secondary">
          还没有记录。写下第一条，这里就会有第一格。
        </p>
      )}

      {insights !== null && !isEmpty && (
        <>
          <StatGrid label="累计" columns={4} data-content-surface="metrics" className="mt-8">
            <StatCell value={insights.totals.entries.toLocaleString('zh-CN')} label="条目" />
            <StatCell value={insights.totals.days.toLocaleString('zh-CN')} label="记录天数" />
            <StatCell
              value={insights.totals.characters.toLocaleString('zh-CN')}
              label="字数"
              hint="不含空白"
            />
            <StatCell
              value={insights.streak.toLocaleString('zh-CN')}
              label="连续天数"
              hint={insights.streak > 0 ? '到今天为止' : '今天或昨天还没写'}
            />
          </StatGrid>

          {/* Read out of the `CLOCK:` lines the tasks already hold (`F-TPM-007`). */}
          <section
            aria-label="时间花在哪"
            data-content-surface="time-report"
            className={`${PAGE_SECTION_CLASS} mt-8`}
          >
            <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
              <Clock size={14} />
              时间花在哪
            </h2>
            <div className="mt-2">
              <TimeReportSection report={time} />
            </div>
          </section>

          {/*
            The heatmap: a year of habit at a glance, which is easier to keep
            than a number someone has to remember. The grid is one image to a
            screen reader — 140 labelled squares are noise.
          */}
          <section
            aria-label="写作热力图"
            data-content-surface="activity"
            className={`${PAGE_SECTION_CLASS} mt-8`}
          >
            <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
              <Flame size={14} />
              最近 {DEFAULT_WEEKS} 周
            </h2>
            <div
              role="img"
              aria-label={`最近 ${DEFAULT_WEEKS} 周的写作情况：${insights.totals.days} 天有记录`}
              className="mt-3 overflow-x-auto"
            >
              <div className="flex gap-[3px]">
                <div className="mr-1 flex flex-col justify-between py-[1px] text-label text-text-disabled">
                  <span>一</span>
                  <span>三</span>
                  <span>五</span>
                  <span>日</span>
                </div>
                <div className="min-w-0">
                  <div className="grid grid-flow-col grid-rows-1 gap-[3px]">
                    {insights.monthLabels.map((label, index) => (
                      <span
                        key={index}
                        className="w-3 overflow-visible whitespace-nowrap text-label text-text-disabled"
                      >
                        {label ?? ''}
                      </span>
                    ))}
                  </div>
                  <div className="mt-1 grid grid-flow-col grid-rows-7 gap-[3px]">
                    {insights.weeks.flatMap((week, weekIndex) =>
                      week.map((cell, rowIndex) => (
                        <span
                          key={`${weekIndex}:${rowIndex}`}
                          data-day={cell.day ?? ''}
                          title={
                            cell.day === null
                              ? undefined
                              : `${cell.day} · ${cell.entries === 0 ? '没有记录' : `${cell.entries} 条`}`
                          }
                          className={`h-3 w-3 rounded-[3px] ${LEVEL_CLASSES[cell.level]}`}
                        />
                      )),
                    )}
                  </div>
                </div>
              </div>
            </div>
            <p className="mt-3 text-label text-text-disabled">
              一格一天，颜色越深那天写得越多。
              {insights.busiest === null
                ? ''
                : `最活跃的一天是 ${formatJournalDay(insights.busiest.day)}，${insights.busiest.entries} 条。`}
            </p>
          </section>

          {renameStatus !== null && (
            <p role="status" className="mt-3 px-1 text-label text-text-secondary">
              {renameStatus}
            </p>
          )}

          {insights.topTags.length > 0 && (
            <section className="mt-6" aria-label="常用标签">
              <h2 className="px-1 text-label font-semibold text-text-secondary">常用标签</h2>
              {/*
                The vocabulary is a tree, not a list of paths (`F-OE-010`): a
                namespace is how the tags were grouped, and a flat list makes a
                reader decode the same prefix on every row.
              */}
              <div data-content-surface="tag-vocabulary" className={`mt-3 ${PAGE_LEDGER_CLASS}`}>
                <TagVocabulary
                  nodes={insights.tagTree.slice(0, TOP_TAG_LIMIT)}
                  onRename={setRenaming}
                  onMerge={setMerging}
                />
              </div>
            </section>
          )}
        </>
      )}

      <MergeTagDialog
        from={merging}
        candidates={(data?.tags ?? []).filter((tag) => tag.name !== merging)}
        onClose={() => setMerging(null)}
        onMerge={(from, into) => {
          void (async () => {
            const changed = await repository.renameTag(from, into);
            setMerging(null);
            setRenameStatus(
              changed.length === 0
                ? `没有文件提到 #${from}。`
                : `已把 #${from} 并入 #${into}，共改写 ${changed.length} 个文件（可一次撤销）。`,
            );
          })();
        }}
      />

      <RenameTagDialog
        tag={renaming}
        onClose={() => setRenaming(null)}
        onRename={(from, to) => {
          void (async () => {
            const changed = await repository.renameTag(from, to);
            setRenaming(null);
            setRenameStatus(
              changed.length === 0
                ? `没有文件提到 #${from}。`
                : `已把 #${from} 改名为 #${to}，共改写 ${changed.length} 个文件（可一次撤销）。`,
            );
          })();
        }}
      />
    </>
  );
};

export default InsightStats;
