import { ArrowRight, Sparkles, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { RelatedEntry } from '@orgdown/orgdown-index';
import type { JournalEntryRef } from '@/entities/journal-entry/api/journal-repository';
import type { PromotionTarget } from '@/features/promotion/components/PromoteDialog';
import { formatTimeOfDay } from '@/shared/lib/date/format-captured-at';
import DocumentText from '@/shared/components/DocumentText';
import { QUIET_CHOICE_CLASS } from '@/shared/components/ui/surface';

/** The document the window still has in front, offered as somewhere to return. */
export interface ContinueTarget {
  readonly slug: string;
  readonly title: string;
}

interface JournalContextRailProps {
  /** The open document, when the window has one. */
  readonly continued: ContinueTarget | null;
  /** The record the reader has chosen, when exactly one is selected. */
  readonly selected:
    | {
        readonly ref: JournalEntryRef;
        /** What the workspace already knows about this record (`F-IA-005`). */
        readonly related: readonly RelatedEntry[];
      }
    | null;
  /** Puts the continue card away for this visit. */
  readonly onDismissContinue: () => void;
  /** Sends the selected record to a destination, keeping the record. */
  readonly onPromote: (ref: JournalEntryRef, target: PromotionTarget) => void;
  /** Takes the reader to an entry the workspace says is related. */
  readonly onOpenRelated: (entryId: string) => void;
}

/** One action of the selected record, in the shape a rail row has. */
const RailAction = ({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) => (
  <button
    type="button"
    data-hit-target
    onClick={onClick}
    className={`flex h-8 items-center justify-between rounded-control px-2 text-left text-small ${QUIET_CHOICE_CLASS}`}
  >
    {label}
    <ArrowRight size={13} strokeWidth={1.6} aria-hidden="true" />
  </button>
);

/**
 * What the reading column refers to (`ADR-0283`).
 *
 * The prototype puts three things beside the stream: the document the reader
 * left open, the record they are looking at, and what the workspace noticed
 * about it. All three are read from what the workspace already holds — the
 * open-documents list, the journal's own selection, and the relevance pass
 * (`F-IA-005`) — so the rail states facts rather than filling a column.
 *
 * It draws nothing when it has nothing to say: furniture that is always there
 * is the first thing a reader learns to ignore.
 *
 * @param props - Component props.
 * @returns The rail, or `null` when there is nothing to put in it.
 */
const JournalContextRail = ({
  continued,
  selected,
  onDismissContinue,
  onPromote,
  onOpenRelated,
}: JournalContextRailProps) => {
  if (continued === null && selected === null) {
    return null;
  }

  const suggestion = selected?.related[0] ?? null;
  /* Four lines: enough to recognise the record, short enough to sit beside it. */
  const excerpt =
    selected === null ? '' : selected.ref.entry.content.split('\n').slice(0, 4).join('\n');

  return (
    <aside
      aria-label="随记右栏"
      className="sticky top-[var(--app-toolbar-height)] hidden max-h-[calc(100vh-var(--app-toolbar-height)-2rem)] w-[var(--app-context-width)] shrink-0 flex-col gap-7 overflow-y-auto border-l border-border-subtle pl-6 xl:flex"
    >
      {continued !== null && (
        <section aria-labelledby="journal-continue-title" className="pb-6">
          <div className="flex items-center justify-between gap-2">
            <p id="journal-continue-title" className="text-caption font-medium tracking-[0.08em] text-text-secondary">
              继续工作
            </p>
            <button
              type="button"
              aria-label="关闭继续工作"
              title="关闭继续工作"
              onClick={onDismissContinue}
              className="rounded-control p-1 text-text-disabled transition-colors hover:bg-bg-ui hover:text-text-primary"
            >
              <X size={13} strokeWidth={1.7} aria-hidden="true" />
            </button>
          </div>
          <h2 className="mt-2 font-content-serif text-[18px] font-medium leading-[1.35] text-text-primary">
            <Link to={`/notes/${encodeURIComponent(continued.slug)}`} className="hover:text-brand-text">
              {continued.title}
            </Link>
          </h2>
          <Link
            to={`/notes/${encodeURIComponent(continued.slug)}`}
            className="mt-2 inline-flex items-center gap-1 text-label font-medium text-brand-text hover:underline"
          >
            继续
            <ArrowRight size={12} strokeWidth={1.7} aria-hidden="true" />
          </Link>
        </section>
      )}

      {selected !== null && (
        <section aria-labelledby="journal-selected-title" className="flex flex-col">
          <div className="flex items-baseline justify-between gap-3">
            <p id="journal-selected-title" className="text-caption font-medium tracking-[0.08em] text-text-secondary">
              选中的记录
            </p>
            <time
              dateTime={selected.ref.entry.createdAt}
              className="font-mono text-caption text-text-disabled"
            >
              {formatTimeOfDay(selected.ref.entry.createdAt)}
            </time>
          </div>
          {/*
            The opening of the record, drawn the way the stream draws it: markup
            is the writer's, and a rail that printed `*状态差*` with its asterisks
            would be showing the file instead of the thought.
          */}
          <div className="mt-2 max-h-[7.5rem] overflow-hidden font-content-serif text-[17px] leading-[1.5] text-text-primary">
            <DocumentText content={excerpt} />
          </div>

          <div className="mt-4 flex flex-col gap-px border-t border-border-subtle pt-2">
            <RailAction label="成待办" onClick={() => onPromote(selected.ref, 'task')} />
            <RailAction label="成文稿" onClick={() => onPromote(selected.ref, 'note')} />
            <RailAction label="加入今天" onClick={() => onPromote(selected.ref, 'today')} />
          </div>

          {suggestion !== null && (
            <div className="mt-6 border-t border-border-subtle pt-3">
              <p className="flex items-center gap-1.5 text-caption text-text-secondary">
                <Sparkles size={12} strokeWidth={1.7} aria-hidden="true" className="text-brand-text" />
                机器建议 · 不会写入
              </p>
              <p className="mt-1.5 text-label leading-[1.55] text-text-secondary">
                {suggestion.reason}
              </p>
              <button
                type="button"
                onClick={() => onOpenRelated(suggestion.entryId)}
                className="mt-2 inline-flex items-center gap-1 text-label font-medium text-brand-text hover:underline"
              >
                {suggestion.headline}
                <ArrowRight size={12} strokeWidth={1.7} aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      )}
    </aside>
  );
};

export default JournalContextRail;
