import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Modal from '@/shared/components/Modal';
import type { ConsolidatedNote } from '../model/consolidate-note';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface ConsolidateDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** How many entries were chosen, so the box can say what it is working on. */
  readonly count: number;
  /** Whether the agent is working. */
  readonly isAsking: boolean;
  /** The note the agent proposed, or `null` before there is one. */
  readonly proposal: ConsolidatedNote | null;
  /** What the agent said instead of proposing, when it said something. */
  readonly note: string | null;
  /** How many sources the note will carry. */
  readonly sourceCount: number;
  /** Which agent answered (`AC-US1-10`). */
  readonly agent: string | null;
  /** Asks for a document, with the user's own instruction (possibly empty). */
  readonly onAsk: (instruction: string) => void;
  /** Keeps the proposed note. */
  readonly onSave: () => void;
  /** Dismisses without keeping anything. */
  readonly onClose: () => void;
}

/**
 * Turns several entries into one note (`F-IA-007` multi-block context).
 *
 * Two steps in one dialog, because they are one decision: ask for a document,
 * then read it before it becomes a file. The proposal is shown whole rather
 * than as a comparison — there is nothing to compare a new note against — and
 * what makes it honest is the source count underneath: the sources are written
 * from the entries that were actually sent, so a note cannot cite something it
 * never saw.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const ConsolidateDialog = ({
  open,
  count,
  isAsking,
  proposal,
  note,
  sourceCount,
  agent,
  onAsk,
  onSave,
  onClose,
}: ConsolidateDialogProps) => {
  const [instruction, setInstruction] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setInstruction('');
      inputRef.current?.focus();
    }
  }, [open]);

  const ask = (): void => {
    if (!isAsking) {
      onAsk(instruction);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (isImeComposing(event)) {
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      ask();
    }
  };

  return (
    <Modal open={open} title="整理成文稿" onClose={onClose}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-h3-d font-semibold text-text-primary">把这几条整理成一篇</h2>
        <span className="shrink-0 text-label tabular-nums text-text-disabled">{count} 条</span>
      </div>

      <label
        className="mt-4 block text-label font-medium text-text-secondary"
        htmlFor="consolidate-instruction"
      >
        整理要求（可选）
      </label>
      <textarea
        id="consolidate-instruction"
        ref={inputRef}
        value={instruction}
        onChange={(event) => setInstruction(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={2}
        aria-label="整理要求"
        placeholder="想按什么方式整理？"
        className="font-content mt-1.5 w-full resize-y rounded-[8px] border border-border-default bg-bg-subtle p-3 text-body text-text-primary outline-none focus:border-brand-primary"
      />

      {proposal !== null && (
        <div className="mt-4 max-h-72 overflow-y-auto rounded-control border border-border-subtle bg-bg-base p-3">
          <p className="text-small font-semibold text-text-primary">{proposal.title}</p>
          <pre className="font-content mt-2 whitespace-pre-wrap break-words text-small text-text-secondary">
            {proposal.body}
          </pre>
        </div>
      )}

      {note !== null && note !== '' && (
        /*
         * Shown with and without a proposal: an agent that merged two entries
         * usually says which ones and where it was unsure, and that is part of
         * what the user is agreeing to. With no proposal it is all there is.
         */
        <p className="mt-3 whitespace-pre-wrap text-small text-text-secondary">{note}</p>
      )}

      {proposal !== null && (
        <p className="mt-2 text-label text-text-disabled">
          会记下 {sourceCount} 条来源{agent === null || agent === '' ? '' : ` · 由 ${agent} 整理`}
        </p>
      )}

      <div className="mt-4 flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex h-8 items-center justify-center rounded-[8px] border border-border-default px-4 text-ui font-medium text-text-primary"
        >
          取消
        </button>
        <button
          type="button"
          disabled={isAsking}
          onClick={() => {
            if (proposal === null) {
              ask();
              return;
            }
            onSave();
          }}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-on-accent disabled:opacity-50"
        >
          {isAsking ? '正在整理…' : proposal === null ? '让 agent 整理' : '存成文稿'}
        </button>
      </div>
    </Modal>
  );
};

export default ConsolidateDialog;
