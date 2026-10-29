import { useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Copy,
  FileText,
  Image as ImageIcon,
  LocateFixed,
  NotebookPen,
  PenLine,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { journalReference, noteReference } from '@orgdown/orgdown-core';
import type { MaterialUsage } from './ClusterCanvas';
import type { MaterialSection } from '../model/cluster-sections';

/** One thing the canvas inspector can describe. */
export interface InspectorSubject {
  /** Stable key shared with the canvas and annotation rail. */
  readonly key: string;
  /** What the material's reference writes: a note slug or an entry id. */
  readonly id: string;
  /** What kind of object is selected. */
  readonly kind: 'board' | 'output' | 'note' | 'journal' | 'picture';
  /** The name shown to the reader. */
  readonly title: string;
  /** One short reading of the object. */
  readonly excerpt: string;
  /** Where the original can be opened, when there is one. */
  readonly href: string | null;
  /** Its reference line in the main document, when it has one. */
  readonly line: number | null;
  /** Where the main document files it. */
  readonly section: MaterialSection | null;
  /** Where the output already uses it. */
  readonly usage: MaterialUsage | null;
  /** Whether the referenced document has disappeared. */
  readonly missing: boolean;
}

const KindGlyph = ({ kind, missing }: Pick<InspectorSubject, 'kind' | 'missing'>) => {
  if (missing) {
    return <AlertCircle size={14} strokeWidth={1.6} aria-hidden="true" />;
  }
  if (kind === 'board') {
    return <PenLine size={14} strokeWidth={1.6} aria-hidden="true" />;
  }
  if (kind === 'output') {
    return <FileText size={14} strokeWidth={1.6} aria-hidden="true" />;
  }
  if (kind === 'note') {
    return <NotebookPen size={14} strokeWidth={1.6} aria-hidden="true" />;
  }
  if (kind === 'journal') {
    return <FileText size={14} strokeWidth={1.6} aria-hidden="true" />;
  }
  return <ImageIcon size={14} strokeWidth={1.6} aria-hidden="true" />;
};

const kindLabel = (kind: InspectorSubject['kind']): string => {
  if (kind === 'board') {
    return '当前文稿';
  }
  if (kind === 'output') {
    return '产出物';
  }
  if (kind === 'note') {
    return '引用资料';
  }
  if (kind === 'journal') {
    return '随记';
  }
  return '图片资料';
};

/**
 * The persistent right rail of the material canvas.
 *
 * It describes the selected canvas object rather than accumulating another
 * dashboard column. Its one bridge to the other reading is "在引用里定位",
 * which selects the same material and changes only the view.
 */
const MaterialInspector = ({
  subject,
  onLocateInAnnotations,
}: {
  readonly subject: InspectorSubject | null;
  readonly onLocateInAnnotations: (key: string) => void;
}) => {
  /*
   * What was copied, for as long as the inspector says so: a copy with no
   * answer is a button a user presses twice.
   */
  const [copied, setCopied] = useState(false);

  return (
  <aside
    aria-label="资料检查器"
    data-material-inspector
    className="min-h-0 overflow-y-auto border-l border-border-subtle bg-panel-surface/55 px-4 py-4"
  >
    <div className="flex items-center justify-between text-caption font-semibold uppercase tracking-[0.09em] text-text-secondary">
      <span>资料检查器</span>
      <span className="size-1.5 rounded-full bg-accents-teal" aria-hidden="true" />
    </div>

    {subject === null ? (
      <div className="mt-8 border-t border-border-subtle pt-4 text-caption leading-[1.7] text-text-secondary">
        点一下画布上的资料，这里会显示它从哪里来、在正文的哪一行，以及是否已经进入产出。
      </div>
    ) : (
      <>
        <div className="mt-5 flex items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-[8px] border border-border-panel bg-panel-strong text-text-secondary">
            <KindGlyph kind={subject.kind} missing={subject.missing} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-caption font-semibold text-text-primary">
              {subject.missing ? '找不到来源' : kindLabel(subject.kind)}
            </p>
            <p className="mt-0.5 text-caption text-text-disabled">
              {subject.line === null
                ? '未定位到正文'
                : `正文第 ${String(subject.line + 1)} 行`}
            </p>
          </div>
        </div>

        <h2 className="mt-5 font-content text-h2-d font-semibold leading-[1.4] tracking-[-0.03em] text-text-primary">
          {subject.title}
        </h2>
        {subject.excerpt !== '' && (
          <p className="mt-2 font-content text-caption italic leading-[1.62] text-text-secondary">
            {subject.excerpt}
          </p>
        )}

        <section aria-label="在正文中的位置" className="mt-5 border-t border-border-subtle pt-3">
          <h3 className="text-caption font-semibold uppercase tracking-[0.08em] text-text-secondary">
            在正文中的位置
          </h3>
          <div className="mt-2 space-y-1.5 text-caption text-text-secondary">
            <p className="flex items-center justify-between gap-2">
              <span>归档小节</span>
              <strong className="font-medium text-text-primary">
                {subject.section?.title ?? '文末 / 未指定'}
              </strong>
            </p>
            <p className="flex items-center justify-between gap-2">
              <span>产出使用</span>
              <strong className="truncate font-medium text-text-primary">
                {subject.usage?.label ?? '尚未使用'}
              </strong>
            </p>
          </div>
        </section>

        <div className="mt-5 flex flex-col gap-1.5">
          {subject.line !== null && (
            <button
              type="button"
              onClick={() => {
                onLocateInAnnotations(subject.key);
              }}
              className="flex h-8 items-center justify-center gap-1.5 rounded-[8px] bg-brand-primary text-caption font-semibold text-white transition-opacity hover:opacity-90"
            >
              <LocateFixed size={12} strokeWidth={1.8} aria-hidden="true" />
              在引用里定位
            </button>
          )}
          {subject.href !== null && (
            <Link
              to={subject.href}
              className="flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-border-panel bg-panel-strong text-caption text-text-secondary transition-colors hover:text-text-primary"
            >
              <ArrowUpRight size={12} strokeWidth={1.8} aria-hidden="true" />
              读原文
            </Link>
          )}
          {/*
            The reference in the form the text writes it (`ADR-0061`). What a
            reader does with a material is quote it somewhere, and typing an
            address by hand is how a link ends up wrong (`ADR-0285`).
          */}
          {(subject.kind === 'note' || subject.kind === 'journal') && !subject.missing && (
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(
                    subject.kind === 'note' ? noteReference(subject.id) : journalReference(subject.id),
                  )
                  .then(() => {
                    setCopied(true);
                    window.setTimeout(() => setCopied(false), 2000);
                  });
              }}
              className="flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-border-panel bg-panel-strong text-caption text-text-secondary transition-colors hover:text-text-primary"
            >
              <Copy size={12} strokeWidth={1.8} aria-hidden="true" />
              {copied ? '已复制' : '复制引文'}
            </button>
          )}
        </div>

        <p className="mt-5 flex items-start gap-1.5 border-t border-border-subtle pt-3 text-caption leading-[1.5] text-text-disabled">
          <span className="mt-1 size-1 shrink-0 rounded-full bg-accents-teal" aria-hidden="true" />
          来源是工作区里的原始文件；这里不放第二份正文。
        </p>
      </>
    )}
  </aside>
  );
};

export default MaterialInspector;
