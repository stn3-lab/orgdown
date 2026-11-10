import { CalendarPlus, CheckSquare, Clock3, NotebookPen, X } from 'lucide-react';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import type { PromotionTarget } from './PromoteDialog';

interface CaptureNextStepProps {
  /** The entry the composer just wrote. */
  readonly entry: JournalEntryRef;
  /** Sends the capture to one of the promotion destinations. */
  readonly onPromote: (target: PromotionTarget) => void;
  /** Leaves the capture in the timeline and closes this hand-off. */
  readonly onDismiss: () => void;
}

/**
 * The small decision that follows a capture.
 *
 * The capture is already stored before this appears, so the row is a hand-off
 * rather than a form: the user can keep writing, take the thought somewhere
 * useful, or explicitly leave it in the timeline. It is session UI only; the
 * journal file remains the source of truth.
 *
 * @param props - Component props.
 * @returns The rendered hand-off row.
 */
const CaptureNextStep = ({ entry, onPromote, onDismiss }: CaptureNextStepProps) => {
  const title = entry.entry.content.split('\n').find((line) => line.trim() !== '')?.trim() ?? '';

  return (
    <section
      aria-label={title === '' ? '刚记下的记录' : `刚记下的记录：${title}`}
      className="mb-4 flex flex-wrap items-center gap-3 border-l-2 border-brand-primary py-2.5 pl-3"
    >
      <div className="min-w-0 flex-1">
        <p className="text-label font-medium text-brand-primary">已记进随记</p>
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPromote('note')}
          className="flex items-center gap-1.5 rounded-control bg-brand-primary px-2.5 py-1.5 text-label font-medium text-on-accent transition-opacity hover:opacity-90"
        >
          <NotebookPen size={14} strokeWidth={1.6} aria-hidden="true" />
          成文稿
        </button>
        <button
          type="button"
          onClick={() => onPromote('task')}
          className="flex items-center gap-1.5 rounded-control bg-bg-ui px-2.5 py-1.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
        >
          <CheckSquare size={14} strokeWidth={1.6} aria-hidden="true" />
          成待办
        </button>
        <button
          type="button"
          onClick={() => onPromote('today')}
          className="flex items-center gap-1.5 rounded-control bg-bg-ui px-2.5 py-1.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
        >
          <CalendarPlus size={14} strokeWidth={1.6} aria-hidden="true" />
          加进今天
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="flex items-center gap-1.5 rounded-control px-2.5 py-1.5 text-label text-text-secondary transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
        >
          <Clock3 size={14} strokeWidth={1.6} aria-hidden="true" />
          这次先留着
        </button>
        <button
          type="button"
          aria-label="关闭刚记下的记录"
          onClick={onDismiss}
          className="rounded-control p-1.5 text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
        >
          <X size={14} strokeWidth={1.6} />
        </button>
      </div>
    </section>
  );
};

export default CaptureNextStep;
