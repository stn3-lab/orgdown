import { useState, type ReactNode } from 'react';
import { Info, Link2, ListTree } from 'lucide-react';

export type DocumentMarginMode = 'outline' | 'references' | 'info';

interface DocumentMarginPanelProps {
  /** The document's navigable sections. */
  readonly outline: ReactNode;
  /** The material cited by the document. */
  readonly references: ReactNode;
  /** How many references the current document has. */
  readonly referenceCount: number;
  /** The document's metadata and drawers. */
  readonly info?: ReactNode;
  /** How many metadata entries the document has. */
  readonly infoCount?: number;
  /** Controlled mode, when another surface has to open one reading. */
  readonly mode?: DocumentMarginMode;
  /** Called when the reader asks for another reading. */
  readonly onModeChange?: ((mode: DocumentMarginMode) => void) | undefined;
}

/**
 * The document's one margin, with the two readings it can show.
 *
 * The writing column never changes width when the reading changes. The outline
 * is the default because opening a document is asking to find one's place in
 * it; references take the same space when the reader asks what the document is
 * made from. Mount this with a document key so every newly opened note starts
 * on its outline.
 *
 * @param props - Component props.
 * @returns The switchable document margin.
 */
const DocumentMarginPanel = ({
  outline,
  references,
  referenceCount,
  info,
  infoCount = 0,
  mode: controlledMode,
  onModeChange,
}: DocumentMarginPanelProps) => {
  const [localMode, setLocalMode] = useState<DocumentMarginMode>('outline');
  const mode = controlledMode ?? localMode;
  const changeMode = (next: DocumentMarginMode) => {
    if (controlledMode === undefined) {
      setLocalMode(next);
    }
    onModeChange?.(next);
  };
  const tabClass = (active: boolean): string =>
    `flex h-7 flex-1 items-center justify-center gap-1.5 rounded-[8px] text-label transition-colors ${
      active
        ? 'bg-panel-surface font-medium text-text-primary shadow-sm'
        : 'text-text-secondary hover:bg-bg-ui hover:text-text-primary'
    }`;

  return (
    <aside
      aria-label="文稿侧栏"
      data-document-sidebar
      data-document-sidebar-mode={mode}
      className="flex h-full min-h-0 w-full flex-col"
    >
      <div
        role="tablist"
        aria-label="文稿侧栏"
        className="mb-3 flex h-8 shrink-0 items-center gap-1 rounded-[10px] bg-quiet-surface p-0.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'outline'}
          onClick={() => changeMode('outline')}
          className={tabClass(mode === 'outline')}
        >
          <ListTree size={13} strokeWidth={1.6} aria-hidden="true" />
          大纲
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'references'}
          onClick={() => changeMode('references')}
          className={tabClass(mode === 'references')}
        >
          <Link2 size={13} strokeWidth={1.6} aria-hidden="true" />
          引用
          <span className="tabular-nums text-text-disabled">{referenceCount}</span>
        </button>
        {info !== undefined && (
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'info'}
            onClick={() => changeMode('info')}
            className={tabClass(mode === 'info')}
          >
            <Info size={13} strokeWidth={1.6} aria-hidden="true" />
            信息
            <span className="tabular-nums text-text-disabled">{infoCount}</span>
          </button>
        )}
      </div>

      <div
        role="tabpanel"
        aria-label={mode === 'outline' ? '大纲' : mode === 'references' ? '引用' : '信息'}
        data-document-sidebar-content
        className="min-h-0 flex-1 overflow-y-auto"
      >
        {mode === 'outline' ? outline : mode === 'references' ? references : info}
      </div>
    </aside>
  );
};

export default DocumentMarginPanel;
