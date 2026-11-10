import { X } from 'lucide-react';
import type { ReactNode } from 'react';

interface SheetHeaderProps {
  /** What the sheet is, in one word, above its name. */
  readonly eyebrow?: string | undefined;
  /** What the sheet is called. */
  readonly title: string;
  /** Puts the sheet away. */
  readonly onClose: () => void;
  /** Controls that belong beside the close button. */
  readonly children?: ReactNode;
}

/**
 * The head of a sheet (`ADR-0286`).
 *
 * Every overlay the prototype draws — capture, search, export, quick switch,
 * shortcuts — opens the same way: a quiet eyebrow, a name, and one way out in
 * the corner. A dialog that shows only a field has no visible title for a
 * reader who arrived by a chord and does not know what they are looking at;
 * the modal's `aria-label` says it to a screen reader and nothing to anyone
 * else.
 *
 * @param props - Component props.
 * @returns The rendered header.
 */
const SheetHeader = ({ eyebrow, title, onClose, children }: SheetHeaderProps) => (
  <header className="mb-4 flex items-start justify-between gap-4">
    <div className="min-w-0">
      {eyebrow !== undefined && <p className="text-caption text-text-disabled">{eyebrow}</p>}
      <h2 className="mt-0.5 truncate text-h3-d font-semibold tracking-tight text-text-primary">
        {title}
      </h2>
    </div>
    <div className="flex shrink-0 items-center gap-1">
      {children}
      <button
        type="button"
        aria-label="关闭"
        onClick={onClose}
        className="rounded-full p-1.5 text-text-disabled transition-colors hover:bg-bg-ui-hover hover:text-text-primary"
      >
        <X size={16} />
      </button>
    </div>
  </header>
);

export default SheetHeader;
