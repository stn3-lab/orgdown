import { Puzzle } from 'lucide-react';
import { formatJournalDay, toLocalDay } from '@/shared/lib/date/format-captured-at';
import { proseOf } from '@/shared/lib/text/words';
import RejectSuggestionButton from '@/features/suggestion-feedback/components/RejectSuggestionButton';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import RejectedNotice from '@/features/suggestion-feedback/components/RejectedNotice';
import type { SuggestionFeedback } from '@/features/suggestion-feedback/hooks/use-suggestion-feedback';
import type { ContentGaps } from '../hooks/use-content-gaps';
import {
  PAGE_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';

/** How many sibling documents one row shows as evidence. */
const EVIDENCE_SHOWN = 3;

interface ContentGapsSectionProps {
  /** The list, and the action that asks which absences matter. */
  readonly gaps: ContentGaps;
  /** Appends a section with this title to the note. */
  readonly onAddSection: (topic: string) => Promise<void>;
  /** Appends a task to the note. */
  readonly onAddTask: (topic: string) => Promise<void>;
  /** Topics already written into the note, this sitting. */
  readonly written: ReadonlySet<string>;
  /** The verdicts the user has given, and the way to give one (`ADR-0074`). */
  readonly feedback: SuggestionFeedback;
  /** The note this comparison is about, so a verdict is only about this note. */
  readonly target: string;
}

/**
 * The sections this note's siblings have and it does not (`F-IA-005` US3).
 *
 * The comparison is with **the user's own other writing** on the same subject —
 * the documents that share a tag with this one — because that is the only
 * knowledge graph this product has, and it is the one whose opinion a writer can
 * argue with. A missing heading is not a verdict: the rule says "two of your
 * other notes have this and this one does not", and the agent says whether that
 * matters and what the section should be *called*.
 *
 * The section only appears when the rule found something — a note with no
 * siblings, or whose siblings agree with it, has nothing to show, and an empty
 * invitation to a suggestion would be furniture. Once the agent has answered,
 * "it looked and none of these are needed" is shown as the answer it is, because
 * a section that vanished after a question was asked would read as a bug.
 *
 * @param props - Component props.
 * @returns The rendered section.
 */
const ContentGapsSection = ({
  gaps,
  onAddSection,
  onAddTask,
  written,
  feedback,
  target,
}: ContentGapsSectionProps) => {
  /*
   * Zero means this workspace does not want to hear about missing sections
   * (`F-IA-005` AC32): the surface is not drawn, and nothing is asked.
   */
  const limit = useInsightLimit('gaps');
  if (limit === 0) {
    return null;
  }
  const saidNo = feedback.last?.key.surface === 'content-gaps';
  if (gaps.isEmpty && !gaps.isPicked && !saidNo) {
    return null;
  }

  return (
    <section
      aria-label="可能缺的一节"
      data-content-surface="content-gaps"
      className={`${PAGE_SECTION_CLASS} mt-10`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
            <Puzzle size={14} />
            可能缺的一节
          </h2>
          <p className="mt-1 text-label text-text-disabled">
            同主题的别的记录里有、这篇没有的小节。是漏了还是不需要，你说了算。
          </p>
        </div>
        <button
          type="button"
          disabled={gaps.isAsking}
          onClick={() => {
            void gaps.ask();
          }}
          className={`${PAGE_ACTION_CLASS} shrink-0`}
        >
          {gaps.isAsking ? '正在比…' : gaps.isPicked ? '再比一次' : '让 agent 看一看'}
        </button>
      </div>

      {gaps.error !== null && (
        <p role="alert" className="mt-2 text-small text-functional-error">
          {gaps.error}
        </p>
      )}

      {gaps.isPicked && (
        <p className="mt-2 text-label text-text-disabled">
          {gaps.agent === null || gaps.agent === ''
            ? `挑出 ${gaps.items.length} 处`
            : `由 ${gaps.agent} 挑出 ${gaps.items.length} 处`}
          {/*
            A judgement is dated (`ADR-0166`, `ADR-0174`): it outlives the page
            now, and the note it is about keeps being written in.
          */}
          {gaps.judgedAt === null
            ? ''
            : ` · ${formatJournalDay(toLocalDay(new Date(gaps.judgedAt)))} 比的`}
        </p>
      )}

      {gaps.isEmpty ? (
        <p className="mt-3 text-small text-text-secondary">
          {gaps.isPicked
            ? '它比了一遍，觉得这些小节你这篇不需要。'
            : '这一处你已经标过不相关，不会再比了。'}
        </p>
      ) : (
        <ul className={`mt-4 ${PAGE_LEDGER_CLASS}`}>
          {gaps.items.map((item) => (
            <li
              key={item.gap.title}
              className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-3`}
            >
              {item.topic !== null && item.why !== '' && (
                <p className="mb-1 text-label text-text-secondary">{item.why}</p>
              )}
              <p className="text-small text-text-primary">
                {item.topic ?? `「${item.gap.title}」`}
              </p>
              <p className="mt-0.5 text-label text-text-disabled">
                你别的 {item.gap.evidence.length} 篇里有「{item.gap.title}」：
              </p>
              {/*
                One line per document: which of my own notes says this is half
                of what makes the comparison checkable.
              */}
              <ul className="mt-0.5 space-y-0.5">
                {item.gap.evidence
                  .slice(0, EVIDENCE_SHOWN)
                  .map((entry) => ({
                    title: entry.document.title,
                    line: proseOf(entry.lines.join(' ')).slice(0, 60),
                  }))
                  .filter((entry) => entry.line !== '')
                  .map((entry) => (
                    <li key={entry.title} className="truncate text-label text-text-disabled">
                      · {entry.title}：{entry.line}
                    </li>
                  ))}
              </ul>
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  disabled={item.topic === null || written.has(item.topic)}
                  onClick={() => {
                    if (item.topic !== null) {
                      void onAddSection(item.topic);
                    }
                  }}
                  className="rounded-control bg-quiet-surface px-3 py-1 text-small text-text-secondary transition-colors hover:bg-panel-surface hover:text-text-primary disabled:opacity-60"
                >
                  {item.topic !== null && written.has(item.topic) ? '已加进这篇' : '加一节'}
                </button>
                <button
                  type="button"
                  disabled={item.topic === null || written.has(item.topic)}
                  onClick={() => {
                    if (item.topic !== null) {
                      void onAddTask(item.topic);
                    }
                  }}
                  className="rounded-control bg-quiet-surface px-3 py-1 text-small text-text-secondary transition-colors hover:bg-panel-surface hover:text-text-primary disabled:opacity-60"
                >
                  记成待办
                </button>
                {item.topic === null && (
                  <span className="text-label text-text-disabled">
                    还没问过 agent——先问一句，它会给这个缺口一个能写的题目。
                  </span>
                )}
                <RejectSuggestionButton
                  surface="content-gaps"
                  target={target}
                  subject={item.gap.title}
                  label={item.gap.title}
                  feedback={feedback}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <RejectedNotice surface="content-gaps" feedback={feedback} />
    </section>
  );
};

export default ContentGapsSection;
