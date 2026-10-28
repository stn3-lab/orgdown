import { Sparkles } from 'lucide-react';
import type { TagGroupProposal } from '../model/tag-groups';
import {
  PAGE_ACTION_CLASS,
  PAGE_LEDGER_CLASS,
  PAGE_LEDGER_ROW_CLASS,
  PAGE_SECTION_CLASS,
} from '@/shared/components/layouts/PageFrame';

interface TagGroupsSectionProps {
  /** What the agent proposed, or `null` before anybody asked. */
  readonly proposals: readonly TagGroupProposal[] | null;
  readonly isAsking: boolean;
  /** Whether there are enough flat tags for the question to mean anything. */
  readonly canAsk: boolean;
  /** Which agent answered, or `null`. */
  readonly agent: string | null;
  /** Why the last ask failed, or `null`. */
  readonly error: string | null;
  readonly onAsk: () => void;
  /** Applies one group: the program writes it, one action, one undo. */
  readonly onApply: (proposal: TagGroupProposal) => void;
}

/**
 * The agent's answer about the vocabulary (`F-IA-002` US5, `ADR-0087`).
 *
 * The section is quiet until it is asked: the vocabulary above it is the user's
 * own words, and a page that opens with suggestions about how they should be
 * organising them is a page that argues. What it shows when asked is one card per
 * group — the name the agent would give it, the tags that would move, the reason —
 * and nothing happens until a card is accepted.
 *
 * @param props - Component props.
 * @returns The rendered section.
 */
const TagGroupsSection = ({
  proposals,
  isAsking,
  canAsk,
  agent,
  error,
  onAsk,
  onApply,
}: TagGroupsSectionProps) => (
  <section
    className={`${PAGE_SECTION_CLASS} mt-8`}
    aria-label="层级建议"
    data-content-surface="tag-groups"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-label font-semibold text-text-secondary">还没有归类的标签</h2>
        <p className="mt-1 text-label text-text-disabled">
          让本地 agent 看一看这些平铺的标签，提几个可以归到一起的顶名。
          <strong>什么都没有写入</strong>，直到你点「就这样」。
        </p>
      </div>
      {canAsk && (
        <button
          type="button"
          disabled={isAsking}
          onClick={onAsk}
          className={`${PAGE_ACTION_CLASS} shrink-0`}
        >
          <Sparkles size={14} aria-hidden="true" />
          {isAsking ? '正在看…' : '提一提层级'}
        </button>
      )}
    </div>

    {error !== null && <p className="mt-2 px-1 text-label text-text-secondary">{error}</p>}

    {proposals !== null && proposals.length === 0 && (
      <p className="mt-3 border-b border-border-subtle py-3 text-small text-text-disabled">
        这一眼没看出哪几个是一类——那就先这样，标签是你自己的说法。
      </p>
    )}

    {proposals !== null && proposals.length > 0 && (
      <>
        <ul className={`mt-4 ${PAGE_LEDGER_CLASS}`}>
          {proposals.map((proposal) => (
            <li
              key={proposal.name}
              className={`${PAGE_LEDGER_ROW_CLASS} px-1 py-3`}
            >
              <p className="text-small text-text-primary">
                <code className="rounded-[3px] bg-panel-strong px-1">#{proposal.name}</code>
                <span className="ml-2 text-text-disabled">
                  ← {proposal.tags.map((tag) => `#${tag}`).join('、')}
                </span>
              </p>
              {proposal.why !== '' && (
                <p className="mt-1 text-label text-text-secondary">{proposal.why}</p>
              )}
              <div className="mt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onApply(proposal)}
                  className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white"
                >
                  就这样
                </button>
                <span className="text-label text-text-disabled">
                  {proposal.tags.length} 个标签会被改名（一次 Cmd+Z 退回）
                </span>
              </div>
            </li>
          ))}
        </ul>
        {agent !== null && (
          <p className="mt-2 px-1 text-label text-text-disabled">由 {agent} 提的。</p>
        )}
      </>
    )}
  </section>
);

export default TagGroupsSection;
