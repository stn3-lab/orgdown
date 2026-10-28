import { useState } from 'react';
import Modal from '@/shared/components/Modal';

interface RenameTagDialogProps {
  /** Tag being renamed, or `null` when the dialog is closed. */
  readonly tag: string | null;
  /** Dismisses the dialog. */
  readonly onClose: () => void;
  /** Called with the new name, once the user confirms. */
  readonly onRename: (from: string, to: string) => void;
}

/**
 * Renaming a tag (`F-OE-010`).
 *
 * A tag is not stored anywhere: it is a word in the files. Renaming one is
 * therefore a write to every file that carries it, which is exactly why the
 * dialog says so before it happens — and why the write is one undo step
 * (`ADR-0016`).
 *
 * @param props - Component props.
 * @returns The rendered dialog, or nothing when closed.
 */
const RenameTagDialog = ({ tag, onClose, onRename }: RenameTagDialogProps) => {
  const [draft, setDraft] = useState(tag ?? '');
  const next = draft.trim();

  return (
    <Modal open={tag !== null} title="重命名标签" onClose={onClose}>
      <h2 className="text-h2-d font-semibold tracking-tight text-text-primary">重命名标签</h2>
      <p className="mt-1 text-small text-text-secondary">
        标签不是存在某处的东西，而是文件里的一个词：改名会改写
        <strong className="font-medium">所有</strong>提到它的文件（
        <code>#{tag}</code> 以及它命名空间下的 <code>#{tag}/…</code>）。这些改动算
        <strong className="font-medium">一步</strong>，一次撤销就能全部退回。
      </p>

      <label className="mt-4 block text-label font-medium text-text-secondary" htmlFor="tag-name">
        新的名字
      </label>
      <input
        id="tag-name"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        aria-label="新的标签名"
        className="mt-1 w-full rounded-control bg-bg-ui px-3 py-2 text-small text-text-primary outline-none placeholder:text-text-disabled"
      />

      <div className="mt-6 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center rounded-[8px] px-4 text-ui text-text-secondary transition-colors hover:bg-bg-ui"
        >
          取消
        </button>
        <button
          type="button"
          disabled={next === '' || next === tag}
          onClick={() => {
            if (tag !== null && next !== '') {
              onRename(tag, next);
            }
          }}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
        >
          改写
        </button>
      </div>
    </Modal>
  );
};

export default RenameTagDialog;
