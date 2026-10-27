import { Download } from 'lucide-react';
import OverflowMenu from '@/shared/components/OverflowMenu';

interface ExportMenuProps {
  /** Downloads the current view as Markdown. */
  readonly onMarkdown: () => void;
  /** Downloads the current view as a standalone HTML document. */
  readonly onHtml: () => void;
  /** Downloads the current view as one EPUB, a chapter per day (`ADR-0154`). */
  readonly onBook: () => void;
  /** Opens the print dialog, which is how a PDF is produced. */
  readonly onPdf: () => void;
  /** Surface classes for the toolbar trigger. */
  readonly triggerClassName?: string | undefined;
}

/**
 * The export menu (`F-OI-001`).
 *
 * One button, three formats: the header stays a header, and the choice is made
 * where the action is. Every entry is also a registered command, so the palette
 * finds them by name.
 *
 * @param props - Component props.
 * @returns The rendered menu.
 */
const ExportMenu = ({
  onMarkdown,
  onHtml,
  onBook,
  onPdf,
  triggerClassName,
}: ExportMenuProps) => (
  <OverflowMenu
    label="导出"
    icon={<Download size={16} />}
    triggerClassName={triggerClassName}
    items={[
      { id: 'markdown', label: 'Markdown（.md）', onSelect: onMarkdown },
      { id: 'html', label: 'HTML（.html）', onSelect: onHtml },
      /*
       * A book, not a document: what a person keeps a journal *for* is reading
       * it back one day, and a folder of Markdown is not that (`F-OI-001`
       * US-OI-001.2).
       */
      { id: 'book', label: '日记（一本 EPUB）', onSelect: onBook },
      { id: 'pdf', label: 'PDF（打印 / 另存为）', onSelect: onPdf },
    ]}
  />
);

export default ExportMenu;
