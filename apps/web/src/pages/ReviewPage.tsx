import { useMemo, useState } from 'react';
import { useMemoizedFn, useRequest } from 'ahooks';
import { ArrowRight, CalendarClock, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import {
  useJournalRepository,
  useNoteRepository,
  useWorkspaceRevision,
} from '@/app/providers/use-workspace-repositories';
import { useMyDay } from '@/features/task-views/store/my-day-context';
import PromoteDialog, {
  type PromotionTarget,
} from '@/features/promotion/components/PromoteDialog';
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
import { formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import { documentHref } from '@/shared/lib/org/document-href';
import { startOfWeek } from '@/shared/lib/date/day-arithmetic';

/**
 * The review (`F-CI-001` US4, `ADR-0032`).
 *
 * The timeline is a log, so nothing in it has to be emptied — and the research
 * is clear that a log nothing ever comes of is where captures rot (R10, R11).
 * This is the other half of the answer: a place that says week by week how much
 * was written, how much of it something has come of, and which records are still
 * only records. Each one can be promoted from here with the same three
 * destinations the timeline offers, because both pages call the same writes.
 *
 * "Used" is derived, never stored: a record has been used if something points at
 * it or if it carries a task. A review that remembered its own state would be a
 * second place the truth lives (`ADR-0002`).
 *
 * @returns The rendered page.
 */
const ReviewPage = () => {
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

  const groups = useMemo(() => groupByDay(review.unused), [review.unused]);

  /** The record whose promotion dialog is open. */
  const [promotion, setPromotion] = useState<{ readonly ref: JournalEntryRef } | null>(null);
  const [notice, setNotice] = useState('');

  /** Sends a record somewhere, with the same writes the timeline uses. */
  const handlePromotion = useMemoizedFn(async (target: PromotionTarget) => {
    const open = promotion;
    if (open === null) {
      return;
    }
    setPromotion(null);
    const outcome = await promote(open.ref, null, target, {
      repository,
      noteRepository,
      addToMyDay: myDay.add,
      openNote: (slug) => navigate(`/notes/${slug}`),
    });
    setNotice(outcome.message);
    refreshReview();
  });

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
    const records = review.unused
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
  const row = (entry: ReviewEntry) => (
    <li key={entry.id} className="flex items-center gap-3 px-3 py-2">
      <span className="w-16 shrink-0 text-label tabular-nums text-text-disabled">{entry.time}</span>
      <Link
        to={documentHref('journal', entry.id)}
        title={entry.snippet === '' ? entry.headline : `${entry.headline}\n${entry.snippet}`}
        className="min-w-0 flex-1 truncate font-content text-body text-text-primary hover:text-brand-primary"
      >
        {entry.headline}
      </Link>
      <button
        type="button"
        onClick={() => {
          const ref = (entries ?? []).find((candidate) => candidate.entry.id === entry.id);
          if (ref !== undefined) {
            setPromotion({ ref });
          }
        }}
        className="flex shrink-0 items-center gap-1 rounded-full border border-border-default px-3 py-1 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
      >
        提升
        <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
      </button>
    </li>
  );

  return (
    <div className="min-h-full bg-bg-base pb-32 text-text-primary">
      <div className="mx-auto w-full max-w-3xl px-6">
        <header className="sticky top-0 z-30 -mx-6 mb-6 flex items-start justify-between gap-4 border-b border-border-subtle bg-bg-base/85 px-6 pb-3 pt-6 backdrop-blur-xl">
          <div className="min-w-0">
            <h1 className="text-h1-d font-semibold tracking-tight">回顾</h1>
            <p className="mt-0.5 text-small text-text-disabled">
              本周（{formatJournalDay(weekStart)} 起）记录 {review.thisWeek} 条 · 还没用过{' '}
              {review.thisWeekUnused} 条
            </p>
          </div>
          <Link
            to="/timeline"
            className="shrink-0 rounded-full border border-border-default px-3 py-1.5 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
          >
            打开时间线
          </Link>
        </header>

        {notice !== '' && (
          <p role="status" className="mb-4 rounded-card bg-bg-ui px-3 py-2 text-small text-text-secondary">
            {notice}
          </p>
        )}

        {/*
          The days the author asked for (`F-LR-003` US3.1, `ADR-0213`). Derived on
          every read like everything else on this page: the line is in the file,
          and nothing here remembers whether a note was looked at.
        */}
        <section aria-label="该重看的笔记" className="mb-5">
          <h2 className="mb-1 flex items-center gap-1.5 text-h3-d font-semibold tracking-tight">
            <CalendarClock size={16} strokeWidth={1.75} aria-hidden="true" className="text-text-secondary" />
            该重看的笔记
            {due.length > 0 && <span className="text-small font-normal text-text-secondary">{due.length} 篇</span>}
          </h2>
          {due.length === 0 ? (
            <p className="text-small text-text-disabled">
              在一篇笔记里写一行 <code className="font-mono">#+REVIEW: 2026-10-01</code>
              ，到了那天它就会出现在这里；写上之后不用再管，读过之后把日期改掉或删掉那一行就行。
            </p>
          ) : (
            <ul className="flex flex-col gap-1">
              {due.map((note) => (
                <li key={note.slug}>
                  <Link
                    to={`/notes/${encodeURIComponent(note.slug)}`}
                    className="flex items-baseline gap-3 rounded-control px-2 py-1.5 transition-colors hover:bg-bg-ui"
                  >
                    <span className="min-w-0 flex-1 truncate text-small text-text-primary">{note.title}</span>
                    <span className="shrink-0 text-label text-text-disabled">
                      {note.review === null ? '' : `约的是 ${note.review} · ${reviewLateness(note.review, today)}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="还没用过的记录">
          <div className="mb-1 flex items-center gap-3">
            <h2 className="flex min-w-0 flex-1 items-center gap-1.5 text-h3-d font-semibold tracking-tight">
              <Sparkles size={16} strokeWidth={1.75} aria-hidden="true" className="text-text-secondary" />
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
            {/*
              The agent is asked, never trusted (`ADR-0036`): it reads the list and
              says which records look like one thing; nothing it writes becomes a
              file until the user takes the suggestion.
            */}
            {review.unused.length >= 2 && (
              <button
                type="button"
                disabled={isAsking}
                onClick={() => {
                  void askForGroups();
                }}
                className="shrink-0 rounded-full border border-border-default px-3 py-1 text-small text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary disabled:opacity-40"
              >
                {isAsking ? '正在看…' : '让它提一提'}
              </button>
            )}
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
              ? '还没有记录。去时间线写下第一条——之后这里会告诉你哪些还没被用起来。'
              : UNUSED_EXPLANATION}
          </p>

          {ai.error !== null && (
            <p role="alert" className="mb-3 rounded-card bg-bg-ui px-3 py-2 text-small text-functional-error">
              {ai.error}
            </p>
          )}

          {proposals !== null && (
            <section aria-label="像同一件事" className="mb-5">
              <h3 className="mb-1 text-small font-semibold text-text-primary">
                像同一件事
                <span className="ml-2 font-normal text-text-secondary">
                  {proposals.length === 0
                    ? '它没看出哪几条该放一起——这很正常，看不出来时不该硬凑'
                    : `${proposals.length} 组——由你本地的 agent 提的，是否采用由你决定`}
                </span>
              </h3>
              <ul className="flex flex-col gap-2">
                {proposals.map((group) => (
                  <li
                    key={group.ids.join(':')}
                    className="rounded-card border border-border-subtle bg-bg-subtle p-3 shadow-card"
                  >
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
                    <div className="mt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConsolidating(group)}
                        className="rounded-full bg-brand-primary px-3 py-1 text-small font-medium text-white transition-opacity hover:opacity-90"
                      >
                        整理成笔记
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
                  </li>
                ))}
              </ul>
            </section>
          )}

          {review.total > 0 && groups.length === 0 ? (
            <p className="rounded-card bg-bg-subtle px-4 py-3 text-small text-text-secondary shadow-card">
              每一条记录都有了去处：要么被引用过，要么带着待办。
            </p>
          ) : groups.length === 0 ? null : (
            <div className="flex flex-col gap-4">
              {groups.map((group) => (
                <div key={group.day}>
                  <h3 className="mb-1 px-1 text-label font-medium tracking-wide text-text-secondary">
                    {formatJournalDay(group.day)}
                  </h3>
                  <ul className="divide-y divide-border-subtle overflow-hidden rounded-card bg-bg-subtle shadow-card">
                    {group.entries.map(row)}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/*
        One dialog for the page, opened by the row it is about: a promotion is
        about a record, and the review's rows are records (`ADR-0032`).
      */}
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

      <PromoteDialog
        open={promotion !== null}
        title={
          promotion === null
            ? ''
            : (promotion.ref.entry.content.split('\n').find((line) => line.trim() !== '')?.trim() ??
              '')
        }
        fromSelection={false}
        onClose={() => setPromotion(null)}
        onPromote={(target) => {
          void handlePromotion(target);
        }}
      />
    </div>
  );
};

export default ReviewPage;
