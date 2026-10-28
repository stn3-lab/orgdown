import { AlertCircle, ExternalLink, FileText, Image as ImageIcon, NotebookPen } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CanvasMaterial } from './ClusterCanvas';
import type {
  AnnotationAnchors,
  AnnotationPlacement,
} from '../model/annotation-anchors';

interface AnnotationRailProps {
  /** Materials grouped by their place in the main document. */
  readonly anchors: AnnotationAnchors<CanvasMaterial>;
  /** The selected material, shared with the canvas inspector. */
  readonly selected: string | null;
  /** Selects a material without navigating away. */
  readonly onSelect: (key: string) => void;
}

/**
 * The source text a material came from, without pretending every material is a
 * book. A note, timeline entry and picture are all workbench material.
 */
const sourceLabel = (material: CanvasMaterial): string => {
  if (material.missing) {
    return '来源已缺失';
  }
  if (material.kind === 'note') {
    return '文稿';
  }
  if (material.kind === 'journal') {
    return material.day === '' ? '随记' : `随记 · ${material.day}`;
  }
  return '图片资料';
};

const materialHref = (material: CanvasMaterial): string | null => {
  if (material.missing || material.kind === 'picture') {
    return null;
  }
  return material.kind === 'note'
    ? `/notes/${encodeURIComponent(material.id)}`
    : `/?entry=${encodeURIComponent(material.id)}`;
};

const MaterialGlyph = ({ material }: { readonly material: CanvasMaterial }) =>
  material.missing ? (
    <AlertCircle size={12} strokeWidth={1.6} aria-hidden="true" />
  ) : material.kind === 'note' ? (
    <NotebookPen size={12} strokeWidth={1.6} aria-hidden="true" />
  ) : material.kind === 'journal' ? (
    <FileText size={12} strokeWidth={1.6} aria-hidden="true" />
  ) : (
    <ImageIcon size={12} strokeWidth={1.6} aria-hidden="true" />
  );

const AnnotationCard = ({
  placement,
  selected,
  onSelect,
}: {
  readonly placement: AnnotationPlacement<CanvasMaterial>;
  readonly selected: boolean;
  readonly onSelect: (key: string) => void;
}) => {
  const { material, number } = placement;
  const href = materialHref(material);
  const citedAs = material.citedAs || material.title;

  return (
    <article
      data-annotation-key={material.key}
      data-selected={selected ? 'true' : undefined}
      className={`relative mb-3 rounded-[13px] border bg-panel-surface px-3 py-2.5 shadow-card backdrop-blur-xl transition-colors ${
        selected
          ? 'border-brand-primary/45 ring-2 ring-brand-primary/10'
          : 'border-border-panel hover:bg-panel-strong'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute left-[-27px] top-[22px] size-[5px] rounded-full border bg-bg-subtle ${
          selected ? 'border-brand-primary' : 'border-border-default'
        }`}
      />
      <span
        aria-hidden="true"
        className="absolute left-[-23px] top-[24px] w-[19px] border-t border-dashed border-border-default"
      />
      <button
        type="button"
        aria-label={`定位到资料「${citedAs}」`}
        aria-pressed={selected}
        onClick={() => {
          onSelect(material.key);
        }}
        className="block w-full text-left"
      >
        <span className="flex items-center gap-1.5 text-caption text-text-disabled">
          {number === null ? (
            <span className="rounded-[3px] bg-quiet-surface px-1.5 py-0.5">未定位</span>
          ) : (
            <span
              className={`grid size-4 place-items-center rounded-[3px] text-caption font-semibold tabular-nums ${
                selected
                  ? 'bg-brand-primary/15 text-brand-primary'
                  : 'bg-quiet-surface text-text-secondary'
              }`}
            >
              {number}
            </span>
          )}
          <span>{sourceLabel(material)}</span>
          <MaterialGlyph material={material} />
        </span>
        <span className="mt-2 block text-caption font-semibold leading-[1.45] text-text-primary">
          {citedAs}
        </span>
        {material.excerpt !== '' && (
          <span className="mt-1 line-clamp-2 block font-content text-caption italic leading-[1.55] text-text-secondary">
            {material.excerpt}
          </span>
        )}
      </button>
      <div className="mt-2 flex items-center gap-2 border-t border-border-subtle pt-2 text-caption text-text-disabled">
        <span className="min-w-0 flex-1 truncate">
          {material.usage?.label ??
            (material.section === null ? '尚未归入小节' : `归在「${material.section.title}」`)}
        </span>
        {href !== null && (
          <Link
            to={href}
            aria-label={`打开资料「${citedAs}」`}
            className="shrink-0 rounded-control p-0.5 transition-colors hover:text-text-primary"
          >
            <ExternalLink size={11} strokeWidth={1.6} aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
};

/**
 * The right side of the annotation view: the same materials the canvas draws,
 * attached to the lines where the main document mentions them.
 */
const AnnotationRail = ({ anchors, selected, onSelect }: AnnotationRailProps) => (
  <aside
    aria-label="资料引用"
    data-annotation-rail
    className="min-w-0 py-4 pl-1"
  >
    <div className="mb-3 flex items-center justify-between text-caption font-semibold uppercase tracking-[0.1em] text-text-secondary">
      <span className="flex items-center gap-1.5">
        <span className="size-1 rounded-full bg-accents-amber" aria-hidden="true" />
        资料引用 · {anchors.anchored.length}
      </span>
      <span className="font-normal tracking-normal text-text-disabled">随正文定位</span>
    </div>

    {anchors.anchored.map((placement) => (
      <AnnotationCard
        key={placement.material.key}
        placement={placement}
        selected={selected === placement.material.key}
        onSelect={onSelect}
      />
    ))}

    {anchors.anchored.length === 0 && (
      <p className="border-t border-border-subtle py-4 text-caption leading-[1.65] text-text-secondary">
        正文里还没有可定位的引用。在左侧文档中写一条
        <code className="mx-1 text-text-primary">[[…]]</code>
        引用，它就会成为这里的一张资料卡。
      </p>
    )}

    {anchors.unanchored.length > 0 && (
      <section aria-label="还没放到正文" className="mt-5 border-t border-border-subtle pt-3">
        <h2 className="text-caption font-semibold uppercase tracking-[0.1em] text-text-secondary">
          还没放到正文 · {anchors.unanchored.length}
        </h2>
        <p className="mt-1 text-caption leading-[1.55] text-text-disabled">
          索引记得这条资料，但正文里已经找不到它的那一行。这里不替你猜位置。
        </p>
        <div className="mt-3">
          {anchors.unanchored.map((placement) => (
            <AnnotationCard
              key={placement.material.key}
              placement={placement}
              selected={selected === placement.material.key}
              onSelect={onSelect}
            />
          ))}
        </div>
      </section>
    )}

    <div className="mt-4 flex items-center gap-2 text-caption text-text-disabled">
      <span>已定位 {anchors.anchored.length}</span>
      <span className="h-px flex-1 bg-border-subtle" aria-hidden="true" />
      <span>{anchors.unanchored.length === 0 ? '全部有来路' : `${anchors.unanchored.length} 条待整理`}</span>
    </div>
  </aside>
);

export default AnnotationRail;
