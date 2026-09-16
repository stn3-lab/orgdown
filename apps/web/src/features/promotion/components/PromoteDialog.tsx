import { CalendarPlus, CheckSquare, NotebookPen } from 'lucide-react';
import Modal from '@/shared/components/Modal';

/** Where a promotion can send a record. */
export type PromotionTarget = 'task' | 'today' | 'note';

interface PromoteDialogProps {
  /** Whether the dialog is open. */
  readonly open: boolean;
  /** What is being promoted: the record's own line, or the selected one. */
  readonly title: string;
  /** Whether the text came from a selection rather than the whole record. */
  readonly fromSelection: boolean;
  /** Closes without promoting. */
  readonly onClose: () => void;
  /** Sends the record somewhere. */
  readonly onPromote: (target: PromotionTarget) => void;
}

/** One destination: what it is called, what it does, and its glyph. */
const DESTINATIONS: readonly {
  readonly target: PromotionTarget;
  readonly label: string;
  readonly hint: string;
  readonly icon: typeof CheckSquare;
}[] = [
  {
    target: 'task',
    label: '变成待办',
    hint: '在这条记录里加一行待办，日期与它一致',
    icon: CheckSquare,
  },
  {
    target: 'today',
    label: '加进今天',
    hint: '同上，并放进「我的一天」',
    icon: CalendarPlus,
  },
  {
    target: 'note',
    label: '整理成笔记',
    hint: '新建一篇笔记，正文里写出它来自哪条记录',
    icon: NotebookPen,
  },
];

/**
 * One word for the way out of the timeline (`F-CI-001` US4, `ADR-0032`).
 *
 * The three destinations used to be three verbs in three places — 转为笔记 on a
 * card, 整理成笔记 in the selection bar, and no way at all to make a task — which
 * made the same act look like three features. They are one act: a capture
 * becoming something to work on. Naming it once is what lets the user learn it
 * once.
 *
 * The dialog also says the thing that makes promotion safe: the record is not
 * consumed. Every destination adds; none of them edits what was written.
 *
 * @param props - Component props.
 * @returns The rendered dialog.
 */
const PromoteDialog = ({
  open,
  title,
  fromSelection,
  onClose,
  onPromote,
}: PromoteDialogProps) => (
  <Modal open={open} title="提升这条记录" onClose={onClose}>
    <div className="flex flex-col gap-3">
      <div className="rounded-card bg-bg-base px-3 py-2">
        <p className="text-label text-text-secondary">
          {fromSelection ? '用选中的这段' : '用这条记录'}
        </p>
        <p className="mt-0.5 truncate font-content text-body text-text-primary" title={title}>
          {title === '' ? '（这条记录是空的）' : title}
        </p>
      </div>

      <ul className="flex flex-col gap-1.5">
        {DESTINATIONS.map((destination) => (
          <li key={destination.target}>
            <button
              type="button"
              disabled={title === ''}
              onClick={() => onPromote(destination.target)}
              className="flex w-full items-start gap-3 rounded-card border border-border-subtle px-3 py-2.5 text-left transition-colors hover:bg-bg-ui disabled:opacity-40"
            >
              <destination.icon
                aria-hidden="true"
                size={18}
                strokeWidth={1.75}
                className="mt-0.5 shrink-0 text-text-secondary"
              />
              <span className="min-w-0">
                <span className="block text-small font-medium text-text-primary">
                  {destination.label}
                </span>
                <span className="mt-0.5 block text-label text-text-secondary">
                  {destination.hint}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      <p className="text-label text-text-disabled">
        提升不改动你写下的字：原来的记录留在时间线上，只是多了去处。
      </p>
    </div>
  </Modal>
);

export default PromoteDialog;
