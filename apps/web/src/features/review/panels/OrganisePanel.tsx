import { useMemo, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import {
  CalendarClock,
  CalendarPlus,
  CheckSquare,
  Clock3,
  NotebookPen,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import {
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { useMyDay } from '@/features/task-views/store/my-day-context';
import type { PromotionTarget } from '@/features/promotion/components/PromoteDialog';
import { promote } from '@/features/promotion/model/promotion-writes';
import { useAiAssist } from '@/features/ai-assist/use-ai-assist';
import {
  useEntryConsolidation,
  type ConsolidationCandidate,
} from '@/features/ai-assist/use-entry-consolidation';
import ConsolidateDialog from '@/features/ai-assist/components/ConsolidateDialog';
import {
  MAX_PROPOSED_RECORDS,
  proposeGroupsPrompt,
} from '@/ai/prompts/propose-groups-prompt';
import {
  parseProposedGroups,
  type ProposedGroup,
} from '@/features/review/model/proposed-groups';
import {
  buildReview,
  groupByDay,
  UNUSED_EXPLANATION,
  type ReviewEntry,
} from '@/features/review/model/review';
import { notesDueForReview, reviewLateness } from '@/features/review/model/due-notes';
import { formatCardDay, formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import { documentHref } from '@/shared/lib/org/document-href';
import { startOfWeek } from '@/shared/lib/date/day-arithmetic';
import {
  PAGE_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_NOTICE_CLASS,
  PAGE_SECTION_CLASS,
  PageBody,
} from '@/shared/components/layouts/PageFrame';

/**
 * The review (`F-CI-001` US4, `ADR-0032`).
 *
 * The timeline is a log, so nothing in it has to be emptied — and the research
 * is clear that a log nothing ever comes of is where captures rot (R10, R11).
 * This is the other half of the answer: a place that says week by week how much
 * was written, how much of it something has come of, and which records are still
 * only records. Each row chooses one of the same three destinations the
 * timeline offers, because both pages call the same writes, or asks this
 * session to leave it in the queue for now.
 *
 * "Used" is derived, never stored: a record has been used if something points at
 * it or if it carries a task. Deferring is view state only — it writes nothing
 * and returns on reload — so review still has no second place the truth lives
 * (`ADR-0002`).
 *
 * @returns The rendered page.
 */
const OrganisePanel = () => {
  const repository = useJournalRepository();
  const noteRepository = useNoteRepository();
  const revision = useWorkspaceRevision();
  const myDay = useMyDay();
  const navigate = useNavigate();

  const today = toLocalDay(new Date());
  const weekStart = startOfWeek(today);

  const { data: entries, refresh: refreshEntries } = useRequest(
    async () => repository.readEntries(await repository.listBuckets()),
    { refreshDeps: [repository, revision] },
  );
  const { data: tasks, refresh: refreshTasks } = useRequest(
    async () => repository.tasks(),
    { refreshDeps: [repository, revision] },
  );
  const { data: backlinks, refresh: refreshBacklinks } = useRequest(
    async () => repository.backlinkCounts(),
    { refreshDeps: [repository, revision] },
  );
  /*
   * The notes that asked to be seen (`ADR-0213`): a `#+REVIEW:` line in the file
   * and the day it names, read the same way every other note-level keyword is.
   */
  const { data: notes, refresh: refreshNotes } = useRequest(
    async () => noteRepository.list(),
    { refreshDeps: [noteRepository, revision] },
  );

  /** Re-reads everything the review is derived from, after a write. */
  const refreshReview = useMemoizedFn(() => {
    refreshEntries();
    refreshTasks();
    refreshBacklinks();
    refreshNotes();
  });

  const due = useMemo(() => notesDueForReview(notes ?? [], today), [notes, today]);

  const review = useMemo(
    () =>
      buildReview(
        entries ?? [],
        [...(tasks?.open ?? []), ...(tasks?.done ?? [])],
        backlinks ?? new Map<string, number>(),
        { weekStart },
      ),
    [entries, tasks, backlinks, weekStart],
  );

  /** Records the user asked this session to leave alone for now. */
  const [deferredIds, setDeferredIds] = useState<ReadonlySet<string>>(() => new Set());
  const visibleUnused = useMemo(
    () => review.unused.filter((entry) => !deferredIds.has(entry.id)),
    [deferredIds, review.unused],
  );
  const deferredCount = review.unused.filter((entry) => deferredIds.has(entry.id)).length;
  const groups = useMemo(() => groupByDay(visibleUnused), [visibleUnused]);
  const [notice, setNotice] = useState('');

  /** Sends a record somewhere, with the same writes the timeline uses. */
  const handlePromotion = useMemoizedFn(
    async (ref: JournalEntryRef, target: PromotionTarget) => {
      const outcome = await promote(ref, null, target, {
      repository,
      noteRepository,
      addToMyDay: myDay.add,
      openNote: (slug) => navigate(`/notes/${slug}`),
      });
      setNotice(outcome.message);
      refreshReview();
    },
  );

  /*
   * The agent half of the review (`ADR-0036`): the agent **proposes** groups, and
   * the user decides. Nothing it says is written by it — the note is composed by
   * the program from the records it actually sent, sources included
   * (`ADR-0027`), which is what keeps a suggestion a suggestion.
   */
  const ai = useAiAssist();
  const [proposals, setProposals] = useState<readonly ProposedGroup[] | null>(null);
  const [isAsking, setIsAsking] = useState(false);
  /** The group whose consolidation dialog is open. */
  const [consolidating, setConsolidating] = useState<ProposedGroup | null>(null);

  /** The record behind an id, as the review has already read it. */
  const candidateOf = useMemoizedFn((id: string): ConsolidationCandidate | null => {
    const ref = (entries ?? []).find((candidate) => candidate.entry.id === id);
    if (ref === undefined) {
      return null;
    }
    const found = review.unused.find((row) => row.id === id);
    return {
      id,
      day: ref.entry.day,
      label: found === undefined ? id : `${found.day} ${found.time}`,
      text: ref.entry.content,
    };
  });

  const consolidation = useEntryConsolidation({
    run: ai.run,
    onCreate: async (note) => {
      await noteRepository.create({ title: note.title, body: note.body });
      setConsolidating(null);
      // The note cites the records, so they stop being unused — the list is a
      // derived answer, and this is it changing.
      void refreshReview();
    },
  });

  /** Asks the agent which of the unused records look like one thing. */
  const askForGroups = useMemoizedFn(async () => {
    const records = visibleUnused
      .slice(0, MAX_PROPOSED_RECORDS)
      .flatMap((row) => {
        const ref = (entries ?? []).find((candidate) => candidate.entry.id === row.id);
        return ref === undefined ? [] : [{ id: row.id, day: row.day, text: ref.entry.content }];
      });
    if (records.length < 2) {
      return;
    }

    setIsAsking(true);
    const answer = await ai.run(proposeGroupsPrompt.build({ records }));
    setIsAsking(false);
    if (answer === null) {
      // The bridge explains its own failures; `ai.error` is shown above.
      return;
    }
    setProposals(parseProposedGroups(answer.text, records.map((record) => record.id)));
  });

  /** The row for one record that nothing has come of yet. */
  const row = (entry: ReviewEntry) => {
    const ref = (entries ?? []).find((candidate) => candidate.entry.id === entry.id);
    return (
      <li
        key={entry.id}
        className={`flex flex-wrap items-center gap-2 px-1 py-3 ${PAGE_LEDGER_ROW_CLASS}`}
      >
        <span className="w-16 shrink-0 text-label tabular-nums text-text-disabled">{entry.time}</span>
        <Link
          to={documentHref('journal', entry.id)}
          title={entry.snippet === '' ? entry.headline : `${entry.headline}\n${entry.snippet}`}
          className="min-w-0 flex-1 basis-48 truncate font-content text-body text-text-primary hover:text-brand-primary"
        >
          {entry.headline}
        </Link>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={ref === undefined}
            onClick={() => {
              if (ref !== undefined) {
                void handlePromotion(ref, 'note');
              }
            }}
            className="flex items-center gap-1 rounded-control bg-brand-primary px-2.5 py-1 text-label font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <NotebookPen size={13} strokeWidth={1.6} aria-hidden="true" />
            成文稿
          </button>
          <button
            type="button"
            disabled={ref === undefined}
            onClick={() => {
              if (ref !== undefined) {
                void handlePromotion(ref, 'task');
              }
            }}
            className="flex items-center gap-1 rounded-control bg-bg-ui px-2.5 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary disabled:opacity-40"
          >
            <CheckSquare size={13} strokeWidth={1.6} aria-hidden="true" />
            成待办
          </button>
          <button
            type="button"
            disabled={ref === undefined}
            onClick={() => {
              if (ref !== undefined) {
                void handlePromotion(ref, 'today');
              }
            }}
            className="flex items-center gap-1 rounded-control bg-bg-ui px-2.5 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary disabled:opacity-40"
          >
            <CalendarPlus size={13} strokeWidth={1.6} aria-hidden="true" />
            今天
          </button>
          <button
            type="button"
            onClick={() => setDeferredIds((current) => new Set(current).add(entry.id))}
            className="flex items-center gap-1 rounded-control px-2.5 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
          >
            <Clock3 size={13} strokeWidth={1.6} aria-hidden="true" />
            这次先放着
          </button>
        </div>
      </li>
    );
  };

  return (
    <>
    <PageBody className="pb-24 pt-5">
      <div className="mb-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="min-w-0 text-label text-text-secondary">
          本周（{formatJournalDay(weekStart)} 起）记录 {review.thisWeek} 条 · 还没用过{' '}
          {review.thisWeekUnused} 条
          {deferredCount > 0 ? ` · 这次先放着 ${deferredCount} 条` : ''}
        </p>
        <Link to="/timeline" className={`${PAGE_ACTION_CLASS} ml-auto shrink-0`}>
          打开随记
        </Link>
      </div>

        {notice !== '' && (
          <p role="status" className={`${PAGE_NOTICE_CLASS} mb-5`}>
            {notice}
          </p>
        )}

        {/*
          What the agent thinks could be one thing (`ADR-0036`, `ADR-0284`).

          It is a numbered ledger rather than a list of suggestions: each row is
          a proposal the reader can accept or refuse, with the records it was
          given underneath it and the one destination it has. The count is in the
          heading, so a reader knows how many decisions the page is asking for
          before reading the first one. Nothing here is written by the agent —
          the note is composed by the program from these records (`ADR-0027`).
        */}
        <section aria-label="像同一件事" data-content-surface="review-proposals" className="mb-8">
          <div className="mb-1 flex items-center gap-3">
            <h2 className="flex min-w-0 flex-1 items-center gap-1.5 text-h3-d font-semibold tracking-tight">
              <Sparkles size={16} strokeWidth={1.6} aria-hidden="true" className="text-text-secondary" />
              像同一件事
              <span className="text-label font-normal tabular-nums text-text-secondary">
                {proposals === null ? '' : `${String(proposals.length)} 组`}
              </span>
            </h2>
            {review.unused.length >= 2 && (
              <button
                type="button"
                disabled={isAsking}
                onClick={() => {
                  void askForGroups();
                }}
                className="shrink-0 rounded-full border border-border-default px-3 py-1 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-40"
              >
                {isAsking ? '正在看…' : proposals === null ? '让它提一提' : '再提一次'}
              </button>
            )}
          </div>

          {ai.error !== null && (
            <p role="alert" className="mt-2 border-l-2 border-functional-error pl-3 text-small text-functional-error">
              {ai.error}
            </p>
          )}

          {proposals !== null &&
            (proposals.length === 0 ? (
              <p className="mt-2 text-small text-text-secondary">
                它没看出哪几条该放一起——这很正常，看不出来时不该硬凑
              </p>
            ) : (
              <ul className={`mt-3 ${PAGE_LEDGER_CLASS}`}>
                {proposals.map((group, index) => (
                  <li key={group.ids.join(':')} className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-4`}>
                    <div className="flex items-start gap-3">
                      <span className="w-6 shrink-0 pt-0.5 font-mono text-label tabular-nums text-text-disabled">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-small font-medium text-text-primary">{group.title}</p>
                        {group.reason !== '' && (
                          <p className="mt-0.5 text-label text-text-secondary">{group.reason}</p>
                        )}
                        <ul className="mt-2 flex flex-col gap-0.5">
                          {group.ids.map((id) => {
                            const row = review.unused.find((candidate) => candidate.id === id);
                            return (
                              <li key={id}>
                                <Link
                                  to={documentHref('journal', id)}
                                  className="block truncate text-small text-text-secondary hover:text-text-primary"
                                >
                                  {row === undefined ? id : `${row.time} ${row.headline}`}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                        {/* Where accepting it would put the result. */}
                        <p className="mt-2 text-label text-text-disabled">会新建一篇文稿</p>
                        <div className="mt-2 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConsolidating(group)}
                            className="inline-flex h-8 items-center justify-center rounded-control bg-brand-primary px-4 text-ui font-medium text-white transition-opacity hover:opacity-90"
                          >
                            整理成文稿
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setProposals((current) =>
                                (current ?? []).filter((candidate) => candidate !== group),
                              )
                            }
                            className="rounded-full px-3 py-1 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
                          >
                            不是一件事
                          </button>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            ))}
        </section>

        {/*
          The days the author asked for (`F-LR-003` US3.1, `ADR-0213`). Derived on
          every read like everything else on this page: the line is in the file,
          and nothing here remembers whether a note was looked at.
        */}
        <section aria-label="该重看的文稿" data-content-surface="review-due" className="mb-8">
          <h2 className="mb-1 flex items-center gap-1.5 text-h3-d font-semibold tracking-tight">
            <CalendarClock size={16} strokeWidth={1.6} aria-hidden="true" className="text-text-secondary" />
            该重看的文稿
            {due.length > 0 && <span className="text-small font-normal tabular-nums text-text-secondary">{due.length} 篇</span>}
          </h2>
          {due.length === 0 ? (
            <p className="text-small text-text-disabled">
              在一篇文稿里写一行 <code className="font-mono">#+REVIEW: 2026-10-01</code>
              ，到了那天它就会出现在这里；写上之后不用再管，读过之后把日期改掉或删掉那一行就行。
            </p>
          ) : (
            <ul className={`mt-3 ${PAGE_LEDGER_CLASS}`}>
              {due.map((note) => (
                <li key={note.slug} className={PAGE_LEDGER_ROW_CLASS}>
                  <Link
                    to={`/notes/${encodeURIComponent(note.slug)}`}
                    className="flex items-baseline gap-3 px-1 py-2.5 transition-colors"
                  >
                    <span className="min-w-0 flex-1 truncate text-small text-text-primary">{note.title}</span>
                    <span className="shrink-0 text-label text-text-disabled">
                      {note.review === null
                        ? ''
                        : `约的是 ${formatCardDay(note.review)} · ${reviewLateness(note.review, today)}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-label="还没用过的记录"
          data-content-surface="review-unused"
          className={PAGE_SECTION_CLASS}
        >
          <div className="mb-1 flex items-center gap-3">
            <h2 className="flex min-w-0 flex-1 items-center gap-1.5 text-h3-d font-semibold tracking-tight">
              <Sparkles size={16} strokeWidth={1.6} aria-hidden="true" className="text-text-secondary" />
              还没用过
              {/*
                The count beside the heading is metadata, not part of the
                sentence (`§9`): `text-label` with `tabular-nums`, the way the
                notes list writes 「固定 N」.
              */}
              <span className="text-label font-normal tabular-nums text-text-secondary">
                {review.unused.length} 条
              </span>
            </h2>
          </div>
          {/*
            Three states, not two (`ADR-0181`): with nothing written yet there is
            nothing to explain and nothing to celebrate — an empty workspace used
            to be told both "they are just recorded, promote one" and "every
            record has a home", which is one sentence about an empty list and one
            about a full one.
          */}
          <p className="mb-3 text-small text-text-secondary">
            {review.total === 0
              ? '还没有记录。去随记写下第一条——之后这里会告诉你哪些还没被用起来。'
              : UNUSED_EXPLANATION}
          </p>
          {deferredCount > 0 && (
            <div className={`${PAGE_NOTICE_CLASS} mb-3 flex flex-wrap items-center gap-2`}>
              <span className="flex-1 text-small text-text-secondary">
                这次先放着 {deferredCount} 条；它们没有被标记为已处理，下次还会回来。
              </span>
              <button
                type="button"
                onClick={() => setDeferredIds(new Set())}
                className="flex items-center gap-1 rounded-control px-2.5 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
              >
                <RotateCcw size={13} strokeWidth={1.6} aria-hidden="true" />
                恢复
              </button>
            </div>
          )}

          {review.total > 0 && groups.length === 0 ? (
            <p className="border-y border-border-toolbar py-4 text-small text-text-secondary">
              {deferredCount > 0
                ? '当前队列处理完了；这次先放着的记录会在恢复后重新出现。'
                : '每一条记录都有了去处：要么被引用过，要么带着待办。'}
            </p>
          ) : groups.length === 0 ? null : (
            <div className="flex flex-col gap-4">
              {groups.map((group) => (
                <div key={group.day}>
                  <h3 className="mb-1 px-1 text-label font-medium tracking-wide text-text-secondary">
                    {formatJournalDay(group.day)}
                  </h3>
                  <ul className={`mt-2 ${PAGE_LEDGER_CLASS}`}>
                    {group.entries.map(row)}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </PageBody>

      {/*
        Consolidating a suggested group asks the agent once more — for the
        document itself this time — and shows it before anything is written, the
        same dialog the timeline's selection bar uses (`F-IA-007`).
      */}
      <ConsolidateDialog
        open={consolidating !== null}
        count={consolidating?.ids.length ?? 0}
        isAsking={consolidation.isAsking}
        proposal={consolidation.proposal}
        note={consolidation.note}
        sourceCount={consolidation.sources.length}
        agent={consolidation.agent}
        onAsk={(instruction) => {
          const candidates = (consolidating?.ids ?? [])
            .map((id) => candidateOf(id))
            .filter((candidate): candidate is ConsolidationCandidate => candidate !== null);
          consolidation.consolidate(candidates, instruction);
        }}
        onSave={consolidation.save}
        onClose={() => {
          consolidation.discard();
          setConsolidating(null);
        }}
      />

    </>
  );
};

export default OrganisePanel;
