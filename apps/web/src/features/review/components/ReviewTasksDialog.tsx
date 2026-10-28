import { useEffect, useState } from 'react';
import Modal from '@/shared/components/Modal';

interface ReviewTasksDialogProps {
  /** Whether the dialog is on screen. */
  readonly open: boolean;
  /** Lines the review suggested, in the order they were written. */
  readonly candidates: readonly string[];
  /** Closes without writing. */
  readonly onClose: () => void;
  /** Writes the chosen lines as tasks. */
  readonly onCreate: (lines: readonly string[]) => void;
}

/**
 * Turning a review's suggestions into work (`F-LR-003` US3.3).
 *
 * A review ends with lines somebody intends to act on, and until now the only
 * place they could go was a note — where they are prose again, and where the
 * task list cannot see them. Each chosen line becomes one `- [ ] …` entry in
 * today's record, which *is* the sync (`ADR-0002`): the task list derives its
 * tasks from the files, so a line written that way is in 待办 the moment it
 * lands.
 *
 * Everything is checkable and editable before anything is written, because the
 * agent's wording is a suggestion: "把排期写进模板" is the user's sentence to
 * finish, not the model's to own.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const ReviewTasksDialog = ({ open, candidates, onClose, onCreate }: ReviewTasksDialogProps) => {
  const [rows, setRows] = useState<readonly { readonly chosen: boolean; readonly text: string }[]>(
    [],
  );

  // A fresh set of candidates each time it opens: the answer may have changed,
  // and half-remembered edits from a previous review would be worse than none.
  useEffect(() => {
    if (open) {
      setRows(candidates.map((text) => ({ chosen: true, text })));
    }
  }, [open, candidates]);

  const chosen = rows.filter((row) => row.chosen && row.text.trim() !== '');

  return (
    <Modal open={open} title="变成待办" onClose={onClose}>
      <h2 className="text-h2-d font-semibold tracking-tight text-text-primary">变成待办</h2>
      <p className="mt-2 text-small text-text-secondary">
        勾选的每一行会写成<strong className="font-medium text-text-primary">今天的一条记录</strong>
        （<code className="rounded-[3px] bg-bg-ui px-1 font-mono">- [ ] …</code>），待办里立刻就能看到它——
        不需要在两边同步，任务本来就是从文件里读出来的。
      </p>

      <ul className="mt-4 space-y-2">
        {rows.map((row, index) => (
          <li key={index} className="flex items-center gap-2">
            <input
              type="checkbox"
              aria-label={`把它变成待办：${row.text}`}
              checked={row.chosen}
              onChange={(event) => {
                setRows((current) =>
                  current.map((entry, at) =>
                    at === index ? { ...entry, chosen: event.target.checked } : entry,
                  ),
                );
              }}
              className="h-4 w-4 shrink-0 accent-brand-primary"
            />
            <input
              value={row.text}
              aria-label={`待办内容：${index + 1}`}
              onChange={(event) => {
                setRows((current) =>
                  current.map((entry, at) =>
                    at === index ? { ...entry, text: event.target.value } : entry,
                  ),
                );
              }}
              className="min-w-0 flex-1 rounded-control border border-border-subtle bg-transparent px-2.5 py-1.5 text-small text-text-primary outline-none"
            />
          </li>
        ))}
      </ul>

      <div className="mt-5 flex items-center gap-2">
        <button
          type="button"
          disabled={chosen.length === 0}
          onClick={() => {
            onCreate(chosen.map((row) => row.text.trim()));
          }}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
        >
          {chosen.length === 0 ? '写进今天的记录' : `写进今天的记录（${chosen.length} 件）`}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="rounded-full px-3 py-1 text-label text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          取消
        </button>
      </div>
    </Modal>
  );
};

export default ReviewTasksDialog;
