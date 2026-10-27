import { useEffect, useMemo, useRef } from 'react';
import OrgText from '@/shared/components/OrgText';
import type { CanvasMaterial } from './ClusterCanvas';
import AnnotationRail from './AnnotationRail';
import { annotationAnchors } from '../model/annotation-anchors';

interface AnnotationWorkspaceProps {
  /** Title of the main document. */
  readonly title: string;
  /** Org body of the main document. */
  readonly body: string;
  /** The materials held by this workbench. */
  readonly materials: readonly CanvasMaterial[];
  /** The material selected in either view. */
  readonly selected: string | null;
  /** Selects a material from a card or from a line in the document. */
  readonly onSelect: (key: string) => void;
}

/**
 * The workbench read as an annotated document.
 *
 * The left side is continuous writing, not another stack of cards. The right
 * side is a 275px annotation rail. Both sides derive from the same material
 * line numbers the canvas uses, so selecting a card here selects the same
 * subject when the view changes.
 */
const AnnotationWorkspace = ({
  title,
  body,
  materials,
  selected,
  onSelect,
}: AnnotationWorkspaceProps) => {
  const documentRef = useRef<HTMLDivElement>(null);
  const lineCount = useMemo(() => body.split('\n').length, [body]);
  const anchors = useMemo(
    () => annotationAnchors(materials, lineCount),
    [materials, lineCount],
  );
  const selectedPlacement =
    anchors.anchored.find((placement) => placement.material.key === selected) ?? null;
  const activatableLines = useMemo(() => new Set(anchors.byLine.keys()), [anchors.byLine]);

  useEffect(() => {
    if (selectedPlacement === null) {
      return;
    }
    const line = documentRef.current?.querySelector<HTMLElement>(
      `[data-org-line="${String(selectedPlacement.line)}"]`,
    );
    if (line !== null && line !== undefined && typeof line.scrollIntoView === 'function') {
      line.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }, [selectedPlacement]);

  const activateLine = (line: number): void => {
    const found = anchors.byLine.get(line)?.[0];
    if (found !== undefined) {
      onSelect(found.key);
    }
  };

  return (
    <section
      aria-label="引用工作区"
      data-workbench-view="annotations"
      data-workbench-layout="annotations"
      className="grid min-h-[38rem] grid-cols-1 gap-8 px-[var(--app-page-gutter)] pb-12 pt-4 lg:grid-cols-[minmax(0,1fr)_275px] lg:gap-[43px] lg:px-7 lg:pb-8 lg:pt-4"
    >
      <div className="min-w-0 px-0 lg:px-[9px]">
        <div className="mb-5 flex items-center gap-2 border-b border-border-subtle pb-3 text-[8.5px] uppercase tracking-[0.06em] text-text-disabled">
          <b className="font-semibold text-text-secondary">当前文稿</b>
          <span className="truncate">{title}</span>
          <span className="h-px flex-1 bg-border-subtle" aria-hidden="true" />
          <span>{anchors.anchored.length} 条引用</span>
        </div>
        <div ref={documentRef} data-annotation-document>
          <h1 className="mb-4 text-[28px] font-[620] leading-[1.28] tracking-[-0.04em] text-text-primary">
            {title}
          </h1>
          <article className="max-w-[680px] font-content text-[15px] leading-[1.83] tracking-[-0.012em] text-text-primary [&_[data-org-line]]:min-h-[1.83em]">
            <OrgText
              content={body}
              highlightLine={selectedPlacement?.line ?? undefined}
              onActivateLine={activateLine}
              activatableLines={activatableLines}
            />
          </article>
        </div>
      </div>

      <AnnotationRail anchors={anchors} selected={selected} onSelect={onSelect} />
    </section>
  );
};

export default AnnotationWorkspace;
