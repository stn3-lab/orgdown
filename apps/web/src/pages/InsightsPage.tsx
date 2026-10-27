import { useMemo, useState } from 'react';
import { useRequest } from 'ahooks';
import { ArrowLeft, Flame } from 'lucide-react';
import { Clock } from 'lucide-react';
import { Link } from 'react-router-dom';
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
import { revisitCandidates } from '@/features/insights/model/revisit';
import { useRevisits } from '@/features/insights/hooks/use-revisits';
import TimeReportSection from '@/features/time-report/components/TimeReportSection';
import { timeReport } from '@/features/time-report/model/time-report';
import RevisitSection from '@/features/insights/components/RevisitSection';
import { withoutRejected } from '@/features/suggestion-feedback/model/feedback';
import { useSuggestionFeedback } from '@/features/suggestion-feedback/hooks/use-suggestion-feedback';
import { emergingThemes } from '@/features/emerging-themes/model/emerging';
import { useEmergingThemes } from '@/features/emerging-themes/hooks/use-emerging-themes';
import EmergingThemesSection, {
  type ThemeDecision,
} from '@/features/emerging-themes/components/EmergingThemesSection';
import { formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import RenameTagDialog from '@/features/insights/components/RenameTagDialog';
import MergeTagDialog from '@/features/insights/components/MergeTagDialog';
import TagVocabulary from '@/features/insights/components/TagVocabulary';
import {
  groupRenames,
  TagGroupsSection,
  useTagGroups,
} from '@/features/tag-groups';
import {
  PAGE_ICON_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_SECTION_CLASS,
  PageBody,
  PageHeading,
  PageShell,
  PageToolbar,
} from '@/shared/components/layouts/PageFrame';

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

/** One number with a name under it. */
const StatCard = ({
  value,
  label,
  hint,
}: {
  readonly value: string;
  readonly label: string;
  readonly hint?: string;
}) => (
  <div className="min-w-0 border-t border-border-subtle px-3 py-4 first:border-t-0 [&:nth-child(2)]:border-t-0 [&:nth-child(even)]:border-l md:border-l md:border-t-0 md:first:border-l-0">
    <p className="text-h1-m font-semibold tabular-nums text-text-primary">{value}</p>
    <p className="mt-0.5 text-label text-text-secondary">{label}</p>
    {hint !== undefined && <p className="mt-1 text-label text-text-disabled">{hint}</p>}
  </div>
);

/**
 * The statistics page (`F-DP-004`).
 *
 * A journal is a habit, and a habit is easier to keep when it is visible: the
 * heatmap answers "have I been writing", the tags answer "about what", and the
 * streak answers the question that keeps people going. Everything on it is
 * counted from the same snapshot the waterfall reads, so it cannot drift away
 * from what is actually in the files (ADR-0002).
 *
 * @returns The rendered page.
 */
const InsightsPage = () => {
  const { status, storage } = useWorkspace();
  const isReady = status !== 'resolving';
  const repository = useJournalRepository();
  const today = toLocalDay(new Date());

  /* An entry written in another editor changes the numbers too (`F-DP-005`). */
  const revision = useWorkspaceRevision();
  /** Tag being renamed, and what the last rename did (`F-OE-010`). */
  const [renaming, setRenaming] = useState<string | null>(null);
  /** What the last 「加进待办」 did, so the reader is not left guessing. */
  const [revisitNotice, setRevisitNotice] = useState<string | null>(null);
  const [merging, setMerging] = useState<string | null>(null);
  const [renameStatus, setRenameStatus] = useState<string | null>(null);

  const { data, error } = useRequest(
    async () => (isReady ? repository.activity() : undefined),
    { refreshDeps: [repository, isReady, revision] },
  );
  /*
   * The agent's answer about the vocabulary (`F-IA-002` US5, `ADR-0087`): asked
   * for here because the question is about the vocabulary, and the write it leads
   * to goes through the repository like every other write.
   */
  const tagGroups = useTagGroups(data?.tags ?? []);

  /*
   * Asked for separately, and after the numbers: the statistics are counted
   * from one snapshot, while the revisit rules also want each note's own file
   * time, and a page whose first number waited on a directory listing would be
   * slower for a section further down.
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

  /** How far back the time report looks. A week is the unit people plan in. */
  const TIME_REPORT_DAYS = 7;

  /*
   * Where the time went (`F-TPM-007`): computed from the same material the
   * revisit rules read, so the page asks the workspace for its documents once.
   */
  const time = useMemo(
    () =>
      timeReport(material ?? [], { today, days: TIME_REPORT_DAYS }),
    [material, today],
  );

  /*
   * What the user has said "not relevant" to (`F-IA-005` AC7, `ADR-0074`): the
   * two lists on this page are workspace-wide, so their keys carry an empty
   * target — "do not offer me this again", not "not in this note".
   */
  const feedback = useSuggestionFeedback(storage);

  const candidates = useMemo(
    () =>
      withoutRejected(
        material === undefined ? [] : revisitCandidates(material, today),
        (candidate) => ({ surface: 'revisit', target: '', subject: candidate.material.key }),
        feedback.rejected,
      ),
    [material, today, feedback.rejected],
  );
  const revisits = useRevisits(candidates, today, storage);

  /*
   * The vocabulary is what keeps this honest: a word the workspace already uses
   * as a tag has a name, and this section is looking for what has none
   * (`ADR-0071`).
   */
  const themes = useMemo(
    () =>
      withoutRejected(
        material === undefined
          ? []
          : emergingThemes(
              material,
              (data?.tags ?? []).map((tag) => tag.name),
              today,
            ),
        (theme) => ({ surface: 'emerging-themes', target: '', subject: theme.term }),
        feedback.rejected,
      ),
    [material, data, today, feedback.rejected],
  );
  const emerging = useEmergingThemes(themes, today, storage);

  /**
   * Writes the tag a theme proposal asked for.
   *
   * One batch, one undo step, and the count of files it touched — the same
   * shape as a tag rename, because it is the same kind of change
   * (`F-IA-005` US2, AC13).
   *
   * @param decision - The name the user kept, and the documents still ticked.
   * @returns How many files changed, which is what the card reports.
   */
  const applyTheme = async (decision: ThemeDecision): Promise<number> => {
    const changed = await repository.addTagTo(decision.documents, decision.name);
    return changed.length;
  };

  const isEmpty = insights !== null && insights.totals.entries === 0;

  return (
    <PageShell className="pb-32">
      <PageToolbar>
        <PageHeading
          title="洞察"
          description="值得回头看的，和你写下的量。"
        />
        <div className="ml-auto">
          {/*
            The way in is the insight card, which lives in the rail — and the
            rail is hidden on a narrow screen, so the page carries its own way
            back like every other page does.
          */}
          <Link
            to="/timeline"
            aria-label="回到随记"
            className={PAGE_ICON_ACTION_CLASS}
          >
            <ArrowLeft size={16} />
          </Link>
        </div>
      </PageToolbar>

      <PageBody className="pb-24 pt-5">
            {/*
              The page is where the rail's 洞察 card leads, and it now says
              something before it counts something (`F-IA-005` US5) — so it is
              named for what it is rather than for the half that is arithmetic.
            */}

        {!isReady && <p className="text-small text-text-disabled">正在读取…</p>}

        {error !== undefined && (
          <p role="alert" className="text-small text-functional-error">
            读取失败：{error.message}
          </p>
        )}

        {isEmpty && (
          <p className="text-small text-text-secondary">
            还没有记录。写下第一条，这里就会有第一格。
          </p>
        )}

        {insights !== null && !isEmpty && (
          <>
            {/*
              The page's first answer is not a number: it is what the workspace
              thinks is worth going back to (`F-IA-005` US5). The statistics
              below are what it has been doing; this is what it has to say.
            */}
            {revisitNotice !== null && (
              <p role="status" className="mt-3 text-small text-text-secondary">
                {revisitNotice}
              </p>
            )}
            <RevisitSection
              revisits={revisits}
              feedback={feedback}
              onAddTask={(candidate) => {
                /*
                 * The task goes into **today's entry** and links the document it
                 * is about (`F-IA-005` AC31): the file says what to do and where
                 * the thing is, and the reference is what makes the suggestion
                 * stop coming back (`ADR-0074`).
                 */
                void repository
                  .capture(
                    `- [ ] 重看 [[${candidate.material.key}][${candidate.material.title}]]`,
                    {},
                  )
                  .then(() => setRevisitNotice('已加进今天的待办。'))
                  .catch(() => setRevisitNotice('没能写进今天那条记录。'));
              }}
            />

            {/*
              The other half of "what is my writing doing lately": what it keeps
              circling without ever naming (`F-IA-005` US2). Counted here, named
              by the user's own agent, written only when the user says so.
            */}
            <EmergingThemesSection themes={emerging} onApply={applyTheme} feedback={feedback} />

            <section
              aria-label="累计"
              data-content-surface="metrics"
              className="grid grid-cols-2 border-y border-border-toolbar md:grid-cols-4"
            >
              <StatCard value={insights.totals.entries.toLocaleString('zh-CN')} label="条目" />
              <StatCard value={insights.totals.days.toLocaleString('zh-CN')} label="记录天数" />
              <StatCard
                value={insights.totals.characters.toLocaleString('zh-CN')}
                label="字数"
                hint="不含空白"
              />
              <StatCard
                value={insights.streak.toLocaleString('zh-CN')}
                label="连续天数"
                hint={insights.streak > 0 ? '到今天为止' : '今天或昨天还没写'}
              />
            </section>

            {/*
              Where the time went (`F-TPM-007`): read out of the `CLOCK:` lines
              the tasks already hold, so this card is a view of the files rather
              than a second place where time is kept.
            */}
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
              The heatmap is the point of the page: a year of habit at a glance,
              which is easier to keep than a number someone has to remember.
              The grid is one image to a screen reader, because 140 labelled
              squares are noise — the summary says what it shows.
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
                            // The day is on the element so the square can be
                            // pointed at — by a tooltip, and by a test.
                            data-day={cell.day ?? ''}
                            title={
                              cell.day === null
                                ? undefined
                                : `${cell.day} · ${
                                    cell.entries === 0 ? '没有记录' : `${cell.entries} 条`
                                  }`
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
                  reader decode the same prefix on every row. The top-level tags
                  are the ones the page shows — how many of them is `TOP_TAG_LIMIT`
                  — and everything written under one travels with it.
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

            {/*
              The other half of the vocabulary: the tags that are still flat.
              A suggestion here is the agent's reading of the user's own words, so
              it is offered beside them rather than applied to them (`ADR-0036`).
            */}
            <TagGroupsSection
              proposals={tagGroups.proposals}
              isAsking={tagGroups.isAsking}
              canAsk={tagGroups.canAsk}
              agent={tagGroups.agent}
              error={tagGroups.error}
              onAsk={() => {
                void tagGroups.ask();
              }}
              onApply={(proposal) => {
                void (async () => {
                  const renames = groupRenames(proposal);
                  if (renames.length === 0) {
                    return;
                  }
                  const changed = await repository.renameTags(renames);
                  setRenameStatus(
                    changed.length === 0
                      ? '这些标签没有一个还在文件里。'
                      : `已把 ${renames.length} 个标签归到 #${proposal.name}，共改写 ${changed.length} 个文件（可一次撤销）。`,
                  );
                })();
              }}
            />
          </>
        )}
      </PageBody>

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
    </PageShell>
  );
};

export default InsightsPage;
