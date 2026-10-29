import { Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import { describeRevisit } from '../model/revisit';
import RejectSuggestionButton from '@/features/suggestion-feedback/components/RejectSuggestionButton';
import RejectedNotice from '@/features/suggestion-feedback/components/RejectedNotice';
import type { SuggestionFeedback } from '@/features/suggestion-feedback/hooks/use-suggestion-feedback';
import type { Revisits } from '../hooks/use-revisits';
import {
  PAGE_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';

interface RevisitSectionProps {
  /** The list, and the action that asks an agent to choose among it. */
  readonly revisits: Revisits;
  /** The verdicts the user has given, and the way to give one (`ADR-0074`). */
  readonly feedback: SuggestionFeedback;
  /**
   * Writes a task for one suggestion into today's entry (`F-IA-005` AC31).
   *
   * Passed in rather than done here: this section draws a list, and where a new
   * task goes is the workspace's business.
   */
  readonly onAddTask: (candidate: Revisits['items'][number]['candidate']) => void;
}

/**
 * What is worth going back to (`F-IA-005` US5).
 *
 * A nudge, not a queue. The list is there before anybody is asked anything —
 * three documents the workspace can see a reason for — and the button adds a
 * reader's judgement on top. That order is deliberate: the section has to be
 * worth opening on a machine with no agent installed, or the "second brain"
 * only speaks to people who have one.
 *
 * Two things a card can do, and the difference between them is the whole
 * decision: opening one writes nothing, and 「加进待办」 writes a `- [ ]` **into
 * today's entry** — a task that links the document it is about (`ADR-0074`: a
 * suggestion the user acted on is already in their own files, and that is the
 * verdict). There is deliberately still no "mark as read": what was read is not
 * something the files can say (`ADR-0002`), and recording a glance would be the
 * first piece of state in this application the notes do not explain. The
 * feature document says the same in AC31.
 *
 * @param props - Component props.
 * @returns The rendered section.
 */
const RevisitSection = ({ revisits, feedback, onAddTask }: RevisitSectionProps) => {
  /*
   * Zero means this workspace does not want this kind of suggestion
   * (`F-IA-005` AC32): the surface is not drawn, and nothing is asked.
   */
  if (useInsightLimit('revisits') === 0) {
    return null;
  }

  return (
  <section
    aria-label="值得重温"
    data-content-surface="revisits"
    className={`${PAGE_SECTION_CLASS} mt-8`}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
          <Sparkles size={14} />
          值得重温
        </h2>
        <p className="mt-1 text-label text-text-disabled">
          很久没动过、还有人指着它、或者里面还有没做完的事。点开一条，回到那一天的记录。
        </p>
      </div>
      <button
        type="button"
        disabled={revisits.isAsking || revisits.isEmpty}
        onClick={() => {
          void revisits.ask();
        }}
        className={`${PAGE_ACTION_CLASS} shrink-0`}
      >
        {revisits.isAsking ? '正在挑…' : revisits.isPicked ? '再挑一次' : '让 agent 挑一挑'}
      </button>
    </div>

    {revisits.error !== null && (
      <p role="alert" className="mt-2 text-small text-functional-error">
        {revisits.error}
      </p>
    )}

    {revisits.isPicked && !revisits.isEmpty && (
      <p className="mt-2 text-label text-text-disabled">
        {revisits.agent === null || revisits.agent === ''
          ? `挑出 ${revisits.items.length} 条`
          : `由 ${revisits.agent} 挑出 ${revisits.items.length} 条`}
        {/*
          A judgement is dated (`ADR-0166`): the list outlives the page now, and
          "worth a look" said three weeks ago is a different claim from the same
          sentence said this morning. The `useState` version could not be stale —
          it died with the page.
        */}
        {revisits.pickedAt === null
          ? ''
          : ` · ${formatJournalDay(toLocalDay(new Date(revisits.pickedAt)))} 挑的`}
      </p>
    )}

    {revisits.isEmpty ? (
      <p className="mt-3 text-small text-text-secondary">
        {revisits.isPicked
          ? '它看了一圈，觉得这次没有值得回头的。'
          : '现在没有：最近写下的东西都还用着，或者还不到回头看的年纪。'}
      </p>
    ) : (
      <ul className={`mt-4 ${PAGE_LEDGER_CLASS}`}>
        {revisits.items.map((item, index) => (
          <li
            key={item.candidate.material.key}
            /*
             * The first is the one to act on (`ADR-0284`): the list is ranked,
             * and a reader who stops after one row should have stopped at the
             * strongest. It is drawn at reading size; the rest stay rows.
             */
            data-lead-revisit={index === 0 ? 'true' : undefined}
            className={`${PAGE_LEDGER_ROW_CLASS} px-1 ${index === 0 ? 'py-4' : 'py-3'}`}
          >
            {/*
              The agent's sentence comes first when there is one: it is the
              answer to "why now", and the rule underneath is the answer to "why
              is this on a list at all".
            */}
            {item.why !== '' && (
              <p className="text-label text-text-secondary">{item.why}</p>
            )}
            <div className="flex items-start gap-1">
              <Link
                to={openHrefFor(item.candidate)}
                className="block min-w-0 flex-1 py-1 transition-colors hover:text-brand-primary"
              >
                <span
                  className={`block truncate text-text-primary ${
                    index === 0
                      ? 'font-content-serif text-h3-d font-medium'
                      : 'text-small'
                  }`}
                >
                  {item.candidate.material.title}
                </span>
                <span className="mt-0.5 block truncate text-label text-text-disabled">
                  {describeRevisit(item.candidate)}
                </span>
              </Link>
              <button
                type="button"
                aria-label={`加进待办：${item.candidate.material.title}`}
                title="加进今天的待办"
                onClick={() => onAddTask(item.candidate)}
                className="shrink-0 rounded-control px-2 py-1.5 text-label text-text-disabled transition-colors hover:bg-panel-surface hover:text-text-primary"
              >
                加进待办
              </button>
              <RejectSuggestionButton
                surface="revisit"
                target=""
                subject={item.candidate.material.key}
                label={item.candidate.material.title}
                feedback={feedback}
              />
            </div>
          </li>
        ))}
      </ul>
    )}
    <RejectedNotice surface="revisit" feedback={feedback} />
  </section>
  );
};

/**
 * Where a card goes.
 *
 * The same two addresses every other way of opening a document uses: a note has
 * a page, an entry is a place in the timeline (`ADR-0026`).
 *
 * @param candidate - One candidate.
 * @returns The path.
 */
const openHrefFor = (candidate: Revisits['items'][number]['candidate']): string =>
  candidate.material.kind === 'note'
    ? `/notes/${encodeURIComponent(candidate.material.id)}`
    : `/timeline?entry=${encodeURIComponent(candidate.material.id)}`;

export default RevisitSection;
