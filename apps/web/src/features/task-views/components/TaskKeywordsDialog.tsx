import { useEffect, useState } from 'react';
import Modal from '@/shared/components/Modal';
import {
  extractTasks,
  isTodoKeywordSet,
  keywordNameOf,
  readTodoKeywords,
  type TodoKeywordSet,
} from '@orgdown/orgdown-core';

interface TaskKeywordsDialogProps {
  /** Whether the dialog is on screen. */
  readonly open: boolean;
  /** The document whose declaration is being edited. */
  readonly body: string;
  /** Keeps the set the user chose. */
  readonly onSave: (keywords: TodoKeywordSet) => void;
  /** Closes without saving. */
  readonly onClose: () => void;
}

/** Words the user typed, in the order they typed them. */
const wordsOf = (text: string): readonly string[] =>
  text
    .split(/[\s,，、]+/u)
    .map((word) => word.trim())
    .filter((word) => word !== '');

/**
 * Edits the states a document declares (`F-TPM-001`, `ADR-0024`).
 *
 * The keywords are not a preference of this application: they are a line in the
 * file (`#+TODO:`), and everything that reads a task — the list, the board, the
 * highlighting — reads the declaration. So this dialog is a writer for that
 * line, and it says the two things a writer owes the person using it:
 *
 * * **what happens to the words already in the document.** A keyword that stops
 *   being declared is a heading Emacs stops counting, and the dialog counts them
 *   before writing rather than after.
 * * **what the order means.** The first open keyword is "not started", the
 *   second is "in progress", and anything after that is read as parked
 *   (`parkedKeywords`) — which is why the fields are ordered lists and not a
 *   bag of tags.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const TaskKeywordsDialog = ({ open, body, onSave, onClose }: TaskKeywordsDialogProps) => {
  const declared = readTodoKeywords(body);
  const [openDraft, setOpenDraft] = useState(declared.open.join(' '));
  const [doneDraft, setDoneDraft] = useState(declared.done.join(' '));

  /*
   * The fields follow the document rather than the session: reopening the dialog
   * shows what the file says now, not what was typed and abandoned last time.
   *
   * The dependencies are the two things that decide the answer — whether the
   * dialog is open, and which document it is about — and not the parsed set,
   * which is a new array on every render: watching that would reset the field
   * after every keystroke.
   */
  useEffect(() => {
    if (!open) {
      return;
    }
    const declaredNow = readTodoKeywords(body);
    setOpenDraft(declaredNow.open.join(' '));
    setDoneDraft(declaredNow.done.join(' '));
  }, [open, body]);

  const draft: TodoKeywordSet = { open: wordsOf(openDraft), done: wordsOf(doneDraft) };
  const usable = isTodoKeywordSet(draft);
  const openWords = wordsOf(openDraft);

  /*
   * The headings that would stop being tasks: they carry a keyword the document
   * no longer declares. Counted here so the user is told before the file changes,
   * not left to find out from an empty list.
   */
  const dropped = usable
    ? [
        ...new Set(
          extractTasks(body, declared)
            .map((task) => task.keyword)
            .filter((keyword): keyword is string => keyword !== null)
            .map(keywordNameOf)
            .filter(
              (keyword) => !draft.open.includes(keyword) && !draft.done.includes(keyword),
            ),
        ),
      ]
    : [];

  return (
    <Modal open={open} title="任务关键词" onClose={onClose}>
      <label className="block">
        <span className="text-label font-medium text-text-secondary">未完成（按顺序）</span>
        <input
          aria-label="未完成关键词"
          value={openDraft}
          onChange={(event) => setOpenDraft(event.target.value)}
          className="mt-1 w-full rounded-control border border-border-default bg-bg-subtle px-3 py-2 text-body text-text-primary outline-none focus:border-brand-primary"
        />
      </label>
      {openWords.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1" aria-label="未完成状态顺序">
          {openWords.map((word, index) => (
            <span
              key={`${word}-${String(index)}`}
              className="inline-flex items-center gap-1 rounded-full bg-bg-ui px-2 py-0.5 text-label text-text-secondary"
            >
              <span className="font-mono text-text-primary">{word}</span>
              <span className="text-text-disabled">
                {index === 0 ? '未开始' : index === 1 ? '进行中' : '搁置'}
              </span>
            </span>
          ))}
        </div>
      )}

      <label className="mt-4 block">
        <span className="text-label font-medium text-text-secondary">已完成</span>
        <input
          aria-label="已完成关键词"
          value={doneDraft}
          onChange={(event) => setDoneDraft(event.target.value)}
          className="mt-1 w-full rounded-control border border-border-default bg-bg-subtle px-3 py-2 text-body text-text-primary outline-none focus:border-brand-primary"
        />
      </label>

      {!usable && (
        <p role="alert" className="mt-2 text-small text-functional-error">
          至少要有一个未完成的关键词，而且每个词都要是一个词（不能带空格或括号），也不能重复。
        </p>
      )}

      {usable && dropped.length > 0 && (
        <p role="status" className="mt-2 text-small text-text-secondary">
          文件里还有标题在用 {dropped.join(' / ')}；保存之后它们就不是任务了，关键词本身留在标题上。
        </p>
      )}

      <div className="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center rounded-[8px] px-3 text-ui text-text-secondary transition-colors hover:bg-bg-ui hover:text-text-primary"
        >
          取消
        </button>
        <button
          type="button"
          disabled={!usable}
          onClick={() => {
            onSave(draft);
            onClose();
          }}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-on-accent disabled:opacity-50"
        >
          保存
        </button>
      </div>
    </Modal>
  );
};

export default TaskKeywordsDialog;
