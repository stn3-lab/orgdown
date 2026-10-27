import { History } from 'lucide-react';
import { Link } from 'react-router-dom';
import { proseOf } from '@/shared/lib/text/words';
import { useInsightLimit } from '@/shared/hooks/use-insight-limit';
import type { DocumentMaterial } from '@/entities/journal-entry/api/journal-repository';
import RejectSuggestionButton from '@/features/suggestion-feedback/components/RejectSuggestionButton';
import RejectedNotice from '@/features/suggestion-feedback/components/RejectedNotice';
import type { SuggestionFeedback } from '@/features/suggestion-feedback/hooks/use-suggestion-feedback';
import type { OldKnowledgeList } from '../hooks/use-old-knowledge';
import {
  PAGE_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';

interface OldKnowledgeSectionProps {
  /** The list, and the action that asks which of it still counts. */
  readonly old: OldKnowledgeList;
  /** Puts a reference to one of them into the note being written. */
  readonly onCite: (document: DocumentMaterial) => Promise<void>;
  /** Documents already cited in this sitting, so the button can say so. */
  readonly cited: ReadonlySet<string>;
  /** The verdicts the user has given, and the way to give one (`ADR-0074`). */
  readonly feedback: SuggestionFeedback;
  /** The note this list is about, so a verdict is only about this note. */
  readonly target: string;
}

/**
 * What this note's author has done before (`F-IA-005` US4).
 *
 * The candidates are the user's own connections — a shared tag, a shared
 * reference — and they are all old: two months or more, because a note from last
 * month is still part of what they are doing. The agent is asked only which of
 * them this new piece of work needs, and what connects them; the graph already
 * said why they are on the list.
 *
 * The row's second action is the one the other two lists do not have: **引到正文**,
 * which writes a reference into the note. It is the whole point of the user
 * story — the old note is not interesting, *using* it is — and it goes through
 * the ordinary undoable edit, so it costs one `Cmd+Z` to take back.
 *
 * @param props - Component props.
 * @returns The rendered section.
 */
const OldKnowledgeSection = ({
  old,
  onCite,
  cited,
  feedback,
  target,
}: OldKnowledgeSectionProps) => {
  /* Zero means this workspace does not want this kind (`F-IA-005` AC32). */
  if (useInsightLimit('oldKnowledge') === 0) {
    return null;
  }

  return (
  <section
    aria-label="旧知识"
    data-content-surface="old-knowledge"
    className={`${PAGE_SECTION_CLASS} mt-10`}
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-1.5 text-label font-semibold text-text-secondary">
          <History size={14} />
          旧知识
        </h2>
        <p className="mt-1 px-0 text-label text-text-disabled">
          从前写过、和这篇有共同标签或引用的记录，都在两个月以前——当年那件事，也许现在用得上。
        </p>
      </div>
      <button
        type="button"
        disabled={old.isAsking || old.isEmpty}
        onClick={() => {
          void old.ask();
        }}
        className={`${PAGE_ACTION_CLASS} shrink-0`}
      >
        {old.isAsking ? '正在翻…' : old.isPicked ? '再翻一次' : '让 agent 挑一挑'}
      </button>
    </div>

    {old.error !== null && (
      <p role="alert" className="mt-2 text-small text-functional-error">
        {old.error}
      </p>
    )}

    {old.isPicked && !old.isEmpty && (
      <p className="mt-2 text-label text-text-disabled">
        {old.agent === null || old.agent === ''
          ? `挑出 ${old.items.length} 条`
          : `由 ${old.agent} 挑出 ${old.items.length} 条`}
      </p>
    )}

    {old.isEmpty ? (
      <p className="mt-3 text-small text-text-secondary">
        {feedback.last?.key.surface === 'old-knowledge'
          ? '标过不相关的那几条不会再出现。'
          : cited.size > 0
          ? // Saying "there is nothing old" right after citing one would be a
            // lie the user can see through: the reason it is gone is that this
            // note now points at it.
            '引到正文的那几条，这篇现在已经指着它们了。'
            : old.isPicked
              ? '它翻了一遍，觉得这次用不上从前那些。'
              : '还没有够旧的、又和这篇有共同标签或引用的记录。'}
      </p>
    ) : (
      <ul className={`mt-4 ${PAGE_LEDGER_CLASS}`}>
        {old.items.map((item) => (
          <li
            key={item.knowledge.document.key}
            className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-3`}
          >
            {item.why !== '' && (
              <p className="mb-1 text-label text-text-secondary">{item.why}</p>
            )}
            <div className="flex items-center justify-between gap-2">
              <Link
                to={hrefFor(item.knowledge.document)}
                className="min-w-0 flex-1 transition-colors hover:text-text-primary"
              >
                <span className="block truncate text-small text-text-primary">
                  {item.knowledge.document.title}
                </span>
                <span className="mt-0.5 block truncate text-label text-text-disabled">
                  {item.knowledge.ageDays} 天前 · {item.knowledge.reason}
                </span>
                <span className="mt-0.5 block truncate text-label text-text-disabled">
                  {proseOf(item.knowledge.document.snippet)}
                </span>
              </Link>
              <button
                type="button"
                disabled={cited.has(item.knowledge.document.key)}
                onClick={() => {
                  void onCite(item.knowledge.document);
                }}
                className="shrink-0 rounded-control bg-quiet-surface px-3 py-1 text-small text-text-secondary transition-colors hover:bg-panel-surface hover:text-text-primary disabled:opacity-60"
              >
                {cited.has(item.knowledge.document.key) ? '已引到正文' : '引到正文'}
              </button>
              {/*
                AC26's "do not recommend this in this kind of situation", with
                "this kind of situation" being *this note* (`ADR-0074`).
              */}
              <RejectSuggestionButton
                surface="old-knowledge"
                target={target}
                subject={item.knowledge.document.key}
                label={item.knowledge.document.title}
                feedback={feedback}
              />
            </div>
          </li>
        ))}
      </ul>
    )}
    <RejectedNotice surface="old-knowledge" feedback={feedback} />
  </section>
  );
};

/**
 * Where an old document opens: the same two addresses every other surface uses.
 *
 * @param document - One old document.
 * @returns The path.
 */
const hrefFor = (document: DocumentMaterial): string =>
  document.kind === 'note'
    ? `/notes/${encodeURIComponent(document.id)}`
    : `/timeline?entry=${encodeURIComponent(document.id)}`;

export default OldKnowledgeSection;
