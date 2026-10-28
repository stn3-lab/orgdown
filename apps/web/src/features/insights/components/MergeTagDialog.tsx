import { useMemo, useState } from 'react';
import { foldForMatch } from '@orgdown/orgdown-index';
import Modal from '@/shared/components/Modal';

interface MergeTagDialogProps {
  /** Tag being merged away, or `null` when the dialog is closed. */
  readonly from: string | null;
  /** Every other tag in the workspace, with how many documents carry it. */
  readonly candidates: readonly { readonly name: string; readonly count: number }[];
  /** Dismisses the dialog. */
  readonly onClose: () => void;
  /** Called with the tag the first one should become. */
  readonly onMerge: (from: string, into: string) => void;
}

/**
 * Merging one tag into another (`F-OE-010`).
 *
 * Merging is a rename whose new name already exists: every `#工作` becomes
 * `#职业`, and the two vocables become one because the words that spelled them
 * are now the same. There is no alias table to keep and nothing to resolve
 * later, which is the whole reason this is offered as an action rather than as
 * a special case in the renamer (`ADR-0017`).
 *
 * @param props - Component props.
 * @returns The rendered dialog, or nothing when closed.
 */
const MergeTagDialog = ({ from, candidates, onClose, onMerge }: MergeTagDialogProps) => {
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    /*
     * Folded, like every other "find one by name" surface (`ADR-0171`,
     * `ADR-0179`): an input method leaves a space inside a Chinese word, and a
     * full-width colon is not the half-width one.
     */
    const needle = foldForMatch(query);
    return needle === ''
      ? candidates
      : candidates.filter((candidate) => foldForMatch(candidate.name).includes(needle));
  }, [candidates, query]);

  return (
    <Modal open={from !== null} title="合并标签" onClose={onClose}>
      <h2 className="text-h2-d font-semibold tracking-tight text-text-primary">合并标签</h2>
      <p className="mt-1 text-small text-text-secondary">
        选一个标签：<code>#{from}</code> 会被改写成它，从此两者是同一个标签。
        改名会改写所有提到它的文件，而这些改动算
        <strong className="font-medium">一步</strong>，一次撤销就能全部退回。
      </p>

      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        aria-label="搜索标签"
        placeholder="按名字筛选…"
        className="mt-4 w-full rounded-control bg-bg-ui px-3 py-2 text-small text-text-primary outline-none placeholder:text-text-disabled"
      />

      {matches.length === 0 && (
        <p className="mt-4 text-small text-text-disabled">没有别的标签可以并入。</p>
      )}

      <ul className="mt-2 max-h-[50vh] overflow-y-auto">
        {matches.map((candidate) => (
          <li key={candidate.name}>
            <button
              type="button"
              onClick={() => {
                if (from !== null) {
                  onMerge(from, candidate.name);
                }
              }}
              className="flex w-full items-baseline gap-3 rounded-control px-3 py-1.5 text-left text-small text-text-primary transition-colors hover:bg-bg-ui"
            >
              <span className="min-w-0 flex-1 truncate">#{candidate.name}</span>
              <span className="shrink-0 text-label tabular-nums text-text-disabled">
                {candidate.count} 处
              </span>
            </button>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white"
        >
          取消
        </button>
      </div>
    </Modal>
  );
};

export default MergeTagDialog;
