import { Sparkles } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import DocumentEditReview from './DocumentEditReview';
import type { DocumentEdit } from '../use-document-edit';
import { PAGE_SECTION_CLASS } from '@/shared/components/layouts/PageFrame';
import { isImeComposing } from '@/shared/lib/dom/ime';

interface DocumentEditPanelProps {
  /** The pass over this document. */
  readonly edit: DocumentEdit;
  /** Whether the workspace can be written to at all. */
  readonly disabled?: boolean;
  /**
   * What the panel is called, and what it asks for.
   *
   * The pass is the same wherever it is used — ask, compare, take what you want —
   * but the words are not: the note page asks the agent to *change* what is
   * there, and a workbench asks it to *compose* a deliverable out of its
   * materials (`ADR-0130`). Defaults are the note page's.
   */
  readonly title?: string;
  readonly hint?: string;
  /** Hides the panel. */
  readonly onClose: () => void;
}

/**
 * Agent mode: one instruction, then a review of what it would change
 * (`F-IA-007` US-IA-007-006).
 *
 * The review is the feature. A whole rewritten document is not something a
 * person agrees to in one click, so the change is shown where it is, one stretch
 * at a time, and the ones not wanted are turned off. Everything is accepted to
 * begin with, because the instruction was the user's own.
 *
 * @param props - Component props.
 * @returns The rendered panel.
 */
const DocumentEditPanel = ({
  edit,
  disabled = false,
  title = '让 agent 改一遍',
  hint = '说清要改什么（例如"把所有三级标题提升为二级标题"），改完你可以逐处决定要不要。',
  onClose,
}: DocumentEditPanelProps) => {
  const [instruction, setInstruction] = useState('');
  const hasProposal = edit.segments.length > 0;

  const ask = (): void => {
    if (instruction.trim() === '' || edit.isAsking) {
      return;
    }
    edit.ask(instruction);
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
    <section
      aria-label={title}
      className={`${PAGE_SECTION_CLASS} mt-8`}
    >
      <header className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-h3-d font-semibold text-text-primary">
            <Sparkles aria-hidden="true" size={16} strokeWidth={1.6} />
            {title}
          </h2>
          <p className="mt-1 text-small text-text-secondary">
            {hint}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-full px-2 py-1 text-label text-text-secondary hover:bg-bg-ui hover:text-text-primary"
        >
          关闭
        </button>
      </header>

      <textarea
        value={instruction}
        onChange={(event) => setInstruction(event.target.value)}
        onKeyDown={handleKeyDown}
        rows={2}
        disabled={disabled}
        aria-label="修改要求"
        placeholder="例如：把所有三级标题提升为二级标题，列表项改成动词开头"
        className="font-content mt-3 w-full resize-y border-b border-border-toolbar bg-transparent px-1 py-2 text-body text-text-primary outline-none focus:border-brand-primary"
      />

      <div className="mt-3 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={disabled || edit.isAsking || instruction.trim() === ''}
          onClick={ask}
          className="inline-flex h-8 items-center justify-center rounded-[8px] bg-brand-primary px-4 text-ui font-medium text-white disabled:opacity-50"
        >
          {edit.isAsking ? '正在改…' : hasProposal ? '再改一遍' : '开始'}
        </button>
      </div>

      <DocumentEditReview edit={edit} />
    </section>
  );
};

export default DocumentEditPanel;
