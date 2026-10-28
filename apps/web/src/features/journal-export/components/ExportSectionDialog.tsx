import { useMemo, useState } from 'react';
import { parseOrgDocument, subtreeAt, type OrgSubtree } from '@orgdown/orgdown-core';
import Modal from '@/shared/components/Modal';
import type { DocumentFormat } from '../model/export-document';

/*
 * Indentation per heading depth, written as whole class names: Tailwind builds
 * its stylesheet by reading the source, so a computed `pl-${n}` would produce
 * nothing at all.
 */
const INDENT: Readonly<Record<number, string>> = {
  1: 'pl-2',
  2: 'pl-6',
  3: 'pl-10',
  4: 'pl-14',
  5: 'pl-18',
  6: 'pl-22',
};

const FORMATS: readonly { readonly value: DocumentFormat; readonly label: string }[] = [
  { value: 'markdown', label: 'Markdown' },
  { value: 'html', label: 'HTML' },
  { value: 'docx', label: 'Word' },
  { value: 'epub', label: 'EPUB' },
];

interface ExportSectionDialogProps {
  /** Whether the dialog is visible. */
  readonly open: boolean;
  /** Dismisses the dialog. */
  readonly onClose: () => void;
  /** The note being read, body included. */
  readonly body: string;
  /** Called with the section the user picked, in the format they chose. */
  readonly onExport: (subtree: OrgSubtree, format: DocumentFormat) => void;
}

/**
 * Picking one section to export (`F-OI-001` US-OI-001.6).
 *
 * The spec describes "export the subtree under the cursor", which assumes there
 * is a cursor. On the reading surface there is none, and a note is often read
 * for a long time without being edited — so the sections are listed instead. It
 * is the same question ("which one?") asked in a way both surfaces can answer.
 *
 * @param props - Component props.
 * @returns The rendered dialog, or nothing when closed.
 */
const ExportSectionDialog = ({ open, onClose, body, onExport }: ExportSectionDialogProps) => {
  const [format, setFormat] = useState<DocumentFormat>('markdown');
  /*
   * Parsed once per body rather than on every render: this is the app's own
   * structure reader (ADR-0013), and a note is small but not free.
   */
  const headings = useMemo(() => parseOrgDocument(body).headings, [body]);

  return (
    <Modal open={open} title="导出某一节" onClose={onClose}>
      <h2 className="text-h2-d font-semibold tracking-tight text-text-primary">导出某一节</h2>
      <p className="mt-1 text-small text-text-secondary">
        选一节，它连同下面的内容一起成为一个独立文件；这一节的标题会成为文件的标题。
      </p>

      <div role="group" aria-label="导出格式" className="mt-4 flex gap-1 rounded-card bg-bg-ui p-1">
        {FORMATS.map((option) => {
          const isActive = option.value === format;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={isActive}
              onClick={() => setFormat(option.value)}
              className={`flex-1 rounded-control px-3 py-1.5 text-small transition-colors ${
                isActive
                  ? 'bg-bg-subtle font-medium text-text-primary shadow-card'
                  : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {headings.length === 0 ? (
        <p className="mt-4 text-small text-text-secondary">
          这篇文稿还没有标题行，没有可以单独导出的一节。写一行 <code>* 标题</code> 之后再来。
        </p>
      ) : (
        <ul className="mt-4 max-h-[50vh] space-y-0.5 overflow-y-auto">
          {headings.map((heading) => (
            <li key={heading.line}>
              <button
                type="button"
                onClick={() => {
                  const subtree = subtreeAt(body, heading.line);
                  if (subtree === null) {
                    return;
                  }
                  onExport(subtree, format);
                  onClose();
                }}
                className={`block w-full truncate rounded-control py-1.5 pr-3 text-left text-small text-text-primary transition-colors hover:bg-bg-ui ${
                  INDENT[heading.level] ?? 'pl-24'
                }`}
              >
                {heading.title === '' ? '（无标题）' : heading.title}
              </button>
            </li>
          ))}
        </ul>
      )}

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

export default ExportSectionDialog;
