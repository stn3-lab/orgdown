import type { ReactNode } from 'react';

interface DocumentMarginPanelProps {
  /** One continuous stream of reference cards. */
  readonly evidence: ReactNode;
}

/**
 * The document's evidence margin.
 *
 * References and future comments share one stream. Document information stays
 * in the writing surface as editable Org source (`ADR-0330`). The anchor colour
 * on each card, not a section header, says what kind of evidence the reader is
 * looking at.
 *
 * @param props - Component props.
 * @returns The evidence margin.
 */
const DocumentMarginPanel = ({ evidence }: DocumentMarginPanelProps) => (
  <aside
    aria-label="文稿侧栏"
    data-document-sidebar
    data-document-sidebar-mode="evidence"
    className="flex h-full min-h-0 w-full flex-col"
  >
    <div
      data-document-sidebar-content
      data-evidence-stream
      className="flex min-h-0 flex-1 flex-col overflow-visible"
    >
      {evidence}
    </div>
  </aside>
);

export default DocumentMarginPanel;
