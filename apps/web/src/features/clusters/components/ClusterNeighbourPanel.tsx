import type { ReactElement, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowUpRight, CornerUpLeft, Network, Plus, X } from 'lucide-react';
import OrgText from '@/shared/components/OrgText';
import { PAGE_PANEL_CLASS } from '@/shared/components/layouts/PageFrame';
import type { GatherCandidate } from '../model/cluster-gather';
import type { Neighbour } from '../model/cluster-neighbours';
import { takable } from '../model/cluster-neighbours';

interface ClusterNeighbourPanelProps {
  /**
   * The document whose references are open.
   *
   * `onCanvas` says whether it is one of the cards behind this panel, because
   * the panel can also be *following* a neighbour that is not on the board yet
   * (`ADR-0138`).
   */
  readonly node: { readonly title: string; readonly onCanvas: boolean };
  /** What that node's own text links to. */
  readonly outgoing: readonly Neighbour[];
  /** What links to it. */
  readonly incoming: readonly Neighbour[];
  /** Where a take would be written, in the words of the row (`「参考资料」`). */
  readonly target: string;
  /** Takes one document onto the board. */
  readonly onTake: (candidate: GatherCandidate) => void;
  /** Takes every document of one direction that is not on the board yet. */
  readonly onTakeAll: (candidates: readonly GatherCandidate[]) => void;
  /**
   * Walks the panel to one neighbour.
   *
   * One node at a time, in one panel: following a chain is how somebody reads a
   * graph, and a second panel per hop would be a stack of columns instead of a
   * way through the material (`ADR-0138`).
   */
  readonly onExpand: (candidate: GatherCandidate) => void;
  /** Goes back to the board, or `null` when the board is what is open. */
  readonly onBack: (() => void) | null;
  /** Whether a write is in flight. */
  readonly busy: boolean;
  /** Closes the panel. */
  readonly onClose: () => void;
  /** Draws the panel inside a host rail rather than as its own floating card. */
  readonly embedded?: boolean;
}

/**
 * The references a node has, unfolded beside the canvas (`ADR-0133`).
 *
 * A card on the workbench is a document, and an Org document says what it points
 * at — so the workbench can read that and offer it, without storing anything: a
 * neighbour is a row here until the user takes it, at which point it becomes a
 * reference in the **board**, and a card (`ADR-0132`).
 *
 * A panel rather than a taller card, for the reason the task list opens a panel
 * (`ADR-0124`): a list with the sentence each link is in needs a column, and a
 * card that grew to fit it would cover the cards under it.
 *
 * @param props - The node, its two directions, and the take.
 * @returns The panel.
 */
const ClusterNeighbourPanel = ({
  node,
  outgoing,
  incoming,
  target,
  onTake,
  onTakeAll,
  onExpand,
  onBack,
  busy,
  onClose,
  embedded = false,
}: ClusterNeighbourPanelProps) => {
  const group = (
    label: string,
    glyph: ReactNode,
    rows: readonly Neighbour[],
  ): ReactElement => {
    const candidates = takable(rows);
    return (
      <section aria-label={label} className="mt-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-label text-text-secondary">
            {glyph}
            {label}
            <span className="text-text-disabled">{rows.length}</span>
          </h3>
          {candidates.length > 1 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onTakeAll(candidates)}
              className="rounded-control px-1.5 py-0.5 text-label text-text-secondary transition-colors hover:text-text-primary disabled:text-text-disabled"
            >
              全部收到{target}
            </button>
          )}
        </div>

        {rows.length === 0 ? (
          <p className="mt-1 text-label text-text-disabled">
            {label === '它引用的' ? '这篇没有引用别的文档。' : '还没有别的文档引用它。'}
          </p>
        ) : (
          <ul className="mt-1 flex flex-col">
            {rows.map((row) => (
              <li
                key={row.candidate.key}
                className="flex items-start gap-2 border-b border-border-subtle py-1.5 last:border-b-0"
              >
                <span className="min-w-0 flex-1">
                  {/*
                    Marked for the window's one hover-preview layer (`ADR-0056`):
                    a row here is a link like every other link in the
                    application, and it gets the same card (`ADR-0138`).
                  */}
                  <Link
                    to={row.href}
                    data-org-link={row.reference}
                    className="block truncate text-small text-text-primary hover:underline"
                  >
                    {row.candidate.title}
                  </Link>
                  {row.context !== '' && (
                    /*
                     * Drawn by the reading surface, not printed as written: the
                     * sentence contains a link, and a link is written
                     * `[[target][label]]` (`ADR-0061`). With no handler it is
                     * drawn as its label, which is what a reader wants.
                     */
                    <span className="mt-0.5 block max-h-8 overflow-hidden text-label text-text-disabled">
                      <OrgText content={row.context} scale="small" />
                    </span>
                  )}
                </span>
                {row.onCanvas ? (
                  <span className="shrink-0 pt-0.5 text-label text-text-disabled">
                    已经收进资料
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onTake(row.candidate)}
                    className="shrink-0 rounded-control px-1.5 py-0.5 text-label text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
                  >
                    收到{target}
                  </button>
                )}
                {/*
                  The way onward. A row that is already a card can be followed
                  too — this does not put anything on the board, it only moves
                  what the panel is reading.
                */}
                <button
                  type="button"
                  aria-label={`展开「${row.candidate.title}」的引用`}
                  title="顺着这条看下去"
                  onClick={() => onExpand(row.candidate)}
                  className="shrink-0 rounded-control p-1 text-text-disabled transition-colors hover:text-text-primary"
                >
                  <Network size={12} strokeWidth={1.75} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  return (
    <aside
      aria-label="这条的引用"
      className={
        embedded
          ? 'min-h-0 overflow-y-auto border-l border-border-subtle bg-panel-surface/55 px-4 py-4'
          : `${PAGE_PANEL_CLASS} mt-3 px-3 py-2 lg:mt-0 lg:w-80 lg:shrink-0 lg:overflow-y-auto`
      }
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-label text-text-secondary">
          <Plus size={13} strokeWidth={1.75} aria-hidden="true" />
          <span className="truncate">{node.title} 的引用</span>
        </p>
        <span className="flex shrink-0 items-center gap-0.5">
          {onBack !== null && (
            <button
              type="button"
              onClick={onBack}
              title="回到画布"
              className="flex items-center gap-1 rounded-control px-1.5 py-0.5 text-label text-text-secondary transition-colors hover:text-text-primary"
            >
              <CornerUpLeft size={12} strokeWidth={1.75} aria-hidden="true" />
              回到画布
            </button>
          )}
          <button
            type="button"
            aria-label="收起"
            onClick={onClose}
            className="rounded-control p-1 text-text-disabled transition-colors hover:text-text-primary"
          >
            <X size={13} strokeWidth={1.75} aria-hidden="true" />
          </button>
        </span>
      </div>
      <p className="mt-1 text-label text-text-disabled">
        {node.onCanvas ? (
          <>
            它自己的 <code className="text-text-secondary">[[…]]</code> 都在这儿，收到哪里由你决定——
            收下就是往这篇文稿写一条引用。
          </>
        ) : (
          /*
           * Following a neighbour that is not a card yet is deliberately a
           * different sentence: nothing here is on the board, and reading a
           * document must never look like it put something on one.
           */
          <>这篇还没收进资料：你可以顺着看，也可以把它收到{target}。</>
        )}
      </p>
      {group('它引用的', <ArrowUpRight size={13} strokeWidth={1.75} aria-hidden="true" />, outgoing)}
      {group('引用它的', <ArrowDownLeft size={13} strokeWidth={1.75} aria-hidden="true" />, incoming)}
    </aside>
  );
};

export default ClusterNeighbourPanel;
